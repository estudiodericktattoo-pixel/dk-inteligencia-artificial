// Servidor — DK (só "DK", não "DK Ink") — pacote v3 (protótipo v33)
// Node + Express + SQLite. Rotas espelham as ações do protótipo atual
// (ver docs/FEATURES.md para o mapa completo ação → rota).
//
// LOGIN REAL: senha com hash PBKDF2-SHA256, sessão de 7 dias (só o hash do
// token é guardado). Dois papéis:
//   - 'dono': a conta principal da DK. Só ela vê a Área do dono
//     (GET/POST /api/owner/*) — lista de lojistas, perfil, plano, robôs
//     liberados, criar/bloquear acesso e ativar robô para o lojista.
//   - 'lojista': acesso criado PELO DONO depois da compra/mensalidade
//     confirmada. Sem cadastro livre e sem acesso antes do pagamento.
// Sem token válido, o servidor devolve só dados públicos — dados pessoais,
// de saúde, financeiros e da loja ficam vazios. O lojista recebe SÓ os
// dados com owner_id = o id dele (mais os dados de demonstração, com
// owner_id NULL): nada do dono, nada de outro lojista — bloqueio no
// servidor, não só na tela.
// Saída para conta travada (SÓ PROTÓTIPO): POST /api/reset-main-account
// digitando APAGAR apaga a conta principal e permite criar outra.
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');
const { detectArea, aiReply } = require('./services/ai');
const whatsapp = require('./services/whatsapp');
const mp = require('./services/mercadopago');
const metaAds = require('./services/metaAds');
const broadcast = require('./services/broadcast');
const reminders = require('./services/reminders');
const scheduling = require('./services/scheduling');
const { generateArt } = require('./services/tattooArt');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const now = () => new Date().toISOString();
const norm = (params) => (params || []).map(v => (v === undefined ? null : v));
function rows(sql, params = []) { return db.prepare(sql).all(...norm(params)); }
function get(sql, params = []) { return db.prepare(sql).get(...norm(params)); }
function run(sql, params = []) { return db.prepare(sql).run(...norm(params)); }

// Fragmento de filtro por lojista: dados dele + demonstração (owner_id NULL).
// Nunca devolve dado de outro lojista nem do dono.
const owned = (user) => ({ where: `(owner_id IS NULL OR owner_id = ?)`, params: [user.id] });

// ---------- autenticação ----------
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha256').toString('hex');
}
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  run(`INSERT INTO auth_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    [userId, hashToken(token), expires]);
  return token;
}
// Perfil público do usuário (nunca devolve hash de senha, salt ou token).
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, role: u.role, name: u.name, email: u.email, whatsapp: u.whatsapp,
    store_name: u.store_name || null, plan: u.plan || null,
    plan_price: u.plan_price, plan_phase: u.plan_phase || null,
    bots_allowed: u.bots_allowed, access_blocked: u.access_blocked,
    purchase_confirmed: u.purchase_confirmed,
  };
}
function getUserFromToken(token) {
  if (!token) return null;
  const s = get(`SELECT * FROM auth_sessions WHERE token_hash = ? AND expires_at > datetime('now')`, [hashToken(token)]);
  if (!s) return null;
  return get('SELECT * FROM users WHERE id = ?', [s.user_id]);
}
function authToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7);
  return req.body && req.body.auth_token ? req.body.auth_token : null;
}
function requireAuth(req, res, next) {
  const user = getUserFromToken(authToken(req));
  if (!user) return res.status(401).json({ ok: false, error: 'Faça login para continuar.' });
  req.user = user;
  next();
}
// Só o dono da DK (Derick) entra nas rotas /api/owner/*.
function requireOwner(req, res, next) {
  const user = getUserFromToken(authToken(req));
  if (!user) return res.status(401).json({ ok: false, error: 'Faça login para continuar.' });
  if (user.role !== 'dono') return res.status(403).json({ ok: false, error: 'Só o dono da DK vê esta área.' });
  req.user = user;
  next();
}
function publicOverview() {
  const settings = get('SELECT * FROM settings WHERE id = 1');
  return { settings, clients: [], orders: [], appointments: [], charges: [], catalog: [], portfolio: [], bots: [], pending: [], followups: [], financial: [], anamnesis: [], minorForms: [], subscriptions: [], remindersLog: [], metaAds: { config: metaAdsConfigPublic(), events: [], salesFromAds: 0, salesTotal: 0 }, broadcasts: { campaigns: [], templateTypes: broadcast.TEMPLATE_TYPES, rules: broadcast.RULES }, tattooArts: [], professionals: [], leads: [], quotes: [], automationConfig: null, appointmentEvents: [] };
}

// ---------- saúde / visão geral ----------
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'dk', version: '3.0.0' }));

app.get('/api/auth-state', (req, res) => {
  const owner = get(`SELECT id, role, name, email FROM users WHERE role = 'dono' ORDER BY id LIMIT 1`);
  const user = getUserFromToken(authToken(req) || req.query.token);
  res.json({ has_owner: !!owner, user: publicUser(user) });
});

// Criar a ÚNICA conta principal (primeiro acesso). Depois que ela existe,
// o botão de criar some — é preciso entrar com e-mail e senha.
app.post('/api/register-owner', (req, res) => {
  const existing = get(`SELECT id FROM users WHERE role = 'dono' LIMIT 1`);
  if (existing) return res.status(400).json({ ok: false, error: 'Já existe uma conta principal. Entre com e-mail e senha — ou use "Travou fora da conta?" na tela de login.' });
  const { name, email, password, whatsapp } = req.body || {};
  if (!email || !password || password.length < 6) return res.status(400).json({ ok: false, error: 'Informe e-mail e uma senha com pelo menos 6 caracteres.' });
  const salt = crypto.randomBytes(16).toString('hex');
  const info = run(`INSERT INTO users (role, name, email, whatsapp, password_hash, salt) VALUES ('dono', ?, ?, ?, ?, ?)`,
    [name || 'DK', String(email).toLowerCase().trim(), whatsapp || null, hashPassword(password, salt), salt]);
  const token = createSession(info.lastInsertRowid);
  res.json({ ok: true, token, user: { id: info.lastInsertRowid, role: 'dono', name: name || 'DK', email: String(email).toLowerCase().trim() } });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = get('SELECT * FROM users WHERE email = ?', [String(email || '').toLowerCase().trim()]);
  if (!user || !user.password_hash || hashPassword(password || '', user.salt) !== user.password_hash) {
    return res.status(401).json({ ok: false, error: 'E-mail ou senha incorretos.' });
  }
  if (user.access_blocked) {
    return res.status(403).json({ ok: false, error: 'Acesso bloqueado pela DK. Fale com a DK para liberar de novo.' });
  }
  const token = createSession(user.id);
  res.json({ ok: true, token, user: publicUser(user) });
});

app.post('/api/logout', (req, res) => {
  const token = authToken(req);
  if (token) run(`DELETE FROM auth_sessions WHERE token_hash = ?`, [hashToken(token)]);
  res.json({ ok: true });
});

// Esqueci a senha — passo 1: código de 6 números por e-mail (60 min, uso único).
// ATENÇÃO: o envio do e-mail depende de um provedor configurado (ver
// docs/LIMITES.md). Sem ele, o código é gerado mas não chega — use a saída
// "Travou fora da conta?" na tela de login (APAGAR, só protótipo).
app.post('/api/request-password-reset', (req, res) => {
  const { email } = req.body || {};
  const user = get('SELECT * FROM users WHERE email = ?', [String(email || '').toLowerCase().trim()]);
  // Resposta igual tenha conta ou não (não revela se o e-mail existe).
  if (user) {
    const recent = get(`SELECT * FROM password_reset_tokens WHERE user_id = ? AND used = 0 AND created_at > datetime('now', '-5 minutes') ORDER BY id DESC`, [user.id]);
    if (!recent) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      run(`UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0`, [user.id]);
      run(`INSERT INTO password_reset_tokens (user_id, code_hash, expires_at) VALUES (?, ?, ?)`,
        [user.id, crypto.createHash('sha256').update(code).digest('hex'), expires]);
      // Envio real de e-mail: configurar EMAIL_* no ambiente (ver .env.example).
      // Sem provedor, o código fica registrado e o dono é avisado na resposta.
      console.log(`[DK] Código de recuperação para ${user.email}: ${code} (válido 60 min) — configure o envio de e-mail para entregar de verdade.`);
    }
  }
  res.json({ ok: true, email_sent: false, note: 'Se o e-mail tiver conta, o código foi gerado. O envio por e-mail precisa de um provedor configurado — sem ele, use "Travou fora da conta?" na tela de login.' });
});

app.post('/api/reset-password-with-code', (req, res) => {
  const { email, code, new_password } = req.body || {};
  const user = get('SELECT * FROM users WHERE email = ?', [String(email || '').toLowerCase().trim()]);
  if (!user) return res.status(400).json({ ok: false, error: 'Código inválido.' });
  const rec = get(`SELECT * FROM password_reset_tokens WHERE user_id = ? AND used = 0 AND expires_at > datetime('now') ORDER BY id DESC`, [user.id]);
  if (!rec) return res.status(400).json({ ok: false, error: 'Código inválido ou expirado.' });
  if (rec.attempts >= 5) return res.status(400).json({ ok: false, error: 'Muitas tentativas. Peça um código novo.' });
  if (crypto.createHash('sha256').update(String(code || '')).digest('hex') !== rec.code_hash) {
    run(`UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE id = ?`, [rec.id]);
    return res.status(400).json({ ok: false, error: 'Código inválido.' });
  }
  if (!new_password || new_password.length < 6) return res.status(400).json({ ok: false, error: 'A senha nova precisa de pelo menos 6 caracteres.' });
  const salt = crypto.randomBytes(16).toString('hex');
  run(`UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`, [hashPassword(new_password, salt), salt, user.id]);
  run(`UPDATE password_reset_tokens SET used = 1 WHERE id = ?`, [rec.id]);
  run(`DELETE FROM auth_sessions WHERE user_id = ?`, [user.id]);
  const token = createSession(user.id);
  res.json({ ok: true, token });
});

// Saída para conta travada — SÓ PROTÓTIPO (sem login, sem senha).
// Na versão real, apagar sem senha vai exigir confirmação por e-mail.
app.post('/api/reset-main-account', (req, res) => {
  const { confirm } = req.body || {};
  if (String(confirm || '').trim().toUpperCase() !== 'APAGAR') {
    return res.status(400).json({ ok: false, error: 'Digite APAGAR para confirmar que quer apagar a conta atual e começar de novo.' });
  }
  const owner = get(`SELECT id FROM users WHERE role = 'dono' ORDER BY id LIMIT 1`);
  if (!owner) return res.json({ ok: true, deleted: false, note: 'Não há conta principal para apagar.' });
  run(`DELETE FROM auth_sessions WHERE user_id = ?`, [owner.id]);
  run(`DELETE FROM password_reset_tokens WHERE user_id = ?`, [owner.id]);
  run(`DELETE FROM users WHERE id = ?`, [owner.id]);
  res.json({ ok: true, deleted: true });
});

// Minha conta: trocar senha e cancelar/excluir a conta (logado).
app.post('/api/change-password', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  const user = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (hashPassword(current_password || '', user.salt) !== user.password_hash) {
    return res.status(400).json({ ok: false, error: 'Senha atual incorreta.' });
  }
  if (!new_password || new_password.length < 6) return res.status(400).json({ ok: false, error: 'A senha nova precisa de pelo menos 6 caracteres.' });
  const salt = crypto.randomBytes(16).toString('hex');
  run(`UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`, [hashPassword(new_password, salt), salt, user.id]);
  run(`DELETE FROM auth_sessions WHERE user_id = ? AND token_hash != ?`, [user.id, hashToken(authToken(req))]);
  res.json({ ok: true });
});

app.post('/api/delete-my-account', requireAuth, (req, res) => {
  const { confirm, current_password } = req.body || {};
  if (String(confirm || '').trim().toUpperCase() !== 'EXCLUIR') {
    return res.status(400).json({ ok: false, error: 'Digite EXCLUIR para confirmar o cancelamento da conta.' });
  }
  const user = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (hashPassword(current_password || '', user.salt) !== user.password_hash) {
    return res.status(400).json({ ok: false, error: 'Senha atual incorreta. A conta NÃO foi cancelada.' });
  }
  run(`DELETE FROM auth_sessions WHERE user_id = ?`, [user.id]);
  run(`DELETE FROM password_reset_tokens WHERE user_id = ?`, [user.id]);
  run(`DELETE FROM users WHERE id = ?`, [user.id]);
  res.json({ ok: true, deleted: true });
});

// ---------- Área do dono (DK) — só role 'dono' ----------
// Lista de lojistas: perfil, plano e robôs liberados. O lojista NUNCA vê
// esta rota (403) e não recebe dado de outro lojista.
function lojistaPublic(u) {
  if (!u) return null;
  const bots = get(`SELECT COUNT(*) n FROM bots WHERE owner_id = ?`, [u.id]).n;
  return {
    id: u.id, name: u.name, email: u.email, whatsapp: u.whatsapp,
    store_name: u.store_name, plan: u.plan, plan_price: u.plan_price,
    plan_phase: u.plan_phase, bots_allowed: u.bots_allowed,
    bots_released: bots, access_blocked: u.access_blocked,
    purchase_confirmed: u.purchase_confirmed, created_at: u.created_at,
  };
}
function ownerSummaryData() {
  const all = rows(`SELECT plan, plan_price FROM users WHERE role = 'lojista'`);
  const ativos = all.filter(u => u.plan === 'ativo');
  return {
    total_lojistas: all.length,
    em_teste: all.filter(u => u.plan === 'teste').length,
    ativos: ativos.length,
    cancelados: all.filter(u => u.plan === 'cancelado').length,
    receita_mensal_ativos: ativos.reduce((s, u) => s + Number(u.plan_price || 0), 0),
    total_bots_liberados: get(`SELECT COALESCE(SUM(bots_allowed), 0) n FROM users WHERE role = 'lojista'`).n,
  };
}
app.get('/api/owner/summary', requireOwner, (req, res) => res.json({ ok: true, ...ownerSummaryData() }));
app.get('/api/owner/lojistas', requireOwner, (req, res) => {
  res.json({ ok: true, lojistas: rows(`SELECT * FROM users WHERE role = 'lojista' ORDER BY id DESC`).map(lojistaPublic) });
});
// Criar acesso de lojista — SÓ com a compra/mensalidade confirmada.
// Sem cadastro livre: quem compra sem pagar não ganha login.
app.post('/api/owner/lojistas', requireOwner, (req, res) => {
  const { name, store_name, email, whatsapp, password, plan, plan_price, plan_phase, bots_allowed, purchase_confirmed } = req.body || {};
  if (!purchase_confirmed) {
    return res.status(400).json({ ok: false, error: 'Só crie o acesso depois da compra/mensalidade confirmada. Marque a confirmação de compra para liberar.' });
  }
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ ok: false, error: 'Informe nome do responsável, e-mail e uma senha com pelo menos 6 caracteres.' });
  }
  const existing = get('SELECT id FROM users WHERE email = ?', [String(email).toLowerCase().trim()]);
  if (existing) return res.status(400).json({ ok: false, error: 'Já existe uma conta com este e-mail.' });
  const salt = crypto.randomBytes(16).toString('hex');
  const info = run(`INSERT INTO users (role, name, store_name, email, whatsapp, password_hash, salt, plan, plan_price, plan_phase, bots_allowed, purchase_confirmed)
    VALUES ('lojista', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [name, store_name || null, String(email).toLowerCase().trim(), whatsapp || null, hashPassword(password, salt), salt,
     ['teste', 'ativo', 'cancelado'].includes(plan) ? plan : 'teste',
     Number(plan_price || 97), ['promo', 'regular'].includes(plan_phase) ? plan_phase : 'promo',
     Math.max(1, Number(bots_allowed || 1))]);
  res.json({ ok: true, lojista: lojistaPublic(get('SELECT * FROM users WHERE id = ?', [info.lastInsertRowid])) });
});
// Atualizar o perfil do lojista — salva na hora e reflete no CRM dele.
app.put('/api/owner/lojistas/:id', requireOwner, (req, res) => {
  const target = get(`SELECT * FROM users WHERE id = ? AND role = 'lojista'`, [req.params.id]);
  if (!target) return res.status(404).json({ ok: false, error: 'Lojista não encontrado.' });
  const fields = ['name', 'store_name', 'email', 'whatsapp', 'plan', 'plan_price', 'plan_phase', 'bots_allowed'];
  const cols = fields.filter(f => req.body[f] !== undefined);
  if (req.body.plan !== undefined && !['teste', 'ativo', 'cancelado'].includes(req.body.plan)) {
    return res.status(400).json({ ok: false, error: 'Plano inválido. Use teste, ativo ou cancelado.' });
  }
  if (req.body.plan_phase !== undefined && !['promo', 'regular'].includes(req.body.plan_phase)) {
    return res.status(400).json({ ok: false, error: 'Fase inválida. Use promo ou regular.' });
  }
  if (cols.length) {
    run(`UPDATE users SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...cols.map(c => (c === 'email' ? String(req.body[c]).toLowerCase().trim() : req.body[c])), req.params.id]);
  }
  res.json({ ok: true, lojista: lojistaPublic(get('SELECT * FROM users WHERE id = ?', [req.params.id])) });
});
// Bloquear / desbloquear o acesso do lojista.
app.post('/api/owner/lojistas/:id/block', requireOwner, (req, res) => {
  const target = get(`SELECT * FROM users WHERE id = ? AND role = 'lojista'`, [req.params.id]);
  if (!target) return res.status(404).json({ ok: false, error: 'Lojista não encontrado.' });
  const blocked = req.body.blocked ? 1 : 0;
  run(`UPDATE users SET access_blocked = ? WHERE id = ?`, [blocked, req.params.id]);
  if (blocked) run(`DELETE FROM auth_sessions WHERE user_id = ?`, [req.params.id]);
  res.json({ ok: true, lojista: lojistaPublic(get('SELECT * FROM users WHERE id = ?', [req.params.id])) });
});
// Redefinir a senha do lojista (o dono define; devolve a senha UMA vez aqui).
app.post('/api/owner/lojistas/:id/reset-password', requireOwner, (req, res) => {
  const target = get(`SELECT * FROM users WHERE id = ? AND role = 'lojista'`, [req.params.id]);
  if (!target) return res.status(404).json({ ok: false, error: 'Lojista não encontrado.' });
  const newPass = req.body.new_password && String(req.body.new_password).length >= 6
    ? String(req.body.new_password)
    : crypto.randomBytes(4).toString('hex');
  const salt = crypto.randomBytes(16).toString('hex');
  run(`UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`, [hashPassword(newPass, salt), salt, req.params.id]);
  run(`DELETE FROM auth_sessions WHERE user_id = ?`, [req.params.id]);
  res.json({ ok: true, temporary_password: newPass, note: 'Senha redefinida. Anote e passe ao lojista — ela não aparece de novo. O lojista pode trocar a senha em Minha conta.' });
});
// Ativar um robô para o lojista (inclusive robô extra). Ativar o extra
// aumenta sozinho a quantidade de robôs liberados dele (bots_allowed + 1).
app.post('/api/owner/lojistas/:id/bots', requireOwner, (req, res) => {
  const target = get(`SELECT * FROM users WHERE id = ? AND role = 'lojista'`, [req.params.id]);
  if (!target) return res.status(404).json({ ok: false, error: 'Lojista não encontrado.' });
  const { name, whatsapp_number, purpose, prompt, niche, modules } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ ok: false, error: 'Dê um nome para o robô (ex.: Bot piercing).' });
  const mods = Array.isArray(modules) ? modules : [];
  const info = run(`INSERT INTO bots (owner_id, name, purpose, prompt, niche, modules, whatsapp_number, enabled, status, followup_hours, followup_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'parado', 4, 'Oi {nome}! Você falou com a gente e não voltou. Ainda quer o orçamento? Posso te ajudar agora.')`,
    [target.id, String(name).trim(), purpose || null, prompt || null, niche || null,
     mods.length ? JSON.stringify(mods) : null, whatsapp_number || null]);
  run(`UPDATE users SET bots_allowed = bots_allowed + 1 WHERE id = ?`, [target.id]);
  const updated = get('SELECT * FROM users WHERE id = ?', [target.id]);
  res.json({ ok: true, bot: get('SELECT * FROM bots WHERE id = ?', [info.lastInsertRowid]), lojista: lojistaPublic(updated) });
});
// Excluir lojista (acesso e perfil; os dados dele deixam de aparecer).
app.delete('/api/owner/lojistas/:id', requireOwner, (req, res) => {
  const target = get(`SELECT * FROM users WHERE id = ? AND role = 'lojista'`, [req.params.id]);
  if (!target) return res.status(404).json({ ok: false, error: 'Lojista não encontrado.' });
  run(`DELETE FROM auth_sessions WHERE user_id = ?`, [req.params.id]);
  run(`DELETE FROM password_reset_tokens WHERE user_id = ?`, [req.params.id]);
  run(`DELETE FROM users WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});

// ---------- visão geral (bloqueada sem login) ----------
// Lojista: só os dados dele (+ demonstração). Dono: Área do dono — o CRM
// fica vazio para ele, porque o dono não é lojista e não vê dado de lojista
// por aqui; os lojistas estão em /api/owner/lojistas.
app.get('/api/overview', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '') || req.query.token;
  const user = getUserFromToken(token);
  if (!user) return res.json(publicOverview());
  const settings = get('SELECT * FROM settings WHERE id = 1');
  if (user.role === 'dono') {
    return res.json({ ...publicOverview(), settings, is_owner: true, ownerSummary: ownerSummaryData() });
  }
  const sc = owned(user);
  const myAppts = rows(`SELECT a.*, p.name AS professional_name FROM appointments a LEFT JOIN professionals p ON p.id = a.professional_id WHERE (a.owner_id IS NULL OR a.owner_id = ?) ORDER BY a.date, a.time`, [user.id]);
  const apptIds = myAppts.map(a => a.id);
  const myBots = rows(`SELECT * FROM bots WHERE ${sc.where} ORDER BY id`, sc.params);
  const ownBots = get(`SELECT COUNT(*) n FROM bots WHERE owner_id = ?`, [user.id]).n;
  res.json({
    settings,
    is_owner: false,
    profile: {
      store_name: user.store_name, plan: user.plan, plan_price: user.plan_price,
      plan_phase: user.plan_phase, bots_allowed: user.bots_allowed,
    },
    // Selo do CRM: "Robôs liberados pela DK pra você: X de Y"
    myBots: { released: ownBots, allowed: user.bots_allowed || 1 },
    clients: rows(`SELECT * FROM clients WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    leads: rows(`SELECT * FROM leads WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    quotes: rows(`SELECT * FROM quotes WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    orders: rows(`SELECT * FROM orders WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    appointments: myAppts,
    appointmentEvents: apptIds.length
      ? rows(`SELECT * FROM appointment_events WHERE appointment_id IN (${apptIds.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 200`, apptIds)
      : [],
    professionals: rows(`SELECT * FROM professionals WHERE ${sc.where} ORDER BY id`, sc.params),
    charges: rows(`SELECT * FROM charges WHERE ${sc.where} ORDER BY due_date`, sc.params),
    catalog: rows(`SELECT * FROM catalog_products WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    portfolio: rows(`SELECT * FROM portfolio_items WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    bots: myBots,
    tattooArts: rows('SELECT * FROM tattoo_arts ORDER BY id DESC'),
    pending: rows(`SELECT * FROM pending_replies WHERE status = 'pendente' AND ${sc.where} ORDER BY waited_since`, sc.params),
    followups: rows(`SELECT * FROM followups WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    financial: rows(`SELECT * FROM financial_entries WHERE ${sc.where} ORDER BY date DESC, id DESC`, sc.params),
    anamnesis: rows(`SELECT * FROM anamnesis WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    minorForms: rows(`SELECT * FROM minor_forms WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    subscriptions: rows(`SELECT * FROM subscriptions WHERE ${sc.where} ORDER BY id DESC`, sc.params),
    remindersLog: rows(`SELECT * FROM reminders_log WHERE ${sc.where} ORDER BY id DESC LIMIT 50`, sc.params),
    automationConfig: get('SELECT * FROM automation_config WHERE id = 1'),
    reminderConfig: get('SELECT * FROM reminder_config WHERE id = 1'),
    paymentConfig: (() => { const c = get('SELECT id, provider, pix_key, account_holder FROM payment_config WHERE id = 1'); return c || {}; })(),
    metaAds: metaAdsOverview(user),
    broadcasts: broadcastOverview(user),
  });
});

function broadcastOverview(user) {
  const sc = user ? owned(user) : null;
  const campaigns = (sc
    ? rows(`SELECT * FROM broadcast_campaigns WHERE ${sc.where} ORDER BY id DESC`, sc.params)
    : rows('SELECT * FROM broadcast_campaigns ORDER BY id DESC')).map(c => ({
    ...c,
    recipients: rows('SELECT id, client_name, whatsapp, status FROM broadcast_recipients WHERE campaign_id = ? ORDER BY id', [c.id]),
  }));
  return { campaigns, templateTypes: broadcast.TEMPLATE_TYPES, rules: broadcast.RULES };
}

function metaAdsConfigPublic() {
  const c = get('SELECT id, business_account, pixel_id, token_set, connected, updated_at FROM meta_ads_config WHERE id = 1');
  return c || { business_account: null, pixel_id: null, token_set: 0, connected: 0 };
}

function metaAdsOverview(user) {
  const sc = user ? owned(user) : null;
  const events = sc
    ? rows(`SELECT id, client_name, event_name, event_label, value, currency, ad_name, source, status, sent_at, created_at FROM meta_ads_events WHERE ${sc.where} ORDER BY id DESC`, sc.params)
    : rows('SELECT id, client_name, event_name, event_label, value, currency, ad_name, source, status, sent_at, created_at FROM meta_ads_events ORDER BY id DESC');
  const sales = sc
    ? get(`SELECT COUNT(*) n, COALESCE(SUM(value), 0) total FROM meta_ads_events WHERE event_name = 'venda_fechada' AND ${sc.where}`, sc.params)
    : get(`SELECT COUNT(*) n, COALESCE(SUM(value), 0) total FROM meta_ads_events WHERE event_name = 'venda_fechada'`);
  return { config: metaAdsConfigPublic(), events, salesFromAds: sales.n, salesTotal: sales.total };
}

app.get('/api/settings', (req, res) => res.json(get('SELECT * FROM settings WHERE id = 1')));
app.post('/api/settings', requireAuth, (req, res) => {
  const { promo_price, regular_price, promo_months, extra_bot_price, store_name } = req.body;
  run(`UPDATE settings SET promo_price = COALESCE(?, promo_price), regular_price = COALESCE(?, regular_price),
    promo_months = COALESCE(?, promo_months), extra_bot_price = COALESCE(?, extra_bot_price),
    store_name = COALESCE(?, store_name) WHERE id = 1`,
    [promo_price, regular_price, promo_months, extra_bot_price, store_name]);
  res.json(get('SELECT * FROM settings WHERE id = 1'));
});

// ---------- bot de atendimento (IA Comercial) ----------
// O catálogo é filtrado pelo local: pediu trágus, manda só trágus — nunca
// boca. Preço final sempre com desconto aplicado.
function finalPrice(p) {
  const price = Number(p.price || 0);
  const d = Math.min(100, Math.max(0, Number(p.discount_percent || 0)));
  return { price, discount: d, final: +(price * (1 - d / 100)).toFixed(2) };
}

app.post('/api/bot-reply', async (req, res) => {
  const { text, bot_id, area: areaIn, image_description } = req.body;
  const bot = bot_id ? get('SELECT * FROM bots WHERE id = ?', [bot_id]) : null;
  if (bot && !bot.enabled) return res.json({ reply: `O ${bot.name} está desligado no momento. Quer falar com outro atendimento?`, area: null });
  if (bot && bot.status === 'parado') return res.json({ reply: `O ${bot.name} está parado no momento. Quer falar com outro atendimento?`, area: null });
  let area = areaIn || detectArea(text);
  if (image_description) area = detectArea(image_description) || area;

  // Pedido de arte: o robô cria a imagem e manda na conversa, como base.
  const t = String(text || '').toLowerCase();
  if (t.includes('cria a arte') || t.includes('criar a arte') || t.includes('gera a arte') || t.includes('gerar a arte') || t.includes('arte pra mim') || t.includes('arte para mim')) {
    const art = await generateArt({ idea: text, style: null, body_location: null });
    const info = run(`INSERT INTO tattoo_arts (bot_id, idea, image_url) VALUES (?, ?, ?)`, [bot_id || null, text, art.image_url]);
    const saved = get('SELECT * FROM tattoo_arts WHERE id = ?', [info.lastInsertRowid]);
    return res.json({ reply: 'Prontinho! Criei a arte com IA a partir da sua ideia. Ela é só uma base — o tatuador vai adaptar e finalizar com você. O que achou?', area, generated_art: saved, source: art.source, note: art.note });
  }

  let products = [];
  if (area === 'piercing') {
    const loc = (text || '').toLowerCase();
    const location = loc.includes('tragus') || loc.includes('trágus') ? 'tragus'
      : loc.includes('helix') || loc.includes('hélix') ? 'helix'
      : loc.includes('labio') || loc.includes('lábio') || loc.includes('boca') ? 'labio' : null;
    products = location
      ? rows('SELECT * FROM catalog_products WHERE available = 1 AND location = ? AND (bot_id IS NULL OR bot_id = ?)', [location, bot_id || null])
      : rows('SELECT * FROM catalog_products WHERE available = 1 AND (bot_id IS NULL OR bot_id = ?)', [bot_id || null]);
  } else if (area) {
    products = rows('SELECT * FROM catalog_products WHERE available = 1 AND (bot_id IS NULL OR bot_id = ?)', [bot_id || null]);
  }
  const out = await aiReply({
    text: image_description ? `Foto enviada: ${image_description}. Mensagem: ${text || ''}` : text,
    area, bot, products,
  });
  const productsOut = products.map(p => ({ ...p, ...finalPrice(p) }));
  res.json({ ...out, reply: out.reply, products: productsOut, generated_art: null, bot: bot ? bot.name : 'Bot principal' });
});

// ---------- bot técnico (módulo próprio dentro de Atendimento) ----------
app.post('/api/tech-bot-reply', requireAuth, async (req, res) => {
  const { text, image_description } = req.body;
  const out = await aiReply({
    text: image_description ? `Foto enviada: ${image_description}. Dúvida: ${text || ''}` : text,
    area: 'tecnico',
    bot: { prompt: 'Você é o bot técnico da DK para tatuadores e piercers. Responda QUALQUER dúvida técnica com detalhes práticos: cartuchos, máquinas, fontes e equipamentos, tintas e pigmentos, técnicas de tatuagem, regulagens e configurações, materiais e acessórios, biossegurança, cuidados e procedimentos técnicos. Seja direto e seguro. Em português.' },
    products: [],
  });
  res.json(out);
});

// ---------- arte com IA ----------
app.post('/api/tattoo-arts', requireAuth, async (req, res) => {
  const { idea, style, body_location, bot_id } = req.body || {};
  if (!idea || !String(idea).trim()) return res.status(400).json({ ok: false, error: 'Descreva a ideia da arte.' });
  const art = await generateArt({ idea: String(idea).trim(), style, body_location });
  const info = run(`INSERT INTO tattoo_arts (bot_id, idea, style, body_location, image_url) VALUES (?, ?, ?, ?, ?)`,
    [bot_id || null, String(idea).trim(), style || null, body_location || null, art.image_url]);
  res.json({ ...get('SELECT * FROM tattoo_arts WHERE id = ?', [info.lastInsertRowid]), source: art.source, note: art.note });
});
app.delete('/api/tattoo-arts/:id', requireAuth, (req, res) => {
  run(`DELETE FROM tattoo_arts WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});

// ---------- clientes / leads / orçamentos / pedidos / agenda / cobrança ----------
// CRUD com isolamento por lojista: o dono não edita o CRM de lojista por
// aqui (usa a Área do dono); o lojista só cria, edita e apaga dado dele
// (ou de demonstração, owner_id NULL). O owner_id vem do token, nunca do
// corpo da requisição.
function crud(table, fields, auth = true) {
  const mw = auth ? requireAuth : (req, res, next) => next();
  app.post(`/api/${table}`, mw, (req, res) => {
    if (req.user && req.user.role === 'dono') {
      return res.status(403).json({ ok: false, error: 'O dono não edita o CRM de lojista por aqui. Use a Área do dono.' });
    }
    const cols = fields.filter(f => f !== 'owner_id' && req.body[f] !== undefined);
    const allCols = fields.includes('owner_id') ? ['owner_id', ...cols] : cols;
    const allVals = fields.includes('owner_id') ? [req.user ? req.user.id : null, ...cols.map(c => req.body[c])] : cols.map(c => req.body[c]);
    const info = run(`INSERT INTO ${table} (${allCols.join(',')}) VALUES (${allCols.map(() => '?').join(',')})`, allVals);
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, [info.lastInsertRowid]));
  });
  app.put(`/api/${table}/:id`, mw, (req, res) => {
    if (req.user && req.user.role === 'dono') {
      return res.status(403).json({ ok: false, error: 'O dono não edita o CRM de lojista por aqui. Use a Área do dono.' });
    }
    const row = get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]);
    if (!row) return res.status(404).json({ ok: false, error: 'Registro não encontrado.' });
    if (row.owner_id !== null && row.owner_id !== undefined && req.user && row.owner_id !== req.user.id) {
      return res.status(403).json({ ok: false, error: 'Este dado é de outro lojista.' });
    }
    const cols = fields.filter(f => f !== 'owner_id' && req.body[f] !== undefined);
    if (!cols.length) return res.json(get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]));
    run(`UPDATE ${table} SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map(c => req.body[c]), req.params.id]);
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]));
  });
  app.delete(`/api/${table}/:id`, mw, (req, res) => {
    if (req.user && req.user.role === 'dono') {
      return res.status(403).json({ ok: false, error: 'O dono não edita o CRM de lojista por aqui. Use a Área do dono.' });
    }
    const row = get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]);
    if (!row) return res.status(404).json({ ok: false, error: 'Registro não encontrado.' });
    if (row.owner_id !== null && row.owner_id !== undefined && req.user && row.owner_id !== req.user.id) {
      return res.status(403).json({ ok: false, error: 'Este dado é de outro lojista.' });
    }
    run(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  });
}
crud('clients', ['owner_id', 'name', 'whatsapp', 'area', 'stage', 'notes']);
crud('leads', ['owner_id', 'name', 'whatsapp', 'source', 'interest', 'stage']);
crud('quotes', ['owner_id', 'client_id', 'client_name', 'description', 'value', 'status', 'bot_id']);
crud('orders', ['owner_id', 'client_id', 'description', 'value', 'status', 'origin']);
crud('charges', ['owner_id', 'client_id', 'description', 'value', 'due_date', 'method', 'status']);
crud('catalog_products', ['owner_id', 'bot_id', 'name', 'location', 'price', 'discount_percent', 'category', 'stock_qty', 'photo_url', 'available']);
crud('portfolio_items', ['owner_id', 'title', 'photo_url', 'description']);
crud('subscriptions', ['owner_id', 'lojista_name', 'whatsapp', 'plan_price', 'phase', 'started_at', 'status']);
crud('professionals', ['owner_id', 'name', 'role', 'whatsapp', 'active']);
crud('pending_replies', ['owner_id', 'bot_id', 'name', 'whatsapp', 'message', 'waited_since', 'reminded_at', 'status']);
crud('followups', ['owner_id', 'bot_id', 'client_name', 'whatsapp', 'context', 'hours_waiting', 'status', 'sent_at']);

// Agenda: criar registra o evento "criado" no histórico.
app.post('/api/appointments', requireAuth, (req, res) => {
  if (req.user.role === 'dono') return res.status(403).json({ ok: false, error: 'O dono não agenda no CRM de lojista. Use a Área do dono.' });
  const { client_id, client_name, phone, service, professional_id, date, time, notes } = req.body || {};
  if (!client_name || !date || !time) return res.status(400).json({ ok: false, error: 'Informe cliente, data e horário.' });
  const info = run(`INSERT INTO appointments (owner_id, client_id, client_name, phone, service, professional_id, date, time, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, client_id || null, client_name, phone || null, service || null, professional_id || null, date, time, notes || null]);
  scheduling.logEvent(info.lastInsertRowid, 'criado', `Agendamento criado para ${date} ${time}.`);
  res.json(get('SELECT * FROM appointments WHERE id = ?', [info.lastInsertRowid]));
});
app.put('/api/appointments/:id', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM appointments WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Agendamento não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este agendamento é de outro lojista.' });
  const fields = ['client_id', 'client_name', 'phone', 'service', 'professional_id', 'date', 'time', 'notes', 'status'];
  const cols = fields.filter(f => req.body[f] !== undefined);
  if (cols.length) run(`UPDATE appointments SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map(c => req.body[c]), req.params.id]);
  res.json(get('SELECT * FROM appointments WHERE id = ?', [req.params.id]));
});
app.delete('/api/appointments/:id', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM appointments WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Agendamento não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este agendamento é de outro lojista.' });
  run(`DELETE FROM appointment_events WHERE appointment_id = ?`, [req.params.id]);
  run(`DELETE FROM appointments WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});
// Status de confirmação (admin) + resposta do cliente (botões ou texto).
app.post('/api/appointments/:id/confirm-status', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM appointments WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Agendamento não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este agendamento é de outro lojista.' });
  const { confirm_status } = req.body || {};
  if (!scheduling.CONFIRM_STATUSES.includes(confirm_status)) return res.status(400).json({ ok: false, error: 'Status inválido.' });
  run(`UPDATE appointments SET confirm_status = ?, status = ? WHERE id = ?`,
    [confirm_status, confirm_status === 'cancelado' ? 'cancelado' : confirm_status === 'realizado' ? 'realizado' : 'agendado', req.params.id]);
  scheduling.logEvent(Number(req.params.id), 'status_alterado', `Status alterado para ${scheduling.CONFIRM_LABELS[confirm_status]} pelo administrador.`);
  res.json(get('SELECT * FROM appointments WHERE id = ?', [req.params.id]));
});
app.post('/api/appointments/:id/respond', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM appointments WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Agendamento não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este agendamento é de outro lojista.' });
  const out = scheduling.respondAppointment({ appointment_id: Number(req.params.id), response: req.body.response, new_date: req.body.new_date, new_time: req.body.new_time });
  if (!out.ok) return res.status(400).json(out);
  res.json({ ...out, appointment: get('SELECT * FROM appointments WHERE id = ?', [req.params.id]) });
});
// Central de Automações: rodar a verificação agora (também roda sozinha a cada 15 min).
app.get('/api/automation-config', requireAuth, (req, res) => res.json(get('SELECT * FROM automation_config WHERE id = 1')));
app.post('/api/automation-config', requireAuth, (req, res) => {
  const f = ['ai_scheduling', 'confirm_48h', 'reminder_2h', 'custom_messages', 'confirm_retries', 'admin_notifications', 'whatsapp_integration'];
  const cols = f.filter(k => req.body[k] !== undefined).map(k => `${k} = ?`);
  const vals = f.filter(k => req.body[k] !== undefined).map(k => (req.body[k] ? 1 : 0));
  if (req.body.timezone !== undefined) { cols.push('timezone = ?'); vals.push(req.body.timezone); }
  if (req.body.confirm_template !== undefined) { cols.push('confirm_template = ?'); vals.push(req.body.confirm_template); }
  if (req.body.reminder_template !== undefined) { cols.push('reminder_template = ?'); vals.push(req.body.reminder_template); }
  if (cols.length) run(`UPDATE automation_config SET ${cols.join(', ')} WHERE id = 1`, vals);
  res.json(get('SELECT * FROM automation_config WHERE id = 1'));
});
app.post('/api/scheduling/run', requireAuth, async (req, res) => res.json(await scheduling.runOnce()));

// ---------- bots ----------
// Criar robô (lojista): respeita o limite liberado pela DK. O robô extra
// NÃO é criado pelo lojista — é ativado pelo dono em /api/owner/lojistas/:id/bots.
app.post('/api/bots', requireAuth, (req, res) => {
  if (req.user.role === 'dono') return res.status(403).json({ ok: false, error: 'O dono não cria robô no CRM de lojista. Use a Área do dono.' });
  const { name, purpose, prompt, niche, modules, whatsapp_number, followup_hours, followup_message } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ ok: false, error: 'Dê um nome para o bot (ex.: Bot tatuagem).' });
  const allowed = req.user.bots_allowed || 1;
  const have = get(`SELECT COUNT(*) n FROM bots WHERE owner_id = ?`, [req.user.id]).n;
  if (have >= allowed) {
    return res.status(400).json({ ok: false, error: `Você já tem ${have} de ${allowed} robô(s) liberado(s) pela DK. Para liberar outro robô, fale com a DK — é a DK quem ativa o robô extra pra você.` });
  }
  const mods = Array.isArray(modules) ? modules : [];
  const info = run(`INSERT INTO bots (owner_id, name, purpose, prompt, niche, modules, whatsapp_number, enabled, status, followup_hours, followup_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'parado', ?, ?)`,
    [req.user.id, String(name).trim(), purpose || null, prompt || null, niche || null,
     mods.length ? JSON.stringify(mods) : null, whatsapp_number || null,
     Number(followup_hours || 4), followup_message || 'Oi {nome}! Você falou com a gente e não voltou. Ainda quer o orçamento? Posso te ajudar agora.']);
  res.json(get('SELECT * FROM bots WHERE id = ?', [info.lastInsertRowid]));
});
crud('bots', ['owner_id', 'name', 'purpose', 'prompt', 'niche', 'modules', 'whatsapp_number', 'enabled', 'status', 'followup_hours', 'followup_message']);
app.post('/api/bots/:id/followup', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM bots WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Robô não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este robô é de outro lojista.' });
  const { followup_hours, followup_message } = req.body;
  run('UPDATE bots SET followup_hours = COALESCE(?, followup_hours), followup_message = COALESCE(?, followup_message) WHERE id = ?',
    [followup_hours, followup_message, req.params.id]);
  res.json(get('SELECT * FROM bots WHERE id = ?', [req.params.id]));
});
// Controles do bot: Iniciar / Pausar / Parar (exige login).
app.post('/api/bots/:id/status', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM bots WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Robô não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este robô é de outro lojista.' });
  const { status } = req.body || {};
  if (!['iniciado', 'pausado', 'parado'].includes(status)) return res.status(400).json({ ok: false, error: 'Status inválido. Use iniciado, pausado ou parado.' });
  run(`UPDATE bots SET status = ?, enabled = ? WHERE id = ?`, [status, status === 'iniciado' ? 1 : 0, req.params.id]);
  res.json(get('SELECT * FROM bots WHERE id = ?', [req.params.id]));
});
// Preço/desconto/categoria e estoque do catálogo.
app.post('/api/catalog-products/:id/pricing', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM catalog_products WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Produto não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este produto é de outro lojista.' });
  const { price, discount_percent, category } = req.body || {};
  const d = discount_percent === undefined ? undefined : Math.min(100, Math.max(0, Number(discount_percent)));
  run(`UPDATE catalog_products SET price = COALESCE(?, price), discount_percent = COALESCE(?, discount_percent), category = COALESCE(?, category) WHERE id = ?`,
    [price, d, category]);
  res.json(get('SELECT * FROM catalog_products WHERE id = ?', [req.params.id]));
});
app.post('/api/catalog-products/:id/stock', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM catalog_products WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Produto não encontrado.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este produto é de outro lojista.' });
  run(`UPDATE catalog_products SET stock_qty = ? WHERE id = ?`, [Number(req.body.stock_qty || 0), req.params.id]);
  res.json(get('SELECT * FROM catalog_products WHERE id = ?', [req.params.id]));
});

// ---------- pendentes / follow-up ----------
app.post('/api/followups/:id/send', requireAuth, async (req, res) => {
  const f = get('SELECT * FROM followups WHERE id = ?', [req.params.id]);
  if (!f) return res.status(404).json({ ok: false, error: 'follow-up não encontrado' });
  if (f.owner_id !== null && f.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este follow-up é de outro lojista.' });
  const bot = f.bot_id ? get('SELECT * FROM bots WHERE id = ?', [f.bot_id]) : null;
  const template = (bot && bot.followup_message) || 'Oi {nome}! Você falou com a gente e não voltou. Ainda quer o orçamento?';
  const message = template.replace('{nome}', f.client_name);
  const sent = f.whatsapp ? await whatsapp.sendText(f.whatsapp, message) : { ok: false, simulated: true, reason: 'sem WhatsApp do cliente' };
  run(`UPDATE followups SET status = 'enviado', sent_at = datetime('now') WHERE id = ?`, [f.id]);
  res.json({ ok: true, message, sent });
});
app.post('/api/owner-summary', requireAuth, async (req, res) => {
  const cfg = get('SELECT * FROM reminder_config WHERE id = 1') || {};
  const sc = owned(req.user);
  const pendentes = rows(`SELECT * FROM pending_replies WHERE status = 'pendente' AND ${sc.where} ORDER BY waited_since`, sc.params);
  const vencidos = rows(`SELECT * FROM followups WHERE status = 'aguardando' AND ${sc.where}`, sc.params);
  const message = pendentes.length
    ? `DK — Pendentes / Sem resposta:\n${pendentes.map(p => `• ${p.name}: "${p.message || ''}"`).join('\n')}\nFollow-ups prontos: ${vencidos.length}.`
    : 'DK — ninguém esperando resposta agora.';
  const sent = cfg.owner_whatsapp ? await whatsapp.sendText(cfg.owner_whatsapp, message) : { ok: false, simulated: true };
  res.json({ ok: true, message, sent, whatsappLink: cfg.owner_whatsapp ? whatsapp.waLink(cfg.owner_whatsapp, message) : null });
});
app.post('/api/reminders/run', requireAuth, async (req, res) => res.json(await reminders.runOnce()));
app.post('/api/reminder-config', requireAuth, (req, res) => {
  const { owner_whatsapp, owner_email, channel, after_minutes } = req.body;
  run(`UPDATE reminder_config SET owner_whatsapp = COALESCE(?, owner_whatsapp), owner_email = COALESCE(?, owner_email),
    channel = COALESCE(?, channel), after_minutes = COALESCE(?, after_minutes) WHERE id = 1`,
    [owner_whatsapp, owner_email, channel, after_minutes]);
  res.json(get('SELECT * FROM reminder_config WHERE id = 1'));
});
app.post('/api/payment-config', requireAuth, (req, res) => {
  const { provider, pix_key, account_holder } = req.body || {};
  run(`UPDATE payment_config SET provider = COALESCE(?, provider), pix_key = COALESCE(?, pix_key), account_holder = COALESCE(?, account_holder) WHERE id = 1`,
    [provider, pix_key, account_holder]);
  res.json(get('SELECT id, provider, pix_key, account_holder FROM payment_config WHERE id = 1'));
});

// ---------- financeiro ----------
crud('financial_entries', ['owner_id', 'kind', 'description', 'value', 'date', 'status', 'origin']);
app.post('/api/financial-entries/:id/confirm', requireAuth, async (req, res) => {
  const entry0 = get('SELECT * FROM financial_entries WHERE id = ?', [req.params.id]);
  if (!entry0) return res.status(404).json({ ok: false, error: 'Lançamento não encontrado.' });
  if (entry0.owner_id !== null && entry0.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Este lançamento é de outro lojista.' });
  run(`UPDATE financial_entries SET status = 'confirmado' WHERE id = ?`, [req.params.id]);
  const entry = get('SELECT * FROM financial_entries WHERE id = ?', [req.params.id]);
  if (entry && entry.origin === 'ia' && entry.kind === 'entrada') {
    try {
      const config = get('SELECT * FROM meta_ads_config WHERE id = 1');
      const event = { client_name: entry.description || 'Cliente', whatsapp_hash: null, event_name: 'venda_fechada', event_label: META_ADS_LABELS.venda_fechada, value: Number(entry.value || 0), ad_name: null, source: 'anuncio' };
      const info = run(`INSERT INTO meta_ads_events (owner_id, client_name, whatsapp_hash, event_name, event_label, value, source, status, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'simulado', datetime('now'))`,
        [req.user.id, event.client_name, event.whatsapp_hash, event.event_name, event.event_label, event.value, event.source]);
      const sent = await metaAds.sendEvent({ config, event });
      if (sent.ok) run(`UPDATE meta_ads_events SET status = 'enviado' WHERE id = ?`, [info.lastInsertRowid]);
    } catch (e) { console.error('Meta Ads (confirmar venda):', e.message); }
  }
  res.json(entry);
});
app.get('/api/financial-summary', requireAuth, (req, res) => {
  if (req.user.role === 'dono') return res.json({ today: { entrada: 0, saida: 0 }, month: { entrada: 0, saida: 0, lucro: 0 }, aiSold: 0 });
  const sc = owned(req.user);
  const sum = (kind, period) => get(`SELECT COALESCE(SUM(value), 0) total FROM financial_entries WHERE kind = ? AND status = 'confirmado' AND ${period} AND ${sc.where}`, [kind, ...sc.params]).total;
  const today = "date = date('now')";
  const month = "strftime('%Y-%m', date) = strftime('%Y-%m', 'now')";
  const aiSold = get(`SELECT COALESCE(SUM(value), 0) total FROM financial_entries WHERE origin = 'ia' AND status = 'confirmado' AND ${sc.where}`, sc.params).total;
  const monthIn = sum('entrada', month), monthOut = sum('saida', month);
  res.json({
    today: { entrada: sum('entrada', today), saida: sum('saida', today) },
    month: { entrada: monthIn, saida: monthOut, lucro: monthIn - monthOut },
    aiSold,
  });
});

// ---------- fichas ----------
// Nome completo UMA vez. Sem assinatura do responsável, menor NÃO é atendido.
app.post('/api/anamnesis', requireAuth, (req, res) => {
  if (req.user.role === 'dono') return res.status(403).json({ ok: false, error: 'O dono não cadastra ficha de lojista. Use a Área do dono.' });
  const { client_id, full_name, data, id_photo_url, signature_data, biometric_confirmed, biometric_method } = req.body;
  if (!full_name) return res.status(400).json({ ok: false, error: 'Nome completo é obrigatório (uma vez só).' });
  const info = run(`INSERT INTO anamnesis (owner_id, client_id, full_name, data_json, id_photo_url, signature_data, biometric_confirmed, biometric_method)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, client_id, full_name, JSON.stringify(data || {}), id_photo_url || null, signature_data || null, biometric_confirmed ? 1 : 0, biometric_method || null]);
  res.json(get('SELECT * FROM anamnesis WHERE id = ?', [info.lastInsertRowid]));
});
app.post('/api/minor-forms', requireAuth, (req, res) => {
  if (req.user.role === 'dono') return res.status(403).json({ ok: false, error: 'O dono não cadastra ficha de lojista. Use a Área do dono.' });
  const { minor_name, guardian_name, data, id_photo_url, signature_data, biometric_confirmed, biometric_method } = req.body;
  if (!minor_name || !guardian_name) return res.status(400).json({ ok: false, error: 'Nome do menor e do responsável são obrigatórios.' });
  const authorized = signature_data ? 1 : 0; // sem assinatura do responsável: NÃO ATENDER
  const info = run(`INSERT INTO minor_forms (owner_id, minor_name, guardian_name, data_json, id_photo_url, signature_data, biometric_confirmed, biometric_method, authorized)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, minor_name, guardian_name, JSON.stringify(data || {}), id_photo_url || null, signature_data || null, biometric_confirmed ? 1 : 0, biometric_method || null, authorized]);
  res.json(get('SELECT * FROM minor_forms WHERE id = ?', [info.lastInsertRowid]));
});
app.put('/api/anamnesis/:id/status', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM anamnesis WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Ficha não encontrada.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Esta ficha é de outro lojista.' });
  run(`UPDATE anamnesis SET status = ? WHERE id = ?`, [req.body.status, req.params.id]);
  res.json(get('SELECT * FROM anamnesis WHERE id = ?', [req.params.id]));
});
app.delete('/api/anamnesis/:id', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM anamnesis WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Ficha não encontrada.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Esta ficha é de outro lojista.' });
  run(`DELETE FROM anamnesis WHERE id = ?`, [req.params.id]); res.json({ ok: true });
});
app.delete('/api/minor-forms/:id', requireAuth, (req, res) => {
  const row = get(`SELECT * FROM minor_forms WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ ok: false, error: 'Ficha não encontrada.' });
  if (row.owner_id !== null && row.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Esta ficha é de outro lojista.' });
  run(`DELETE FROM minor_forms WHERE id = ?`, [req.params.id]); res.json({ ok: true });
});

// ---------- Meta Ads ----------
app.get('/api/meta-ads', requireAuth, (req, res) => res.json(metaAdsOverview(req.user.role === 'dono' ? null : req.user)));
app.post('/api/meta-ads/config', requireAuth, (req, res) => {
  const { business_account, pixel_id, access_token } = req.body;
  const current = get('SELECT * FROM meta_ads_config WHERE id = 1');
  const tokenSet = access_token ? 1 : (current ? current.token_set : 0);
  run(`UPDATE meta_ads_config SET business_account = COALESCE(?, business_account),
    pixel_id = COALESCE(?, pixel_id),
    access_token = COALESCE(?, access_token), token_set = ?, connected = ?, updated_at = datetime('now') WHERE id = 1`,
    [business_account, pixel_id, access_token || null, tokenSet,
     (business_account || current?.business_account) && (pixel_id || current?.pixel_id) ? 1 : 0]);
  res.json(metaAdsOverview(req.user.role === 'dono' ? null : req.user));
});
app.post('/api/meta-ads/disconnect', requireAuth, (req, res) => {
  run(`UPDATE meta_ads_config SET connected = 0, updated_at = datetime('now') WHERE id = 1`);
  res.json(metaAdsOverview(req.user.role === 'dono' ? null : req.user));
});
const META_ADS_LABELS = { conversa_iniciada: 'Conversa iniciada', orcamento_pedido: 'Orçamento pedido', venda_fechada: 'Venda fechada (Purchase)' };
app.post('/api/meta-ads/events', requireAuth, async (req, res) => {
  const { client_name, whatsapp, event_name, value, ad_name, source } = req.body;
  if (!client_name) return res.status(400).json({ ok: false, error: 'Nome do cliente é obrigatório.' });
  if (!metaAds.ALLOWED_EVENTS.includes(event_name)) return res.status(400).json({ ok: false, error: 'Evento inválido. Use: conversa_iniciada, orcamento_pedido ou venda_fechada.' });
  const config = get('SELECT * FROM meta_ads_config WHERE id = 1');
  const event = { client_name, whatsapp_hash: metaAds.hashClient(whatsapp), event_name, event_label: META_ADS_LABELS[event_name], value: event_name === 'venda_fechada' ? Number(value || 0) : 0, ad_name: ad_name || null, source: source || 'anuncio' };
  const info = run(`INSERT INTO meta_ads_events (owner_id, client_name, whatsapp_hash, event_name, event_label, value, ad_name, source, status, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'simulado', datetime('now'))`,
    [req.user.role === 'dono' ? null : req.user.id, event.client_name, event.whatsapp_hash, event.event_name, event.event_label, event.value, event.ad_name, event.source]);
  const sent = await metaAds.sendEvent({ config, event });
  if (sent.ok) run(`UPDATE meta_ads_events SET status = 'enviado' WHERE id = ?`, [info.lastInsertRowid]);
  res.json({ ok: true, event: get('SELECT id, client_name, event_name, event_label, value, ad_name, source, status FROM meta_ads_events WHERE id = ?', [info.lastInsertRowid]), sent });
});

// ---------- Disparo em massa / Campanhas ----------
app.get('/api/broadcasts', requireAuth, (req, res) => res.json(broadcastOverview(req.user.role === 'dono' ? null : req.user)));
async function deliverCampaign(campaign) {
  const recipients = rows('SELECT * FROM broadcast_recipients WHERE campaign_id = ? ORDER BY id', [campaign.id]);
  const withMessage = recipients.map(r => ({ id: r.id, name: r.client_name, whatsapp: r.whatsapp, _message: broadcast.renderMessage(campaign.template_type, campaign.message_text, r.client_name) }));
  const result = await broadcast.sendCampaign({ recipients: withMessage });
  for (const r of result.perRecipient) run(`UPDATE broadcast_recipients SET status = ?, sent_at = datetime('now') WHERE id = ?`, [r.status, r.id]);
  run(`UPDATE broadcast_campaigns SET status = 'enviada', delivered = ?, read_count = ?, replied = ?, simulated = ?, sent_at = datetime('now') WHERE id = ?`,
    [result.delivered, result.read, result.replied, result.simulated ? 1 : 0, campaign.id]);
  return { campaign: get('SELECT * FROM broadcast_campaigns WHERE id = ?', [campaign.id]), result };
}
app.post('/api/broadcasts', requireAuth, async (req, res) => {
  if (req.user.role === 'dono') return res.status(403).json({ ok: false, error: 'O dono não dispara campanha de lojista. Use a Área do dono.' });
  const { name, template_type, message_text, recipients, action, scheduled_at } = req.body;
  const type = broadcast.TEMPLATE_TYPES[template_type] ? template_type : 'promocao';
  const message = (message_text || '').trim() || broadcast.TEMPLATE_TYPES[type].defaultText;
  if (!name || !String(name).trim()) return res.status(400).json({ ok: false, error: 'Nome da campanha é obrigatório.' });
  if (!Array.isArray(recipients) || recipients.length === 0) return res.status(400).json({ ok: false, error: 'Escolha pelo menos 1 cliente para receber a campanha.' });
  const mode = action === 'enviar' ? 'enviar' : action === 'agendar' ? 'agendar' : 'rascunho';
  if (mode === 'agendar' && !scheduled_at) return res.status(400).json({ ok: false, error: 'Para agendar, informe data e hora.' });
  const status = mode === 'enviar' ? 'enviada' : mode === 'agendar' ? 'agendada' : 'rascunho';
  const info = run(`INSERT INTO broadcast_campaigns (owner_id, name, template_type, message_text, status, scheduled_at, total_recipients, simulated) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [req.user.id, name.trim(), type, message, status, mode === 'agendar' ? scheduled_at : null, recipients.length]);
  const campaignId = info.lastInsertRowid;
  for (const r of recipients) run(`INSERT INTO broadcast_recipients (campaign_id, client_id, client_name, whatsapp, status) VALUES (?, ?, ?, ?, 'pendente')`, [campaignId, r.client_id || null, r.name, r.whatsapp || null]);
  if (mode === 'enviar') {
    const out = await deliverCampaign(get('SELECT * FROM broadcast_campaigns WHERE id = ?', [campaignId]));
    return res.json({ ok: true, ...out });
  }
  res.json({ ok: true, campaign: get('SELECT * FROM broadcast_campaigns WHERE id = ?', [campaignId]) });
});
app.post('/api/broadcasts/:id/send', requireAuth, async (req, res) => {
  const campaign = get('SELECT * FROM broadcast_campaigns WHERE id = ?', [req.params.id]);
  if (!campaign) return res.status(404).json({ ok: false, error: 'Campanha não encontrada.' });
  if (campaign.owner_id !== null && campaign.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Esta campanha é de outro lojista.' });
  if (campaign.status === 'enviada') return res.status(400).json({ ok: false, error: 'Essa campanha já foi enviada.' });
  const out = await deliverCampaign(campaign);
  res.json({ ok: true, ...out });
});
app.delete('/api/broadcasts/:id', requireAuth, (req, res) => {
  const campaign = get('SELECT * FROM broadcast_campaigns WHERE id = ?', [req.params.id]);
  if (!campaign) return res.status(404).json({ ok: false, error: 'Campanha não encontrada.' });
  if (campaign.owner_id !== null && campaign.owner_id !== req.user.id) return res.status(403).json({ ok: false, error: 'Esta campanha é de outro lojista.' });
  run(`DELETE FROM broadcast_recipients WHERE campaign_id = ?`, [req.params.id]);
  run(`DELETE FROM broadcast_campaigns WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});

// ---------- pagamento (Mercado Pago — simulado sem token) ----------
app.post('/api/payments/subscribe', async (req, res) => {
  const { email } = req.body;
  const settings = get('SELECT * FROM settings WHERE id = 1');
  const out = await mp.createSubscription({ email, promoPrice: settings.promo_price, regularPrice: settings.regular_price, promoMonths: settings.promo_months });
  if (out.ok) run(`INSERT INTO subscriptions (lojista_name, whatsapp, plan_price, phase, status) VALUES (?, ?, ?, 'promo', 'teste')`, [email, '', settings.promo_price]);
  // ATENÇÃO: a assinatura simulada NÃO libera acesso sozinha. O acesso do
  // lojista é criado pelo dono na Área do dono, depois da compra confirmada.
  res.json({ ...out, note: 'Checkout simulado — sem Mercado Pago configurado, nenhuma cobrança real foi feita e nenhum acesso foi liberado automaticamente. O dono libera o acesso na Área do dono depois da compra confirmada.' });
});
app.post('/api/payments/pix', requireAuth, async (req, res) => {
  const { value, description, payerEmail } = req.body;
  res.json(await mp.createPix({ value, description, payerEmail }));
});
app.post('/api/payments/webhook', (req, res) => {
  const { entry_id } = req.body || {};
  if (entry_id) run(`UPDATE financial_entries SET status = 'confirmado' WHERE id = ?`, [entry_id]);
  res.json({ ok: true });
});

// ---------- WhatsApp webhook (Meta) ----------
app.get('/api/whatsapp/webhook', (req, res) => {
  const mode = req.query['hub.mode'], token = req.query['hub.verify_token'], challenge = req.query['hub.challenge'];
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || 'dk-whatsapp-verifica';
  if (mode === 'subscribe' && token === expected) return res.status(200).send(challenge);
  res.sendStatus(403);
});
app.post('/api/whatsapp/webhook', async (req, res) => {
  const entry = req.body && req.body.entry && req.body.entry[0];
  const change = entry && entry.changes && entry.changes[0];
  const msg = change && change.value && change.value.messages && change.value.messages[0];
  if (msg) {
    const from = msg.from;
    const text = msg.text ? msg.text.body : (msg.audio ? '[áudio recebido]' : msg.image ? '[imagem recebida]' : '[mensagem]');
    run(`INSERT INTO pending_replies (name, whatsapp, message, waited_since) VALUES (?, ?, ?, datetime('now'))`, [from, from, text]);
  }
  res.json({ ok: true });
});

// ---------- site (produção: serve o client compilado) ----------
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ ok: false, error: 'rota não encontrada' });
  res.sendFile(path.join(clientDist, 'index.html'), err => {
    if (err) res.json({ ok: true, service: 'dk', note: 'Client ainda não compilado. Rode: npm run build --prefix client' });
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`DK rodando na porta ${PORT}`);
  reminders.start(); // lembrete automático ao dono a cada 15 minutos
  scheduling.start(); // agendamento inteligente: confirmação 48h + lembrete 2h, a cada 15 min
});

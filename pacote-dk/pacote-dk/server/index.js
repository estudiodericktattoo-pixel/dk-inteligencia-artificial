// Servidor — DK Inteligência Artificial
// Node + Express + SQLite. Rotas espelham as ações do protótipo v17
// (ver docs/FEATURES.md para o mapa completo ação → rota).
// ATENÇÃO — autenticação: este pacote vem com seleção de área (dono/lojista)
// para demonstração, igual ao protótipo. ANTES de entregar a lojistas,
// ative login com senha e bloqueio no servidor (ver docs/LIMITES.md).
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');
const { detectArea, aiReply } = require('./services/ai');
const whatsapp = require('./services/whatsapp');
const mp = require('./services/mercadopago');
const metaAds = require('./services/metaAds');
const broadcast = require('./services/broadcast');
const reminders = require('./services/reminders');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const now = () => new Date().toISOString();

// ---------- utilidades ----------
// node:sqlite não aceita `undefined` como parâmetro (o better-sqlite3 aceitava
// e virava NULL). Por isso todo parâmetro undefined vira null aqui.
const norm = (params) => (params || []).map(v => (v === undefined ? null : v));
function rows(sql, params = []) { return db.prepare(sql).all(...norm(params)); }
function get(sql, params = []) { return db.prepare(sql).get(...norm(params)); }
function run(sql, params = []) { return db.prepare(sql).run(...norm(params)); }

// ---------- saúde / visão geral ----------
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'dk-inteligencia-artificial', version: '1.0.0' }));

app.get('/api/overview', (req, res) => {
  const settings = get('SELECT * FROM settings WHERE id = 1');
  res.json({
    settings,
    clients: rows('SELECT * FROM clients ORDER BY id DESC'),
    orders: rows('SELECT * FROM orders ORDER BY id DESC'),
    appointments: rows('SELECT * FROM appointments ORDER BY date, time'),
    charges: rows('SELECT * FROM charges ORDER BY due_date'),
    catalog: rows('SELECT * FROM catalog_products ORDER BY id DESC'),
    portfolio: rows('SELECT * FROM portfolio_items ORDER BY id DESC'),
    bots: rows('SELECT * FROM bots ORDER BY id'),
    pending: rows("SELECT * FROM pending_replies WHERE status = 'pendente' ORDER BY waited_since"),
    followups: rows('SELECT * FROM followups ORDER BY id DESC'),
    financial: rows('SELECT * FROM financial_entries ORDER BY date DESC, id DESC'),
    anamnesis: rows('SELECT * FROM anamnesis ORDER BY id DESC'),
    minorForms: rows('SELECT * FROM minor_forms ORDER BY id DESC'),
    subscriptions: rows('SELECT * FROM subscriptions ORDER BY id DESC'),
    workshopLeads: rows('SELECT * FROM workshop_leads ORDER BY id DESC'),
    remindersLog: rows('SELECT * FROM reminders_log ORDER BY id DESC LIMIT 50'),
    metaAds: metaAdsOverview(),
    broadcasts: broadcastOverview(),
  });
});

function broadcastOverview() {
  const campaigns = rows('SELECT * FROM broadcast_campaigns ORDER BY id DESC').map(c => ({
    ...c,
    recipients: rows('SELECT id, client_name, whatsapp, status FROM broadcast_recipients WHERE campaign_id = ? ORDER BY id', [c.id]),
  }));
  return { campaigns, templateTypes: broadcast.TEMPLATE_TYPES, rules: broadcast.RULES };
}

function metaAdsConfigPublic() {
  // O token NUNCA é devolvido — só o indicador de que existe um salvo.
  const c = get('SELECT id, business_account, pixel_id, token_set, connected, updated_at FROM meta_ads_config WHERE id = 1');
  return c || { business_account: null, pixel_id: null, token_set: 0, connected: 0 };
}

function metaAdsOverview() {
  const events = rows('SELECT id, client_name, event_name, event_label, value, currency, ad_name, source, status, sent_at, created_at FROM meta_ads_events ORDER BY id DESC');
  const sales = get(`SELECT COUNT(*) n, COALESCE(SUM(value), 0) total FROM meta_ads_events WHERE event_name = 'venda_fechada'`);
  return { config: metaAdsConfigPublic(), events, salesFromAds: sales.n, salesTotal: sales.total };
}

app.get('/api/settings', (req, res) => res.json(get('SELECT * FROM settings WHERE id = 1')));
app.post('/api/settings', (req, res) => {
  const { promo_price, regular_price, promo_months, extra_bot_price, store_name } = req.body;
  run(`UPDATE settings SET promo_price = COALESCE(?, promo_price), regular_price = COALESCE(?, regular_price),
    promo_months = COALESCE(?, promo_months), extra_bot_price = COALESCE(?, extra_bot_price),
    store_name = COALESCE(?, store_name) WHERE id = 1`,
    [promo_price, regular_price, promo_months, extra_bot_price, store_name]);
  res.json(get('SELECT * FROM settings WHERE id = 1'));
});

// ---------- bot de atendimento ----------
// O bot pergunta a área primeiro e depois conversa naquela área.
// O catálogo é filtrado pelo local: pediu trágus, manda só trágus — nunca boca.
app.post('/api/bot-reply', async (req, res) => {
  const { text, bot_id, area: areaIn, image_description } = req.body;
  const bot = bot_id ? get('SELECT * FROM bots WHERE id = ?', [bot_id]) : null;
  if (bot && !bot.enabled) return res.json({ reply: `O ${bot.name} está desligado no momento. Quer falar com outro atendimento?`, area: null });
  let area = areaIn || detectArea(text);
  // Se a mensagem é uma foto, a descrição da imagem (visão) define a área/local
  if (image_description) area = detectArea(image_description) || area;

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
  const out = await aiReply({ text: image_description ? `Foto enviada: ${image_description}. Mensagem: ${text || ''}` : text, area, bot, products });
  res.json({ ...out, products, bot: bot ? bot.name : 'Bot principal' });
});

// ---------- bot técnico (livre, qualquer dúvida técnica) ----------
app.post('/api/tech-bot-reply', async (req, res) => {
  const { text, image_description } = req.body;
  const out = await aiReply({
    text: image_description ? `Foto enviada: ${image_description}. Dúvida: ${text || ''}` : text,
    area: 'tecnico',
    bot: { prompt: 'Você é o bot técnico da DK para tatuadores e piercers. Responda QUALQUER dúvida técnica com detalhes práticos: traço estourando, diluir tinta/sumi, sombreado, agulha, voltagem, cicatrização, joia. Seja direto e seguro. Em português.' },
    products: [],
  });
  res.json(out);
});

// ---------- clientes / pedidos / agenda / cobrança ----------
function crud(table, fields) {
  app.post(`/api/${table}`, (req, res) => {
    const cols = fields.filter(f => req.body[f] !== undefined);
    const placeholders = cols.map(() => '?').join(',');
    const info = run(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${placeholders})`, cols.map(c => req.body[c]));
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, [info.lastInsertRowid]));
  });
  app.put(`/api/${table}/:id`, (req, res) => {
    const cols = fields.filter(f => req.body[f] !== undefined);
    if (!cols.length) return res.json(get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]));
    run(`UPDATE ${table} SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map(c => req.body[c]), req.params.id]);
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]));
  });
  app.delete(`/api/${table}/:id`, (req, res) => {
    run(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  });
}
crud('clients', ['owner_id', 'name', 'whatsapp', 'area', 'stage', 'notes']);
crud('orders', ['owner_id', 'client_id', 'description', 'value', 'status', 'origin']);
crud('appointments', ['owner_id', 'client_id', 'client_name', 'date', 'time', 'notes', 'status']);
crud('charges', ['owner_id', 'client_id', 'description', 'value', 'due_date', 'method', 'status']);
crud('catalog_products', ['owner_id', 'bot_id', 'name', 'location', 'price', 'photo_url', 'available']);
crud('portfolio_items', ['owner_id', 'title', 'photo_url', 'description']);
crud('workshop_leads', ['name', 'whatsapp', 'studio', 'city', 'interest', 'notes', 'status']);
crud('subscriptions', ['owner_id', 'lojista_name', 'whatsapp', 'plan_price', 'phase', 'started_at', 'status']);

// ---------- bots ----------
crud('bots', ['owner_id', 'name', 'purpose', 'prompt', 'niche', 'whatsapp_number', 'enabled', 'followup_hours', 'followup_message']);
app.post('/api/bots/:id/followup', (req, res) => {
  const { followup_hours, followup_message } = req.body;
  run('UPDATE bots SET followup_hours = COALESCE(?, followup_hours), followup_message = COALESCE(?, followup_message) WHERE id = ?',
    [followup_hours, followup_message, req.params.id]);
  res.json(get('SELECT * FROM bots WHERE id = ?', [req.params.id]));
});

// ---------- pendentes / follow-up ----------
crud('pending_replies', ['owner_id', 'bot_id', 'name', 'whatsapp', 'message', 'waited_since', 'reminded_at', 'status']);
crud('followups', ['owner_id', 'bot_id', 'client_name', 'whatsapp', 'context', 'hours_waiting', 'status', 'sent_at']);

app.post('/api/followups/:id/send', async (req, res) => {
  const f = get('SELECT * FROM followups WHERE id = ?', [req.params.id]);
  if (!f) return res.status(404).json({ ok: false, error: 'follow-up não encontrado' });
  const bot = f.bot_id ? get('SELECT * FROM bots WHERE id = ?', [f.bot_id]) : null;
  const template = (bot && bot.followup_message) || 'Oi {nome}! Você falou com a gente e não voltou. Ainda quer o orçamento?';
  const message = template.replace('{nome}', f.client_name);
  const sent = f.whatsapp ? await whatsapp.sendText(f.whatsapp, message) : { ok: false, simulated: true, reason: 'sem WhatsApp do cliente' };
  run(`UPDATE followups SET status = 'enviado', sent_at = datetime('now') WHERE id = ?`, [f.id]);
  res.json({ ok: true, message, sent });
});

// Resumo para o dono no WhatsApp dele (mesma informação do Pendentes)
app.post('/api/owner-summary', async (req, res) => {
  const cfg = get('SELECT * FROM reminder_config WHERE id = 1') || {};
  const pendentes = rows("SELECT * FROM pending_replies WHERE status = 'pendente' ORDER BY waited_since");
  const vencidos = rows("SELECT * FROM followups WHERE status = 'aguardando'");
  const message = pendentes.length
    ? `DK — Pendentes / Sem resposta:\n${pendentes.map(p => `• ${p.name}: "${p.message || ''}"`).join('\n')}\nFollow-ups prontos: ${vencidos.length}.`
    : 'DK — ninguém esperando resposta agora.';
  const sent = cfg.owner_whatsapp ? await whatsapp.sendText(cfg.owner_whatsapp, message) : { ok: false, simulated: true };
  res.json({ ok: true, message, sent, whatsappLink: cfg.owner_whatsapp ? whatsapp.waLink(cfg.owner_whatsapp, message) : null });
});

// Lembrete automático: também pode ser chamado manualmente (botão "Testar agora")
app.post('/api/reminders/run', async (req, res) => res.json(await reminders.runOnce()));
app.post('/api/reminder-config', (req, res) => {
  const { owner_whatsapp, owner_email, channel, after_minutes } = req.body;
  run(`UPDATE reminder_config SET owner_whatsapp = COALESCE(?, owner_whatsapp), owner_email = COALESCE(?, owner_email),
    channel = COALESCE(?, channel), after_minutes = COALESCE(?, after_minutes) WHERE id = 1`,
    [owner_whatsapp, owner_email, channel, after_minutes]);
  res.json(get('SELECT * FROM reminder_config WHERE id = 1'));
});

// ---------- financeiro ----------
// Regra: venda da IA nasce "pendente" (aguardando Pix) e só entra no total
// quando confirmada. Saídas são lançadas à mão pelo profissional.
crud('financial_entries', ['owner_id', 'kind', 'description', 'value', 'date', 'status', 'origin']);
app.post('/api/financial-entries/:id/confirm', async (req, res) => {
  run(`UPDATE financial_entries SET status = 'confirmado' WHERE id = ?`, [req.params.id]);
  const entry = get('SELECT * FROM financial_entries WHERE id = ?', [req.params.id]);
  // Venda da IA confirmada (Pix pago) → avisa a Meta que o anúncio vendeu.
  // Só acontece se o Meta Ads estiver conectado; sem token real, fica "simulado".
  if (entry && entry.origin === 'ia' && entry.kind === 'entrada') {
    try {
      const config = get('SELECT * FROM meta_ads_config WHERE id = 1');
      const event = {
        client_name: entry.description || 'Cliente',
        whatsapp_hash: null,
        event_name: 'venda_fechada',
        event_label: META_ADS_LABELS.venda_fechada,
        value: Number(entry.value || 0),
        ad_name: null,
        source: 'anuncio',
      };
      const info = run(`INSERT INTO meta_ads_events
        (client_name, whatsapp_hash, event_name, event_label, value, source, status, sent_at)
        VALUES (?, ?, ?, ?, ?, ?, 'simulado', datetime('now'))`,
        [event.client_name, event.whatsapp_hash, event.event_name, event.event_label, event.value, event.source]);
      const sent = await metaAds.sendEvent({ config, event });
      if (sent.ok) run(`UPDATE meta_ads_events SET status = 'enviado' WHERE id = ?`, [info.lastInsertRowid]);
    } catch (e) { console.error('Meta Ads (confirmar venda):', e.message); }
  }
  res.json(entry);
});
app.get('/api/financial-summary', (req, res) => {
  const sum = (kind, period) => get(
    `SELECT COALESCE(SUM(value), 0) total FROM financial_entries WHERE kind = ? AND status = 'confirmado' AND ${period}`,
    [kind]).total;
  const today = "date = date('now')";
  const month = "strftime('%Y-%m', date) = strftime('%Y-%m', 'now')";
  const aiSold = get(`SELECT COALESCE(SUM(value), 0) total FROM financial_entries WHERE origin = 'ia' AND status = 'confirmado'`).total;
  res.json({
    today: { entrada: sum('entrada', today), saida: sum('saida', today) },
    month: { entrada: sum('entrada', month), saida: sum('saida', month) },
    aiSold,
  });
});

// ---------- fichas ----------
// Nome completo UMA vez (v17). Sem assinatura do responsável, menor NÃO é atendido.
app.post('/api/anamnesis', (req, res) => {
  const { owner_id, client_id, full_name, data, id_photo_url, signature_data, biometric_confirmed, biometric_method } = req.body;
  if (!full_name) return res.status(400).json({ ok: false, error: 'Nome completo é obrigatório (uma vez só).' });
  const info = run(`INSERT INTO anamnesis (owner_id, client_id, full_name, data_json, id_photo_url, signature_data, biometric_confirmed, biometric_method)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [owner_id, client_id, full_name, JSON.stringify(data || {}), id_photo_url || null, signature_data || null, biometric_confirmed ? 1 : 0, biometric_method || null]);
  res.json(get('SELECT * FROM anamnesis WHERE id = ?', [info.lastInsertRowid]));
});
app.post('/api/minor-forms', (req, res) => {
  const { owner_id, minor_name, guardian_name, data, id_photo_url, signature_data, biometric_confirmed, biometric_method } = req.body;
  if (!minor_name || !guardian_name) return res.status(400).json({ ok: false, error: 'Nome do menor e do responsável são obrigatórios.' });
  const authorized = signature_data ? 1 : 0; // sem assinatura do responsável: NÃO ATENDER
  const info = run(`INSERT INTO minor_forms (owner_id, minor_name, guardian_name, data_json, id_photo_url, signature_data, biometric_confirmed, biometric_method, authorized)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [owner_id, minor_name, guardian_name, JSON.stringify(data || {}), id_photo_url || null, signature_data || null, biometric_confirmed ? 1 : 0, biometric_method || null, authorized]);
  res.json(get('SELECT * FROM minor_forms WHERE id = ?', [info.lastInsertRowid]));
});

// ---------- Meta Ads (API de Conversões da Meta) ----------
// Conectar Meta Ads: anúncio Click to WhatsApp → bot atende → venda fechada
// → CRM avisa a Meta. No pacote a conexão é SIMULADA: sem token real no
// ambiente, os eventos só são registrados como "simulado".
app.get('/api/meta-ads', (req, res) => res.json(metaAdsOverview()));

app.post('/api/meta-ads/config', (req, res) => {
  const { business_account, pixel_id, access_token } = req.body;
  const current = get('SELECT * FROM meta_ads_config WHERE id = 1');
  // Se o token vier vazio, mantém o token já salvo (igual ao protótipo).
  const tokenSet = access_token ? 1 : (current ? current.token_set : 0);
  run(`UPDATE meta_ads_config SET business_account = COALESCE(?, business_account),
    pixel_id = COALESCE(?, pixel_id),
    access_token = COALESCE(?, access_token), token_set = ?, connected = ?, updated_at = datetime('now') WHERE id = 1`,
    [business_account, pixel_id, access_token || null, tokenSet,
     (business_account || current?.business_account) && (pixel_id || current?.pixel_id) ? 1 : 0]);
  res.json(metaAdsOverview());
});

app.post('/api/meta-ads/disconnect', (req, res) => {
  run(`UPDATE meta_ads_config SET connected = 0, updated_at = datetime('now') WHERE id = 1`);
  res.json(metaAdsOverview());
});

const META_ADS_LABELS = {
  conversa_iniciada: 'Conversa iniciada',
  orcamento_pedido: 'Orçamento pedido',
  venda_fechada: 'Venda fechada (Purchase)',
};

app.post('/api/meta-ads/events', async (req, res) => {
  const { client_name, whatsapp, event_name, value, ad_name, source } = req.body;
  if (!client_name) return res.status(400).json({ ok: false, error: 'Nome do cliente é obrigatório.' });
  if (!metaAds.ALLOWED_EVENTS.includes(event_name)) {
    return res.status(400).json({ ok: false, error: 'Evento inválido. Use: conversa_iniciada, orcamento_pedido ou venda_fechada.' });
  }
  const config = get('SELECT * FROM meta_ads_config WHERE id = 1');
  const event = {
    client_name,
    whatsapp_hash: metaAds.hashClient(whatsapp),
    event_name,
    event_label: META_ADS_LABELS[event_name],
    value: event_name === 'venda_fechada' ? Number(value || 0) : 0,
    ad_name: ad_name || null,
    source: source || 'anuncio',
  };
  const info = run(`INSERT INTO meta_ads_events
    (client_name, whatsapp_hash, event_name, event_label, value, ad_name, source, status, sent_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'simulado', datetime('now'))`,
    [event.client_name, event.whatsapp_hash, event.event_name, event.event_label, event.value, event.ad_name, event.source]);
  const sent = await metaAds.sendEvent({ config, event });
  if (sent.ok) run(`UPDATE meta_ads_events SET status = 'enviado' WHERE id = ?`, [info.lastInsertRowid]);
  res.json({ ok: true, event: get('SELECT id, client_name, event_name, event_label, value, ad_name, source, status FROM meta_ads_events WHERE id = ?', [info.lastInsertRowid]), sent });
});

// ---------- Disparo em massa / Campanhas (API oficial do WhatsApp — Meta) ----------
// Regras da Meta: só para quem já falou com a loja e autorizou, só mensagem
// modelo aprovada, limite por dia, spam bloqueia o número. No pacote o envio
// é SIMULADO sem WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID de verdade.
app.get('/api/broadcasts', (req, res) => res.json(broadcastOverview()));

async function deliverCampaign(campaign) {
  const recipients = rows('SELECT * FROM broadcast_recipients WHERE campaign_id = ? ORDER BY id', [campaign.id]);
  const withMessage = recipients.map(r => ({
    id: r.id,
    name: r.client_name,
    whatsapp: r.whatsapp,
    _message: broadcast.renderMessage(campaign.template_type, campaign.message_text, r.client_name),
  }));
  const result = await broadcast.sendCampaign({ recipients: withMessage });
  for (const r of result.perRecipient) {
    run(`UPDATE broadcast_recipients SET status = ?, sent_at = datetime('now') WHERE id = ?`, [r.status, r.id]);
  }
  run(`UPDATE broadcast_campaigns SET status = 'enviada', delivered = ?, read_count = ?, replied = ?,
    simulated = ?, sent_at = datetime('now') WHERE id = ?`,
    [result.delivered, result.read, result.replied, result.simulated ? 1 : 0, campaign.id]);
  return { campaign: get('SELECT * FROM broadcast_campaigns WHERE id = ?', [campaign.id]), result };
}

app.post('/api/broadcasts', async (req, res) => {
  const { name, template_type, message_text, recipients, action, scheduled_at } = req.body;
  const type = broadcast.TEMPLATE_TYPES[template_type] ? template_type : 'promocao';
  const message = (message_text || '').trim() || broadcast.TEMPLATE_TYPES[type].defaultText;
  if (!name || !String(name).trim()) return res.status(400).json({ ok: false, error: 'Nome da campanha é obrigatório.' });
  if (!Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({ ok: false, error: 'Escolha pelo menos 1 cliente para receber a campanha.' });
  }
  const mode = action === 'enviar' ? 'enviar' : action === 'agendar' ? 'agendar' : 'rascunho';
  if (mode === 'agendar' && !scheduled_at) return res.status(400).json({ ok: false, error: 'Para agendar, informe data e hora.' });
  const status = mode === 'enviar' ? 'enviada' : mode === 'agendar' ? 'agendada' : 'rascunho';
  const info = run(`INSERT INTO broadcast_campaigns
    (name, template_type, message_text, status, scheduled_at, total_recipients, simulated)
    VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [name.trim(), type, message, status, mode === 'agendar' ? scheduled_at : null, recipients.length]);
  const campaignId = info.lastInsertRowid;
  for (const r of recipients) {
    run(`INSERT INTO broadcast_recipients (campaign_id, client_id, client_name, whatsapp, status)
      VALUES (?, ?, ?, ?, 'pendente')`,
      [campaignId, r.client_id || null, r.name, r.whatsapp || null]);
  }
  if (mode === 'enviar') {
    const out = await deliverCampaign(get('SELECT * FROM broadcast_campaigns WHERE id = ?', [campaignId]));
    return res.json({ ok: true, ...out });
  }
  res.json({ ok: true, campaign: get('SELECT * FROM broadcast_campaigns WHERE id = ?', [campaignId]) });
});

app.post('/api/broadcasts/:id/send', async (req, res) => {
  const campaign = get('SELECT * FROM broadcast_campaigns WHERE id = ?', [req.params.id]);
  if (!campaign) return res.status(404).json({ ok: false, error: 'Campanha não encontrada.' });
  if (campaign.status === 'enviada') return res.status(400).json({ ok: false, error: 'Essa campanha já foi enviada.' });
  const out = await deliverCampaign(campaign);
  res.json({ ok: true, ...out });
});

app.delete('/api/broadcasts/:id', (req, res) => {
  run(`DELETE FROM broadcast_recipients WHERE campaign_id = ?`, [req.params.id]);
  run(`DELETE FROM broadcast_campaigns WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});

// ---------- pagamento (Mercado Pago) ----------
app.post('/api/payments/subscribe', async (req, res) => {
  const { email } = req.body;
  const settings = get('SELECT * FROM settings WHERE id = 1');
  const out = await mp.createSubscription({ email, promoPrice: settings.promo_price, regularPrice: settings.regular_price, promoMonths: settings.promo_months });
  if (out.ok) {
    run(`INSERT INTO subscriptions (lojista_name, whatsapp, plan_price, phase, status) VALUES (?, ?, ?, 'promo', 'teste')`,
      [email, '', settings.promo_price]);
  }
  res.json(out);
});
app.post('/api/payments/pix', async (req, res) => {
  const { value, description, payerEmail } = req.body;
  res.json(await mp.createPix({ value, description, payerEmail }));
});
// Webhook do Mercado Pago: confirma o Pix e a venda da IA vira "recebido"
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
  // Mensagem recebida no número do bot → registrar pendente e responder via /api/bot-reply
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

// ---------- nicho / entrega ----------
app.post('/api/niche-config', (req, res) => {
  const { niche, modules, prompt_template } = req.body;
  run(`UPDATE niche_config SET niche = COALESCE(?, niche), modules_json = COALESCE(?, modules_json), prompt_template = COALESCE(?, prompt_template) WHERE id = 1`,
    [niche, modules ? JSON.stringify(modules) : null, prompt_template]);
  res.json(get('SELECT * FROM niche_config WHERE id = 1'));
});
app.get('/api/niche-presets/:niche', (req, res) => {
  const presets = {
    tatuagem: { modules: { clientes: true, pedidos: true, catalogo: true, portfolio: true, agenda: true, cobranca: true, anamnese: true, menor: true }, prompt: 'Você atende clientes de tatuagem: pergunte o desenho, tamanho e local, passe o valor ou guarde para o tatuador passar o orçamento depois.' },
    piercing: { modules: { clientes: true, pedidos: true, catalogo: true, portfolio: true, agenda: true, cobranca: true, anamnese: true, menor: true }, prompt: 'Você atende clientes de piercing: pergunte o local (ex.: trágus) e mostre SÓ as joias daquele local, nunca de outro local.' },
    estetica: { modules: { clientes: true, pedidos: true, catalogo: true, portfolio: true, agenda: true, cobranca: true, anamnese: true, menor: true }, prompt: 'Você atende clientes de estética: pergunte o procedimento e envie a ficha de anamnese antes do atendimento.' },
    loja: { modules: { clientes: true, pedidos: true, catalogo: true, portfolio: true, agenda: false, cobranca: true, anamnese: false, menor: false }, prompt: 'Você atende clientes de loja: mostre os produtos, tire dúvidas e feche a venda com Pix.' },
    mecanico: { modules: { clientes: true, pedidos: true, catalogo: false, portfolio: true, agenda: true, cobranca: true, anamnese: false, menor: false }, prompt: 'Você atende clientes de oficina mecânica: pergunte o carro, o ano e o problema, e agende a revisão.' },
    empresa: { modules: { clientes: true, pedidos: true, catalogo: false, portfolio: false, agenda: true, cobranca: true, anamnese: false, menor: false }, prompt: 'Você é a secretária da empresa: atenda, anote o recado e agende.' },
  };
  res.json(presets[req.params.niche] || presets.tatuagem);
});

// ---------- site (produção: serve o client compilado) ----------
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ ok: false, error: 'rota não encontrada' });
  res.sendFile(path.join(clientDist, 'index.html'), err => {
    if (err) res.json({ ok: true, service: 'dk-inteligencia-artificial', note: 'Client ainda não compilado. Rode: npm run build --prefix client' });
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`DK Inteligência Artificial rodando na porta ${PORT}`);
  reminders.start(); // lembrete automático ao dono a cada 15 minutos
});

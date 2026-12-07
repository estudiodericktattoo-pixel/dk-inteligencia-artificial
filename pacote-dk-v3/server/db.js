// Banco de dados — DK (só "DK", não "DK Ink") — pacote v3 (protótipo v33)
// SQLite NATIVO do Node 22+ (node:sqlite) — sem dependência nativa para compilar.
// Em produção na Vercel o disco é efêmero: o SQLite local NÃO sobrevive.
// Para vender de verdade, migrar para Postgres (Vercel Postgres, Neon ou
// Supabase) — ver docs/LIMITES.md.
// As tabelas espelham o modelo do protótipo atual (ações listadas em
// docs/FEATURES.md).
//
// MULTI-LOJISTA (v3): a tabela users tem dois papéis:
//   - 'dono': a conta principal da DK (Derick). Só ela vê a Área do dono.
//   - 'lojista': cada lojista que comprou. O acesso só é criado pelo dono
//     depois da compra/mensalidade confirmada (purchase_confirmed).
// Cada lojista tem perfil próprio (loja, responsável, plano, preço do plano,
// robôs liberados) e vê SÓ os dados com owner_id = o id dele (ou os dados
// de demonstração, com owner_id NULL — ver "Dados de demonstração" abaixo).
// O servidor bloqueia: lojista não recebe dado do dono nem de outro lojista.
// NÃO EXISTEM nesta versão: modo de apresentação para eventos nem o módulo
// o módulo de sugestões automáticas do bot (removido do protótipo v33).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'dados.db'));
db.exec('PRAGMA journal_mode = WAL');

// Remoção definitiva: tabelas que não existem mais no protótipo v33.
db.exec('DROP TABLE IF EXISTS bot_learnings');
db.exec('DROP TABLE IF EXISTS bot_learning_config');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('dono','lojista')),
  name TEXT NOT NULL,              -- responsável (lojista) ou nome do dono
  email TEXT UNIQUE,
  whatsapp TEXT,                   -- contato do lojista
  password_hash TEXT,              -- PBKDF2-SHA256 (login real, ver server/index.js)
  salt TEXT,
  store_name TEXT,                 -- nome da loja (perfil do lojista)
  plan TEXT DEFAULT 'teste',       -- teste | ativo | cancelado (perfil do lojista)
  plan_price REAL DEFAULT 97,      -- mensalidade do lojista (R$ 97 nos 3 primeiros meses, depois R$ 197)
  plan_phase TEXT DEFAULT 'promo', -- promo (3 primeiros meses) | regular
  bots_allowed INTEGER DEFAULT 1,  -- robôs liberados pela DK para este lojista (plano base: 1)
  access_blocked INTEGER DEFAULT 0, -- 1 = acesso bloqueado pelo dono (login recusado)
  purchase_confirmed INTEGER DEFAULT 0, -- 1 = compra/mensalidade confirmada (só assim o acesso é criado)
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL,        -- só o hash do token é guardado, nunca o token
  expires_at TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  code_hash TEXT NOT NULL,         -- só o hash SHA-256 do código de 6 dígitos
  expires_at TEXT NOT NULL,
  attempts INTEGER DEFAULT 0,
  used INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT DEFAULT 'DK',
  promo_price REAL DEFAULT 97,
  regular_price REAL DEFAULT 197,
  promo_months INTEGER DEFAULT 3,
  extra_bot_price REAL DEFAULT 47,
  trial_days INTEGER DEFAULT 7,
  support_text TEXT DEFAULT 'Suporte 100% disponível para qualquer problema.'
);

CREATE TABLE IF NOT EXISTS bots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  name TEXT NOT NULL,              -- nome editável, escolhido pelo lojista (ex.: Bot tatuagem)
  purpose TEXT,
  prompt TEXT,
  niche TEXT,
  modules TEXT,                    -- módulos ligados neste bot (JSON: ["atendimento","agenda","fichas",...])
  whatsapp_number TEXT,            -- número dedicado do bot (um por bot/lojista)
  enabled INTEGER DEFAULT 1,
  status TEXT DEFAULT 'parado',    -- iniciar | pausar | parar (controles do bot)
  followup_hours INTEGER DEFAULT 4,
  followup_message TEXT DEFAULT 'Oi {nome}! Você falou com a gente e não voltou. Ainda quer o orçamento? Posso te ajudar agora.',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tattoo_arts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bot_id INTEGER,
  idea TEXT NOT NULL,              -- ideia do cliente
  style TEXT,
  body_location TEXT,
  image_url TEXT,                  -- imagem gerada (base para o tatuador adaptar depois)
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  name TEXT NOT NULL,
  whatsapp TEXT,
  area TEXT,                       -- área/nicho do cliente (tatuagem, piercing, estética, loja, mecânico, empresa...)
  stage TEXT DEFAULT 'novo',       -- funil: novo | contato | orcamento | fechado | perdido
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  name TEXT NOT NULL,
  whatsapp TEXT,
  source TEXT,                     -- de onde veio (anúncio, WhatsApp, indicação...)
  interest TEXT,
  stage TEXT DEFAULT 'novo',       -- novo | contato | orcamento | fechado | perdido
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  client_id INTEGER,
  client_name TEXT,
  description TEXT NOT NULL,       -- orçamento: o que foi orçado
  value REAL DEFAULT 0,
  status TEXT DEFAULT 'pendente',  -- pendente | aprovado | recusado | convertido
  bot_id INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  client_id INTEGER,
  description TEXT NOT NULL,
  value REAL DEFAULT 0,
  status TEXT DEFAULT 'pendente',
  origin TEXT DEFAULT 'manual',   -- manual | ia (venda fechada pelo bot)
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS professionals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  name TEXT NOT NULL,
  role TEXT,                       -- tatuador, piercer, esteticista...
  whatsapp TEXT,
  active INTEGER DEFAULT 1,        -- inativo não é oferecido em novos agendamentos
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  client_id INTEGER,
  client_name TEXT,
  phone TEXT,
  service TEXT,                    -- serviço desejado
  professional_id INTEGER,         -- profissional responsável
  date TEXT,                       -- AAAA-MM-DD
  time TEXT,                       -- HH:MM
  notes TEXT,
  status TEXT DEFAULT 'agendado',  -- legado: agendado | realizado | cancelado
  confirm_status TEXT DEFAULT 'aguardando', -- aguardando | confirmado | remarcacao | cancelado | realizado | nao_compareceu
  confirm_48h_sent_at TEXT,        -- confirmação de 48h já enviada?
  reminder_2h_sent_at TEXT,        -- lembrete de 2h já enviado?
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appointment_id INTEGER NOT NULL,
  kind TEXT NOT NULL,              -- criado | confirmacao_48h_enviada | lembrete_2h_enviado | resposta_cliente | remarcado | cancelado | status_alterado
  message TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS automation_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  ai_scheduling INTEGER DEFAULT 1,     -- agendamento automático por IA
  confirm_48h INTEGER DEFAULT 1,       -- confirmação 48 horas antes
  reminder_2h INTEGER DEFAULT 1,       -- lembrete 2 horas antes
  custom_messages INTEGER DEFAULT 1,   -- mensagens personalizadas
  confirm_retries INTEGER DEFAULT 1,   -- novas tentativas de confirmação
  admin_notifications INTEGER DEFAULT 1,
  whatsapp_integration INTEGER DEFAULT 1,
  timezone TEXT DEFAULT 'America/Sao_Paulo',
  confirm_template TEXT DEFAULT 'Olá! Tudo bem? 😊 Estamos passando para confirmar seu agendamento na DK. Seu horário está marcado para {data}, às {hora}. Podemos confirmar sua presença? Responda: 1) CONFIRMAR PRESENÇA  2) REMARCAR HORÁRIO  3) CANCELAR AGENDAMENTO',
  reminder_template TEXT DEFAULT 'Oi! Passando para lembrar que seu horário na DK está chegando! 😊 Seu atendimento está marcado para daqui a 2 horas. Estamos esperando por você!'
);

CREATE TABLE IF NOT EXISTS charges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  client_id INTEGER,
  description TEXT,
  value REAL DEFAULT 0,
  due_date TEXT,
  method TEXT,                     -- pix | cartao | boleto | dinheiro
  status TEXT DEFAULT 'pendente',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS catalog_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  bot_id INTEGER,                  -- NULL = catálogo geral; com bot_id = catálogo daquele bot
  name TEXT NOT NULL,
  location TEXT,                   -- local do piercing: tragus, helix, labio, boca... (o bot só manda o local pedido)
  price REAL DEFAULT 0,
  discount_percent REAL DEFAULT 0, -- desconto em % (0-100); o bot sempre cita o preço final
  category TEXT,                   -- categoria do catálogo (o catálogo é separado por categorias)
  stock_qty INTEGER DEFAULT 0,     -- controle de estoque (Gestão)
  photo_url TEXT,
  available INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS portfolio_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  title TEXT,
  photo_url TEXT,
  description TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS financial_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  kind TEXT NOT NULL CHECK (kind IN ('entrada','saida')),
  description TEXT,
  value REAL DEFAULT 0,
  date TEXT DEFAULT (date('now')),
  status TEXT DEFAULT 'confirmado', -- pendente (aguardando Pix) | confirmado
  origin TEXT DEFAULT 'manual',    -- manual | ia
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pending_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  bot_id INTEGER,
  name TEXT NOT NULL,
  whatsapp TEXT,
  message TEXT,
  waited_since TEXT DEFAULT (datetime('now')),
  reminded_at TEXT,
  status TEXT DEFAULT 'pendente',  -- pendente | respondido
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS followups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  bot_id INTEGER,                  -- o follow-up pertence a UM bot e nunca vaza para outro
  client_name TEXT NOT NULL,
  whatsapp TEXT,
  context TEXT,
  hours_waiting REAL DEFAULT 0,
  status TEXT DEFAULT 'aguardando', -- aguardando | enviado | respondido | cancelado
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS anamnesis (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  client_id INTEGER,
  full_name TEXT NOT NULL,         -- nome completo UMA vez (não duplicar na assinatura)
  data_json TEXT NOT NULL,         -- respostas Sim/Não + detalhes, contraindicações, consentimento
  id_photo_url TEXT,
  signature_data TEXT,             -- assinatura desenhada na tela
  biometric_confirmed INTEGER DEFAULT 0, -- Face ID / digital confirmada no celular
  biometric_method TEXT,           -- faceid | digital | manual
  status TEXT DEFAULT 'aguardando_revisao',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS minor_forms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  minor_name TEXT NOT NULL,
  guardian_name TEXT NOT NULL,     -- nome do responsável UMA vez
  data_json TEXT NOT NULL,
  id_photo_url TEXT,
  signature_data TEXT,             -- assinatura do responsável
  biometric_confirmed INTEGER DEFAULT 0,
  biometric_method TEXT,
  authorized INTEGER DEFAULT 0,    -- sem assinatura do responsável: NÃO ATENDER
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  lojista_name TEXT,
  whatsapp TEXT,
  plan_price REAL DEFAULT 97,
  phase TEXT DEFAULT 'promo',      -- promo (3 primeiros meses) | regular
  started_at TEXT DEFAULT (date('now')),
  status TEXT DEFAULT 'teste',     -- teste | ativo | cancelado
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reminders_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  pending_id INTEGER,
  channel TEXT,                    -- whatsapp | email | ambos
  message TEXT,
  sent_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payment_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  provider TEXT DEFAULT 'mercadopago', -- mercadopago | asaas | pagbank | pix_direto | outro
  pix_key TEXT,
  account_holder TEXT
);

CREATE TABLE IF NOT EXISTS reminder_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  owner_whatsapp TEXT,
  owner_email TEXT,
  channel TEXT DEFAULT 'whatsapp',
  after_minutes INTEGER DEFAULT 60
);

-- Meta Ads (API de Conversões da Meta) — área "Conectar Meta Ads".
-- O token da API NUNCA é devolvido pela API (só o indicador token_set).
CREATE TABLE IF NOT EXISTS meta_ads_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  business_account TEXT,
  pixel_id TEXT,                   -- ID do Pixel / conjunto de dados (Gerenciador de Eventos)
  access_token TEXT,               -- token da API de Conversões (guardado aqui; nunca devolvido)
  token_set INTEGER DEFAULT 0,
  connected INTEGER DEFAULT 0,     -- 1 = conectado (simulação no pacote; de verdade só com token real)
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meta_ads_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,                -- lojista dono do evento (NULL = demonstração)
  client_name TEXT NOT NULL,
  whatsapp_hash TEXT,              -- SHA-256 do WhatsApp (nunca o número aberto)
  event_name TEXT NOT NULL,        -- conversa_iniciada | orcamento_pedido | venda_fechada
  event_label TEXT,
  value REAL DEFAULT 0,
  currency TEXT DEFAULT 'BRL',
  ad_name TEXT,
  source TEXT DEFAULT 'anuncio',
  status TEXT DEFAULT 'simulado',  -- simulado | enviado (a Meta recebeu de verdade)
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS broadcast_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,                -- lojista dono da campanha (NULL = demonstração)
  name TEXT NOT NULL,
  template_type TEXT DEFAULT 'promocao', -- promocao | lembrete | novidade | personalizada
  message_text TEXT NOT NULL,
  status TEXT DEFAULT 'rascunho',  -- rascunho | agendada | enviada
  scheduled_at TEXT,
  total_recipients INTEGER DEFAULT 0,
  delivered INTEGER DEFAULT 0,
  read_count INTEGER DEFAULT 0,
  replied INTEGER DEFAULT 0,
  simulated INTEGER DEFAULT 1,
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  client_id INTEGER,
  client_name TEXT NOT NULL,
  whatsapp TEXT,
  status TEXT DEFAULT 'pendente',
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

// Migração leve para bancos antigos do pacote v2 (colunas novas).
function ensureColumn(table, column, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
}
ensureColumn('catalog_products', 'discount_percent', 'REAL DEFAULT 0');
ensureColumn('catalog_products', 'category', 'TEXT');
ensureColumn('catalog_products', 'stock_qty', 'INTEGER DEFAULT 0');
ensureColumn('bots', 'status', "TEXT DEFAULT 'parado'");
ensureColumn('bots', 'modules', 'TEXT');
ensureColumn('users', 'store_name', 'TEXT');
ensureColumn('users', 'plan', "TEXT DEFAULT 'teste'");
ensureColumn('users', 'plan_price', 'REAL DEFAULT 97');
ensureColumn('users', 'plan_phase', "TEXT DEFAULT 'promo'");
ensureColumn('users', 'bots_allowed', 'INTEGER DEFAULT 1');
ensureColumn('users', 'access_blocked', 'INTEGER DEFAULT 0');
ensureColumn('users', 'purchase_confirmed', 'INTEGER DEFAULT 0');
ensureColumn('appointments', 'phone', 'TEXT');
ensureColumn('appointments', 'service', 'TEXT');
ensureColumn('appointments', 'professional_id', 'INTEGER');
ensureColumn('appointments', 'confirm_status', "TEXT DEFAULT 'aguardando'");
ensureColumn('appointments', 'confirm_48h_sent_at', 'TEXT');
ensureColumn('appointments', 'reminder_2h_sent_at', 'TEXT');
ensureColumn('broadcast_campaigns', 'owner_id', 'INTEGER');
ensureColumn('meta_ads_events', 'owner_id', 'INTEGER');

db.prepare(`INSERT OR IGNORE INTO settings (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO payment_config (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO reminder_config (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO meta_ads_config (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO automation_config (id) VALUES (1)`).run();

// Dados de demonstração (mesmos exemplos do protótipo; apagar antes de vender).
// owner_id NULL = demonstração: aparece para qualquer lojista logado, como no
// protótipo. Dados criados pelo lojista (ou ativados pelo dono para ele) têm
// owner_id = o id do lojista e SÓ ele vê. Antes de vender, apague as linhas
// de demonstração (ou suba um banco limpo) para não misturar com dados reais.
const count = db.prepare('SELECT COUNT(*) c FROM bots').get().c;
if (count === 0) {
  const ins = db.prepare(`INSERT INTO bots (name, purpose, niche, followup_hours, followup_message, status)
    VALUES (?, ?, ?, ?, ?, 'parado')`);
  ins.run('Bot tatuagem', 'Orçamento e fechamento de tatuagem', 'tatuagem', 6,
    'Oi {nome}! Você pediu orçamento de tatuagem e não voltou. Ainda quer fechar? Posso te ajudar agora.');
  ins.run('Bot venda de material', 'Venda de material para tatuagem', 'loja', 4,
    'Oi {nome}! Você perguntou o preço do kit de material e não voltou. Quer que eu reserve o seu?');
  ins.run('Bot piercing', 'Atendimento e venda de joias de piercing', 'piercing', 5,
    'Oi {nome}! Você perguntou sobre piercing e não voltou. Ainda quer ver as joias?');
}

const evCount = db.prepare('SELECT COUNT(*) c FROM meta_ads_events').get().c;
if (evCount === 0) {
  const ev = db.prepare(`INSERT INTO meta_ads_events
    (client_name, whatsapp_hash, event_name, event_label, value, ad_name, source, status, sent_at)
    VALUES (?, ?, ?, ?, ?, ?, 'anuncio', 'simulado', datetime('now'))`);
  ev.run('Mariana', 'demo-hash-mariana', 'conversa_iniciada', 'Conversa iniciada', 0, 'Anúncio tatuagem — Instagram');
  ev.run('Mariana', 'demo-hash-mariana', 'orcamento_pedido', 'Orçamento pedido', 0, 'Anúncio tatuagem — Instagram');
  ev.run('Mariana', 'demo-hash-mariana', 'venda_fechada', 'Venda fechada (Purchase)', 150, 'Anúncio tatuagem — Instagram');
  ev.run('Paulo', 'demo-hash-paulo', 'conversa_iniciada', 'Conversa iniciada', 0, 'Anúncio material — Instagram');
  ev.run('Paulo', 'demo-hash-paulo', 'orcamento_pedido', 'Orçamento pedido', 0, 'Anúncio material — Instagram');
}

const bcCount = db.prepare('SELECT COUNT(*) c FROM broadcast_campaigns').get().c;
if (bcCount === 0) {
  const bc = db.prepare(`INSERT INTO broadcast_campaigns
    (name, template_type, message_text, status, total_recipients, delivered, read_count, replied, simulated, sent_at)
    VALUES (?, 'promocao', ?, 'enviada', 4, 4, 3, 2, 1, datetime('now'))`);
  const info = bc.run('Promoção de fim de mês (exemplo)',
    'Oi {nome}! Promoção de fim de mês aqui na loja: desconto especial só essa semana. Quer ver? Responde aqui que eu te mando os detalhes!');
  const rc = db.prepare(`INSERT INTO broadcast_recipients
    (campaign_id, client_name, whatsapp, status, sent_at) VALUES (?, ?, ?, ?, datetime('now'))`);
  rc.run(info.lastInsertRowid, 'Ana', '', 'respondido');
  rc.run(info.lastInsertRowid, 'Carlos', '', 'respondido');
  rc.run(info.lastInsertRowid, 'Beatriz', '', 'lido');
  rc.run(info.lastInsertRowid, 'Fernanda', '', 'entregue');
}

// Clientes/pedidos/pendentes de demonstração (mesmos do protótipo).
if (db.prepare('SELECT COUNT(*) c FROM clients').get().c === 0) {
  const c = db.prepare(`INSERT INTO clients (name, whatsapp, area, stage) VALUES (?, ?, ?, ?)`);
  c.run('Rafael (demo)', '', 'tatuagem', 'orcamento');
  c.run('Juliana (demo)', '', 'piercing', 'contato');
  c.run('Mariana (demo)', '', 'tatuagem', 'fechado');
  c.run('Paulo (demo)', '', 'loja', 'novo');
}
if (db.prepare('SELECT COUNT(*) c FROM pending_replies').get().c === 0) {
  const p = db.prepare(`INSERT INTO pending_replies (name, whatsapp, message, waited_since) VALUES (?, ?, ?, datetime('now', '-2 hours'))`);
  p.run('Rafael', '', 'Quero fazer uma tatuagem no braço, quanto fica?');
  p.run('Juliana', '', 'Tem joia de trágus em ouro?');
}
if (db.prepare('SELECT COUNT(*) c FROM followups').get().c === 0) {
  const f = db.prepare(`INSERT INTO followups (bot_id, client_name, whatsapp, context, hours_waiting, status) VALUES (?, ?, ?, ?, ?, 'aguardando')`);
  f.run(1, 'Rafael', '', 'Pediu orçamento de tatuagem', 6);
  f.run(2, 'Paulo', '', 'Perguntou preço do kit', 4);
  f.run(3, 'Juliana', '', 'Perguntou joia de trágus', 5);
}
if (db.prepare('SELECT COUNT(*) c FROM financial_entries').get().c === 0) {
  const fe = db.prepare(`INSERT INTO financial_entries (kind, description, value, date, status, origin) VALUES (?, ?, ?, date('now'), 'confirmado', ?)`);
  fe.run('entrada', 'Tatuagem — Mariana (demo)', 150, 'ia');
  fe.run('entrada', 'Venda de material (demo)', 80, 'manual');
  fe.run('saida', 'Tinta e agulhas (demo)', 60, 'manual');
  fe.run('entrada', 'Piercing — Juliana (demo)', 90, 'ia');
}

module.exports = db;

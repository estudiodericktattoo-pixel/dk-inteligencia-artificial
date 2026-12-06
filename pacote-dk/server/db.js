// Banco de dados — DK Inteligência Artificial
// SQLite NATIVO do Node 22+ (node:sqlite) — sem dependência nativa para compilar,
// então instala e roda em qualquer lugar com Node 22 ou mais novo.
// Em produção na Vercel, migrar para Postgres (Vercel Postgres, Neon ou
// Supabase) — ver docs/LIMITES.md.
// As tabelas espelham o modelo do protótipo v17 (ações listadas em docs/FEATURES.md).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'dados.db'));
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('dono','lojista')),
  name TEXT NOT NULL,
  email TEXT,
  whatsapp TEXT,
  password_hash TEXT,              -- login real: preencher com hash (bcrypt) antes de entregar a lojistas
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT DEFAULT 'DK Inteligência Artificial',
  promo_price REAL DEFAULT 97,
  regular_price REAL DEFAULT 197,
  promo_months INTEGER DEFAULT 3,
  extra_bot_price REAL DEFAULT 29,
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
  whatsapp_number TEXT,            -- número dedicado do bot (um por bot/lojista)
  enabled INTEGER DEFAULT 1,
  followup_hours INTEGER DEFAULT 4,
  followup_message TEXT DEFAULT 'Oi {nome}! Você falou com a gente e não voltou. Ainda quer o orçamento? Posso te ajudar agora.',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS niche_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  niche TEXT DEFAULT 'tatuagem',
  modules_json TEXT DEFAULT '{}',  -- quais módulos do CRM estão ligados p/ esse nicho
  prompt_template TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  name TEXT NOT NULL,
  whatsapp TEXT,
  area TEXT,                       -- área/nicho do cliente (tatuagem, piercing, estética, loja, mecânico, empresa...)
  stage TEXT DEFAULT 'novo',
  notes TEXT,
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

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  client_id INTEGER,
  client_name TEXT,
  date TEXT,
  time TEXT,
  notes TEXT,
  status TEXT DEFAULT 'agendado',
  created_at TEXT DEFAULT (datetime('now'))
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
  full_name TEXT NOT NULL,         -- nome completo UMA vez (v17: não duplicar na assinatura)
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
  guardian_name TEXT NOT NULL,     -- nome do responsável UMA vez (v17)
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

CREATE TABLE IF NOT EXISTS workshop_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  studio TEXT,
  city TEXT,
  interest TEXT,
  notes TEXT,
  status TEXT DEFAULT 'novo',     -- novo | contatado | fechou | sem_interesse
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

-- Meta Ads (API de Conversões da Meta) — área "Conectar Meta Ads" do CRM.
-- O token da API NUNCA é devolvido pela API (só o indicador token_set);
-- o token de verdade vem do ambiente (META_CAPI_ACCESS_TOKEN).
CREATE TABLE IF NOT EXISTS meta_ads_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  business_account TEXT,           -- conta do Meta Business (ex.: nome da conta de anúncios)
  pixel_id TEXT,                   -- ID do Pixel / conjunto de dados (Gerenciador de Eventos)
  access_token TEXT,               -- token da API de Conversões (guardado aqui; nunca devolvido)
  token_set INTEGER DEFAULT 0,     -- 1 = há um token salvo (sem mostrar o valor)
  connected INTEGER DEFAULT 0,     -- 1 = conectado (simulação no pacote; de verdade só com token real)
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meta_ads_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_name TEXT NOT NULL,
  whatsapp_hash TEXT,              -- SHA-256 do WhatsApp (nunca o número aberto)
  event_name TEXT NOT NULL,        -- conversa_iniciada | orcamento_pedido | venda_fechada
  event_label TEXT,                -- rótulo em português (Conversa iniciada, Orçamento pedido, Venda fechada)
  value REAL DEFAULT 0,            -- valor da venda (só a venda fechada tem valor)
  currency TEXT DEFAULT 'BRL',
  ad_name TEXT,                    -- nome do anúncio de onde a pessoa veio (quando houver)
  source TEXT DEFAULT 'anuncio',   -- anuncio | organico
  status TEXT DEFAULT 'simulado',  -- simulado | enviado (a Meta recebeu de verdade)
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Disparo em massa / Campanhas (API oficial do WhatsApp Business — Meta).
-- Regras da Meta: só para quem já falou com a loja e autorizou, só
-- mensagem modelo aprovada, limite de conversas por dia, spam bloqueia
-- o número. Sem WhatsApp oficial configurado, o envio é simulado.
CREATE TABLE IF NOT EXISTS broadcast_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  template_type TEXT DEFAULT 'promocao', -- promocao | lembrete | novidade | personalizada
  message_text TEXT NOT NULL,      -- texto da mensagem modelo (com {nome})
  status TEXT DEFAULT 'rascunho',  -- rascunho | agendada | enviada
  scheduled_at TEXT,               -- data/hora do agendamento (quando agendada)
  total_recipients INTEGER DEFAULT 0,
  delivered INTEGER DEFAULT 0,     -- quantos receberam
  read_count INTEGER DEFAULT 0,    -- quantos leram
  replied INTEGER DEFAULT 0,       -- quantos responderam
  simulated INTEGER DEFAULT 1,     -- 1 = disparo simulado (Meta não enviou de verdade)
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  client_id INTEGER,               -- quando o destinatário é um cliente da base
  client_name TEXT NOT NULL,
  whatsapp TEXT,
  status TEXT DEFAULT 'pendente',  -- pendente | enviado | entregue | lido | respondido | falhou
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

db.prepare(`INSERT OR IGNORE INTO settings (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO payment_config (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO reminder_config (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO niche_config (id) VALUES (1)`).run();
db.prepare(`INSERT OR IGNORE INTO meta_ads_config (id) VALUES (1)`).run();

// Dados de demonstração (mesmos exemplos do protótipo; apagar antes de vender)
const count = db.prepare('SELECT COUNT(*) c FROM bots').get().c;
if (count === 0) {
  const ins = db.prepare(`INSERT INTO bots (name, purpose, niche, followup_hours, followup_message)
    VALUES (?, ?, ?, ?, ?)`);
  ins.run('Bot tatuagem', 'Orçamento e fechamento de tatuagem', 'tatuagem', 6,
    'Oi {nome}! Você pediu orçamento de tatuagem e não voltou. Ainda quer fechar? Posso te ajudar agora.');
  ins.run('Bot venda de material', 'Venda de material para tatuagem', 'loja', 4,
    'Oi {nome}! Você perguntou o preço do kit de material e não voltou. Quer que eu reserve o seu?');
  ins.run('Bot piercing', 'Atendimento e venda de joias de piercing', 'piercing', 5,
    'Oi {nome}! Você perguntou sobre piercing e não voltou. Ainda quer ver as joias?');
}

// Eventos de demonstração do Meta Ads (mesmos exemplos do protótipo;
// apagar antes de vender). Mariana veio de anúncio e fechou R$ 150;
// Paulo veio de anúncio e só pediu orçamento.
const evCount = db.prepare('SELECT COUNT(*) c FROM meta_ads_events').get().c;
if (evCount === 0) {
  const ev = db.prepare(`INSERT INTO meta_ads_events
    (client_name, whatsapp_hash, event_name, event_label, value, ad_name, source, status, sent_at)
    VALUES (?, ?, ?, ?, ?, ?, 'anuncio', 'simulado', datetime('now'))`);
  // Hash de demonstração (não é um número real): só para mostrar o formato.
  const demoHash = 'demo-hash-mariana';
  ev.run('Mariana', demoHash, 'conversa_iniciada', 'Conversa iniciada', 0, 'Anúncio tatuagem — Instagram');
  ev.run('Mariana', demoHash, 'orcamento_pedido', 'Orçamento pedido', 0, 'Anúncio tatuagem — Instagram');
  ev.run('Mariana', demoHash, 'venda_fechada', 'Venda fechada (Purchase)', 150, 'Anúncio tatuagem — Instagram');
  ev.run('Paulo', 'demo-hash-paulo', 'conversa_iniciada', 'Conversa iniciada', 0, 'Anúncio material — Instagram');
  ev.run('Paulo', 'demo-hash-paulo', 'orcamento_pedido', 'Orçamento pedido', 0, 'Anúncio material — Instagram');
}

// Campanha de demonstração do Disparo em massa (mesmo exemplo do protótipo:
// 4 receberam, 3 leram, 2 responderam). Apagar antes de vender.
const bcCount = db.prepare('SELECT COUNT(*) c FROM broadcast_campaigns').get().c;
if (bcCount === 0) {
  const bc = db.prepare(`INSERT INTO broadcast_campaigns
    (name, template_type, message_text, status, total_recipients, delivered, read_count, replied, simulated, sent_at)
    VALUES (?, 'promocao', ?, 'enviada', 4, 4, 3, 2, 1, datetime('now'))`);
  const info = bc.run('Promoção de fim de mês (exemplo)',
    'Oi {nome}! Promoção de fim de mês aqui na loja: desconto especial só essa semana. Quer ver? Responde aqui que eu te mando os detalhes!');
  const rc = db.prepare(`INSERT INTO broadcast_recipients
    (campaign_id, client_name, whatsapp, status, sent_at) VALUES (?, ?, ?, ?, datetime('now'))`);
  // Leitura/resposta ilustrativas da simulação: 4 entregues, 3 lidos, 2 responderam.
  rc.run(info.lastInsertRowid, 'Ana', '', 'respondido');
  rc.run(info.lastInsertRowid, 'Carlos', '', 'respondido');
  rc.run(info.lastInsertRowid, 'Beatriz', '', 'lido');
  rc.run(info.lastInsertRowid, 'Fernanda', '', 'entregue');
}

module.exports = db;

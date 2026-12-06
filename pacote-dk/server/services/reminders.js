// Lembrete automático ao dono — "você não respondeu tal pessoa"
// Roda sozinho a cada 15 minutos, mesmo com o CRM fechado (node-cron no servidor).
// Regra: quem está em Pendentes / Sem resposta há mais tempo que o configurado
// (padrão 60 min) e ainda não foi lembrado, gera o aviso para o dono.
// O envio de verdade só acontece quando o WhatsApp oficial está configurado;
// sem ele, o aviso fica registrado no log e o dono recebe o link wa.me.
const cron = require('node-cron');
const db = require('../db');
const whatsapp = require('./whatsapp');

async function runOnce() {
  const cfg = db.prepare('SELECT * FROM reminder_config WHERE id = 1').get() || {};
  const after = cfg.after_minutes || 60;
  const pendentes = db.prepare(`
    SELECT * FROM pending_replies
    WHERE status = 'pendente' AND reminded_at IS NULL
      AND (julianday('now') - julianday(waited_since)) * 24 * 60 >= ?
  `).all(after);
  const results = [];
  for (const p of pendentes) {
    const message = `Você não respondeu ${p.name}. Ele(a) mandou: "${p.message || ''}". Já faz um tempo — responde antes que ele feche com outro.`;
    let sent = { ok: false, simulated: true };
    if (cfg.owner_whatsapp) {
      sent = await whatsapp.sendText(cfg.owner_whatsapp, message);
    }
    db.prepare(`UPDATE pending_replies SET reminded_at = datetime('now') WHERE id = ?`).run(p.id);
    db.prepare(`INSERT INTO reminders_log (owner_id, pending_id, channel, message) VALUES (NULL, ?, ?, ?)`)
      .run(p.id, cfg.channel || 'whatsapp', message);
    results.push({ pending: p.name, sent, whatsappLink: cfg.owner_whatsapp ? whatsapp.waLink(cfg.owner_whatsapp, message) : null });
  }
  return { checked: pendentes.length, sent: results };
}

function start() {
  // A cada 15 minutos
  cron.schedule('*/15 * * * *', async () => {
    try { await runOnce(); } catch (e) { console.error('lembrete automático falhou:', e.message); }
  });
}

module.exports = { runOnce, start };

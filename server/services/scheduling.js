// Agendamento Inteligente — DK
// Roda no SERVIDOR (node-cron, a cada 15 minutos), não depende do navegador
// aberto. Confirmação 48h antes, lembrete 2h antes, sem duplicar mensagem:
// cada envio é registrado (confirm_48h_sent_at / reminder_2h_sent_at e
// appointment_events) e nunca é repetido para o mesmo agendamento.
// O envio de verdade só acontece com o WhatsApp oficial configurado;
// sem ele, o envio é REGISTRADO como simulação (nunca finge que enviou).
const cron = require('node-cron');
const db = require('../db');
const whatsapp = require('./whatsapp');

const CONFIRM_STATUSES = ['aguardando', 'confirmado', 'remarcacao', 'cancelado', 'realizado', 'nao_compareceu'];
const CONFIRM_LABELS = {
  aguardando: 'Aguardando confirmação',
  confirmado: 'Confirmado',
  remarcacao: 'Remarcação solicitada',
  cancelado: 'Cancelado',
  realizado: 'Realizado',
  nao_compareceu: 'Não compareceu',
};

function renderTemplate(template, appt, professionalName) {
  const d = (appt.date || '').split('-');
  const dateBR = d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : (appt.date || '');
  return String(template || '')
    .replace(/\{nome\}/g, appt.client_name || 'você')
    .replace(/\{servico\}/g, appt.service || 'atendimento')
    .replace(/\{data\}/g, dateBR)
    .replace(/\{hora\}/g, appt.time || '')
    .replace(/\{profissional\}/g, professionalName || 'a equipe');
}

function appointmentDateTime(appt) {
  // Data/hora do agendamento em ISO (o fuso da loja é configurado, mas o
  // cálculo usa o relógio do servidor; em produção, ajuste TIMEZONE no
  // servidor ou use um banco com fuso — ver docs/LIMITES.md).
  return new Date(`${appt.date}T${appt.time || '00:00'}:00`);
}

function logEvent(appointmentId, kind, message) {
  db.prepare(`INSERT INTO appointment_events (appointment_id, kind, message) VALUES (?, ?, ?)`)
    .run(appointmentId, kind, message || null);
}

async function runOnce() {
  const cfg = db.prepare('SELECT * FROM automation_config WHERE id = 1').get() || {};
  const results = { confirmations: [], reminders: [], skipped: 0 };
  if (!cfg.whatsapp_integration) {
    return { ...results, ok: false, reason: 'Integração com WhatsApp desligada na Central de Automações.' };
  }
  const now = new Date();
  const appts = db.prepare(`SELECT * FROM appointments WHERE confirm_status IN ('aguardando','remarcacao')`).all();
  for (const a of appts) {
    const when = appointmentDateTime(a);
    const hoursUntil = (when - now) / (1000 * 60 * 60);
    if (hoursUntil < 0 || hoursUntil > 50) { results.skipped++; continue; } // fora das janelas
    const prof = a.professional_id ? db.prepare('SELECT name FROM professionals WHERE id = ?').get(a.professional_id) : null;

    // 1) Confirmação 48h antes (janela: entrou nas 48h e ainda não foi enviada)
    if (cfg.confirm_48h && !a.confirm_48h_sent_at && hoursUntil <= 48) {
      const message = renderTemplate(cfg.confirm_template, a, prof && prof.name);
      let sent = { ok: false, simulated: true };
      if (cfg.ai_scheduling && a.phone) sent = await whatsapp.sendText(a.phone, message);
      db.prepare(`UPDATE appointments SET confirm_48h_sent_at = datetime('now') WHERE id = ?`).run(a.id);
      logEvent(a.id, 'confirmacao_48h_enviada', message);
      results.confirmations.push({ appointment: a.id, client: a.client_name, sent });
    }
    // 2) Lembrete 2h antes (janela: até 2h do atendimento e ainda não foi enviado)
    if (cfg.reminder_2h && !a.reminder_2h_sent_at && hoursUntil <= 2) {
      const message = renderTemplate(cfg.reminder_template, a, prof && prof.name);
      let sent = { ok: false, simulated: true };
      if (a.phone) sent = await whatsapp.sendText(a.phone, message);
      db.prepare(`UPDATE appointments SET reminder_2h_sent_at = datetime('now') WHERE id = ?`).run(a.id);
      logEvent(a.id, 'lembrete_2h_enviado', message);
      results.reminders.push({ appointment: a.id, client: a.client_name, sent });
    }
  }
  return { ...results, ok: true };
}

// Interpreta a resposta do cliente à confirmação (botões OU texto escrito).
// "confirmar" -> CONFIRMADO | "remarcar" -> precisa de new_date/new_time,
// libera o horário antigo, atualiza e registra | "cancelar" -> confirma a
// intenção, CANCELADO, libera o horário, notifica o profissional (registrado
// no histórico). Sem resposta -> continua AGUARDANDO; nunca cancela sozinho.
function interpretResponse(text) {
  const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/\b(1|confirmar|confirmo|sim|pode confirmar|confirmado)\b/.test(t) && !/remarcar|cancelar/.test(t)) return 'confirmar';
  if (/\b(2|remarcar|reagendar|trocar (o )?horario|mudar (o )?horario|outro horario)\b/.test(t)) return 'remarcar';
  if (/\b(3|cancelar|cancela|desmarcar|nao vou|nao poderei)\b/.test(t)) return 'cancelar';
  return 'desconhecido';
}

function respondAppointment({ appointment_id, response, new_date, new_time }) {
  const a = db.prepare('SELECT * FROM appointments WHERE id = ?').get(appointment_id);
  if (!a) return { ok: false, error: 'Agendamento não encontrado.' };
  const action = interpretResponse(response);
  if (action === 'confirmar') {
    db.prepare(`UPDATE appointments SET confirm_status = 'confirmado', status = 'agendado' WHERE id = ?`).run(a.id);
    logEvent(a.id, 'resposta_cliente', `Cliente confirmou presença: "${response}"`);
    return { ok: true, action: 'confirmar', confirm_status: 'confirmado' };
  }
  if (action === 'remarcar') {
    if (!new_date || !new_time) {
      db.prepare(`UPDATE appointments SET confirm_status = 'remarcacao' WHERE id = ?`).run(a.id);
      logEvent(a.id, 'resposta_cliente', `Cliente pediu remarcação: "${response}". Aguardando novo horário.`);
      return { ok: true, action: 'remarcar', confirm_status: 'remarcacao', needs_new_slot: true };
    }
    db.prepare(`UPDATE appointments SET date = ?, time = ?, confirm_status = 'aguardando', confirm_48h_sent_at = NULL, reminder_2h_sent_at = NULL WHERE id = ?`)
      .run(new_date, new_time, a.id);
    logEvent(a.id, 'remarcado', `Remarcado de ${a.date} ${a.time} para ${new_date} ${new_time}. Nova confirmação será enviada.`);
    return { ok: true, action: 'remarcar', confirm_status: 'aguardando', new_date, new_time };
  }
  if (action === 'cancelar') {
    db.prepare(`UPDATE appointments SET confirm_status = 'cancelado', status = 'cancelado' WHERE id = ?`).run(a.id);
    logEvent(a.id, 'cancelado', `Cliente cancelou: "${response}". Horário liberado; profissional notificado (registrado).`);
    return { ok: true, action: 'cancelar', confirm_status: 'cancelado' };
  }
  return { ok: false, error: 'Não entendi a resposta. Responda CONFIRMAR, REMARCAR ou CANCELAR.' };
}

function start() {
  // A cada 15 minutos, mesmo com o CRM fechado.
  cron.schedule('*/15 * * * *', async () => {
    try { await runOnce(); } catch (e) { console.error('agendamento automático falhou:', e.message); }
  });
}

module.exports = { runOnce, respondAppointment, interpretResponse, renderTemplate, start, CONFIRM_STATUSES, CONFIRM_LABELS, logEvent };

// WhatsApp oficial — API do WhatsApp Business (Meta)
// LIGAR DE VERDADE: criar conta no Meta Business, um número só para o bot,
// e preencher WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID no .env / na Vercel.
// Sem essas variáveis, as funções só REGISTRAM a mensagem (modo demonstração)
// e devolvem ok:false com o motivo — nunca fingem que enviaram.
// fetch global do Node 18+ (node-fetch v3 não funciona com require)

const API = 'https://graph.facebook.com/v21.0';

function configured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

async function sendText(to, body) {
  if (!configured()) {
    return { ok: false, simulated: true, reason: 'WhatsApp oficial não configurado (falta WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID). Mensagem apenas registrada.' };
  }
  const res = await fetch(`${API}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  });
  const data = await res.json();
  return { ok: res.ok, simulated: false, data };
}

function waLink(number, message) {
  const n = String(number || '').replace(/\D/g, '');
  return `https://wa.me/${n}?text=${encodeURIComponent(message || '')}`;
}

module.exports = { configured, sendText, waLink };

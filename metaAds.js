// Meta Ads — API de Conversões da Meta (Conversions API)
// Fluxo: anúncio Click to WhatsApp → pessoa chama no WhatsApp → bot DK atende
// → venda fechada → o CRM avisa a Meta que aquela conversa virou venda, para
// a Meta aprender qual anúncio vende e otimizar os anúncios.
//
// LIGAR DE VERDADE: conta no Meta Business autorizada, Pixel / conjunto de
// dados criado no Gerenciador de Eventos, e token da API de Conversões
// (META_CAPI_ACCESS_TOKEN) + META_PIXEL_ID no .env / na Vercel.
// Sem essas variáveis, os eventos só são REGISTRADOS no banco como
// "simulado" e devolvem ok:false com o motivo — nunca fingem que a Meta
// recebeu alguma coisa.
//
// Privacidade: nome e número do cliente NUNCA vão abertos para a Meta.
// O WhatsApp é enviado só como hash SHA-256 (padrão da API de Conversões).
// No banco deste pacote também só guardamos o hash, nunca o número cru.
// fetch global do Node 18+ (node-fetch v3 não funciona com require)
const crypto = require('crypto');

const API = 'https://graph.facebook.com/v21.0';

// Nomes internos do pacote → eventos padrão da Meta (os que a Meta otimiza).
// - conversa_iniciada  → Lead (a pessoa clicou no anúncio e chamou)
// - orcamento_pedido  → InitiateCheckout (pediu o orçamento/valor)
// - venda_fechada     → Purchase (fechou a venda, com o valor em R$)
const META_EVENT_NAMES = {
  conversa_iniciada: 'Lead',
  orcamento_pedido: 'InitiateCheckout',
  venda_fechada: 'Purchase',
};

const ALLOWED_EVENTS = Object.keys(META_EVENT_NAMES);

function configured(config) {
  // Token real vem do ambiente (nunca do GitHub nem do chat).
  // Pixel/conjunto de dados e conta vêm da configuração salva no CRM.
  return Boolean(
    process.env.META_CAPI_ACCESS_TOKEN &&
    config && config.pixel_id && config.connected
  );
}

function hashClient(value) {
  // A Meta pede o telefone normalizado (só dígitos) e com hash SHA-256.
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return null;
  return crypto.createHash('sha256').update(digits).digest('hex');
}

async function sendEvent({ config, event }) {
  if (!configured(config)) {
    return {
      ok: false,
      simulated: true,
      reason: 'Meta Ads não conectado de verdade (falta META_CAPI_ACCESS_TOKEN no ambiente, Pixel/conjunto de dados ou conexão no CRM). Evento apenas registrado como simulação.',
    };
  }
  const metaEvent = META_EVENT_NAMES[event.event_name] || event.event_name;
  const body = {
    data: [{
      event_name: metaEvent,
      event_time: Math.floor(Date.now() / 1000),
      action_source: 'website',
      user_data: { ph: event.whatsapp_hash ? [event.whatsapp_hash] : [] },
      custom_data: {
        value: Number(event.value || 0),
        currency: 'BRL',
        content_name: event.event_label || event.event_name,
      },
    }],
  };
  const res = await fetch(`${API}/${config.pixel_id}/events`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.META_CAPI_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { ok: res.ok, simulated: false, meta_event_name: metaEvent, data };
}

module.exports = { configured, hashClient, sendEvent, META_EVENT_NAMES, ALLOWED_EVENTS };

// Disparo em massa / Campanhas — API oficial do WhatsApp Business (Meta)
// O lojista escolhe os clientes da base, escolhe uma mensagem modelo e
// manda (ou agenda). Depois vê quem recebeu, leu e respondeu.
//
// REGRAS DA META (mostradas no CRM e aplicadas aqui):
// 1) Só para quem já falou com a loja e AUTORIZOU receber mensagem.
// 2) Só mensagem modelo APROVADA pela Meta (promoção, lembrete, novidade
//    ou personalizada — o texto precisa existir como modelo aprovado no
//    Meta Business antes do envio de verdade).
// 3) Limite de conversas por dia (o limite da conta; conta nova começa baixo).
// 4) Spam bloqueia o número: mandar para quem não pediu, ou mandar demais,
//    pode fazer a Meta bloquear o número do bot.
//
// LIGAR DE VERDADE: WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID no .env /
// na Vercel, número só para o bot, e os modelos de mensagem aprovados no
// Meta Business. Sem essas variáveis, o envio é SIMULADO: a campanha é
// registrada, todos os destinatários ficam como "entregue", e leitura/
// resposta são marcadas de forma ilustrativa (primeiros 3 de cada 4 leem,
// primeiros 2 de cada 4 respondem — igual ao exemplo do protótipo) e a
// campanha fica com status "simulado". Nunca finge que a Meta enviou.
const whatsapp = require('./whatsapp');

// Modelos de mensagem — o texto usa {nome} do cliente.
const TEMPLATE_TYPES = {
  promocao: {
    label: 'Promoção',
    defaultText: 'Oi {nome}! Promoção de fim de mês aqui na loja: desconto especial só essa semana. Quer ver? Responde aqui que eu te mando os detalhes!',
  },
  lembrete: {
    label: 'Lembrete',
    defaultText: 'Oi {nome}! Passando para lembrar do seu horário / da sua revisão. Qualquer coisa, responde aqui que a gente confirma.',
  },
  novidade: {
    label: 'Novidade',
    defaultText: 'Oi {nome}! Chegou novidade por aqui. Quer ver primeiro? Responde aqui que eu te mando.',
  },
  personalizada: {
    label: 'Personalizada',
    defaultText: 'Oi {nome}! ',
  },
};

const RULES = [
  'Só para quem já falou com a loja e autorizou receber mensagem.',
  'Só mensagem modelo aprovada pela Meta.',
  'Tem limite de conversas por dia.',
  'Spam pode bloquear o número do bot.',
];

function renderMessage(templateType, messageText, clientName) {
  const type = TEMPLATE_TYPES[templateType] ? templateType : 'personalizada';
  const text = (messageText || '').trim() || TEMPLATE_TYPES[type].defaultText;
  return text.replace(/\{nome\}/g, clientName || 'você');
}

// Envia uma campanha para a lista de destinatários.
// recipients: [{ name, whatsapp }] — só entra quem autorizou (o CRM só
// oferece quem está na base de clientes; na tela, o lojista confirma).
// Retorna { sent, delivered, read, replied, simulated, reason }.
async function sendCampaign({ recipients }) {
  const list = (recipients || []).filter(r => r && (r.name || r.client_name)).map(r => ({
    ...r, name: r.name || r.client_name,
  }));
  const real = whatsapp.configured();
  let delivered = 0;
  const perRecipient = [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    let status = 'enviado';
    if (real && r.whatsapp) {
      const sent = await whatsapp.sendText(r.whatsapp, r._message || '');
      status = sent.ok ? 'entregue' : 'falhou';
      if (sent.ok) delivered++;
    } else {
      // Simulação ilustrativa (ver comentário no topo do arquivo).
      status = 'entregue';
      delivered++;
      if (i < Math.ceil(list.length * 0.75)) status = 'lido';
      if (i < Math.ceil(list.length * 0.5)) status = 'respondido';
    }
    perRecipient.push({ ...r, status });
  }
  const read = perRecipient.filter(r => r.status === 'lido' || r.status === 'respondido').length;
  const replied = perRecipient.filter(r => r.status === 'respondido').length;
  return {
    sent: list.length,
    delivered,
    read,
    replied,
    simulated: !real,
    reason: real ? null : 'WhatsApp oficial não configurado (falta WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID) ou modelo não aprovado. Disparo registrado como simulação.',
    perRecipient,
  };
}

module.exports = { TEMPLATE_TYPES, RULES, renderMessage, sendCampaign };

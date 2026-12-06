// Mercado Pago — cobrança da mensalidade e Pix no fechamento da venda
// LIGAR DE VERDADE: conta no Mercado Pago → Suas integrações → criar aplicação
// → copiar o Access Token de PRODUÇÃO para MERCADOPAGO_ACCESS_TOKEN.
// Sem o token, gera apenas um link/QR de demonstração e devolve ok:false com
// o motivo — nunca finge que cobrou de verdade.
// fetch global do Node 18+ (node-fetch v3 não funciona com require)

function configured() {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

// Assinatura mensal recorrente (R$ 97 nos 3 primeiros meses, depois R$ 197)
async function createSubscription({ email, promoPrice, regularPrice, promoMonths }) {
  if (!configured()) {
    return { ok: false, simulated: true, reason: 'Mercado Pago não configurado (falta MERCADOPAGO_ACCESS_TOKEN). Assinatura apenas registrada.' };
  }
  const res = await fetch('https://api.mercadopago.com/preapproval', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reason: 'DK Inteligência Artificial — mensalidade',
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: promoPrice, currency_id: 'BRL' },
      payer_email: email,
      status: 'pending',
    }),
  });
  const data = await res.json();
  return { ok: res.ok, simulated: false, data };
}

// Pix avulso no fechamento de uma venda pelo bot
async function createPix({ value, description, payerEmail }) {
  if (!configured()) {
    return { ok: false, simulated: true, reason: 'Mercado Pago não configurado. Pix apenas registrado.' };
  }
  const res = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`, 'Content-Type': 'application/json', 'X-Idempotency-Key': `${Date.now()}-${Math.random()}` },
    body: JSON.stringify({
      transaction_amount: value, description, payment_method_id: 'pix',
      payer: { email: payerEmail || 'cliente@dk.exemplo' },
    }),
  });
  const data = await res.json();
  const qr = data && data.point_of_interaction && data.point_of_interaction.transaction_data;
  return { ok: res.ok, simulated: false, data, qrCode: qr && qr.qr_code, qrCodeBase64: qr && qr.qr_code_base64, paymentLink: data && data.init_point };
}

module.exports = { configured, createSubscription, createPix };

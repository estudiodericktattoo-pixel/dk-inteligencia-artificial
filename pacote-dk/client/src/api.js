// Cliente da API — todas as chamadas do site/CRM passam por aqui.
async function req(path, method = 'GET', body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

export const api = {
  overview: () => req('/api/overview'),
  settings: () => req('/api/settings'),
  saveSettings: (body) => req('/api/settings', 'POST', body),
  botReply: (body) => req('/api/bot-reply', 'POST', body),
  techBotReply: (body) => req('/api/tech-bot-reply', 'POST', body),
  add: (table, body) => req(`/api/${table}`, 'POST', body),
  update: (table, id, body) => req(`/api/${table}/${id}`, 'PUT', body),
  remove: (table, id) => req(`/api/${table}/${id}`, 'DELETE'),
  sendFollowup: (id) => req(`/api/followups/${id}/send`, 'POST'),
  runReminders: () => req('/api/reminders/run', 'POST'),
  ownerSummary: () => req('/api/owner-summary', 'POST'),
  financialSummary: () => req('/api/financial-summary'),
  confirmEntry: (id) => req(`/api/financial-entries/${id}/confirm`, 'POST'),
  subscribe: (body) => req('/api/payments/subscribe', 'POST', body),
  pix: (body) => req('/api/payments/pix', 'POST', body),
  nichePreset: (niche) => req(`/api/niche-presets/${niche}`),
  metaAds: () => req('/api/meta-ads'),
  saveMetaAdsConfig: (body) => req('/api/meta-ads/config', 'POST', body),
  disconnectMetaAds: () => req('/api/meta-ads/disconnect', 'POST'),
  sendMetaAdsEvent: (body) => req('/api/meta-ads/events', 'POST', body),
  broadcasts: () => req('/api/broadcasts'),
  createBroadcast: (body) => req('/api/broadcasts', 'POST', body),
  sendBroadcast: (id) => req(`/api/broadcasts/${id}/send`, 'POST'),
  deleteBroadcast: (id) => req(`/api/broadcasts/${id}`, 'DELETE'),
};

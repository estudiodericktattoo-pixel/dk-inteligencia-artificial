// Cliente da API — DK
// Base da API: mesmo servidor por padrão. Para apontar o site da Vercel
// para um servidor externo (Render/Railway/VPS), defina VITE_API_URL
// no build do client. Sem servidor, as chamadas devolvem erro e a página
// pública continua funcionando com os valores padrão.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

function token() { return localStorage.getItem('dk-auth-token') || ''; }
function setToken(t) { if (t) localStorage.setItem('dk-auth-token', t); else localStorage.removeItem('dk-auth-token'); }

async function req(path, method = 'GET', body, useAuth = true) {
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(useAuth && token() ? { Authorization: `Bearer ${token()}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || `Erro ${res.status}`, ...data };
    return data;
  } catch (e) {
    return { ok: false, error: 'api-indisponivel', message: 'Servidor da DK não conectado. Rode o servidor local ou configure VITE_API_URL.' };
  }
}

export const api = {
  token, setToken,
  health: () => req('/api/health', 'GET', null, false),
  authState: () => req('/api/auth-state', 'GET', null, false),
  settings: () => req('/api/settings', 'GET', null, false),
  saveSettings: (body) => req('/api/settings', 'POST', body),
  overview: () => req('/api/overview'),
  registerOwner: (body) => req('/api/register-owner', 'POST', body, false),
  login: (body) => req('/api/login', 'POST', body, false),
  logout: () => req('/api/logout', 'POST', {}),
  requestPasswordReset: (body) => req('/api/request-password-reset', 'POST', body, false),
  resetPasswordWithCode: (body) => req('/api/reset-password-with-code', 'POST', body, false),
  resetMainAccount: (body) => req('/api/reset-main-account', 'POST', body, false),
  changePassword: (body) => req('/api/change-password', 'POST', body),
  deleteMyAccount: (body) => req('/api/delete-my-account', 'POST', body),
  botReply: (body) => req('/api/bot-reply', 'POST', body, false),
  techBotReply: (body) => req('/api/tech-bot-reply', 'POST', body),
  add: (table, body) => req(`/api/${table}`, 'POST', body),
  update: (table, id, body) => req(`/api/${table}/${id}`, 'PUT', body),
  remove: (table, id) => req(`/api/${table}/${id}`, 'DELETE'),
  addAppointment: (body) => req('/api/appointments', 'POST', body),
  setConfirmStatus: (id, confirm_status) => req(`/api/appointments/${id}/confirm-status`, 'POST', { confirm_status }),
  respondAppointment: (id, body) => req(`/api/appointments/${id}/respond`, 'POST', body),
  automationConfig: () => req('/api/automation-config'),
  saveAutomationConfig: (body) => req('/api/automation-config', 'POST', body),
  runScheduling: () => req('/api/scheduling/run', 'POST', {}),
  // Área do dono (só role 'dono'; o lojista recebe 403 nestas rotas)
  ownerSummaryData: () => req('/api/owner/summary'),
  listLojistas: () => req('/api/owner/lojistas'),
  createLojista: (body) => req('/api/owner/lojistas', 'POST', body),
  updateLojista: (id, body) => req(`/api/owner/lojistas/${id}`, 'PUT', body),
  blockLojista: (id, blocked) => req(`/api/owner/lojistas/${id}/block`, 'POST', { blocked }),
  resetLojistaPassword: (id, body) => req(`/api/owner/lojistas/${id}/reset-password`, 'POST', body || {}),
  activateBotForLojista: (id, body) => req(`/api/owner/lojistas/${id}/bots`, 'POST', body),
  deleteLojista: (id) => req(`/api/owner/lojistas/${id}`, 'DELETE'),
  createTattooArt: (body) => req('/api/tattoo-arts', 'POST', body),
  deleteTattooArt: (id) => req(`/api/tattoo-arts/${id}`, 'DELETE'),
  setBotStatus: (id, status) => req(`/api/bots/${id}/status`, 'POST', { status }),
  saveBotFollowup: (id, body) => req(`/api/bots/${id}/followup`, 'POST', body),
  saveCatalogPricing: (id, body) => req(`/api/catalog-products/${id}/pricing`, 'POST', body),
  saveCatalogStock: (id, body) => req(`/api/catalog-products/${id}/stock`, 'POST', body),
  addAnamnesis: (body) => req('/api/anamnesis', 'POST', body),
  addMinorForm: (body) => req('/api/minor-forms', 'POST', body),
  sendFollowup: (id) => req(`/api/followups/${id}/send`, 'POST'),
  runReminders: () => req('/api/reminders/run', 'POST'),
  ownerSummary: () => req('/api/owner-summary', 'POST'),
  saveReminderConfig: (body) => req('/api/reminder-config', 'POST', body),
  savePaymentConfig: (body) => req('/api/payment-config', 'POST', body),
  financialSummary: () => req('/api/financial-summary'),
  confirmEntry: (id) => req(`/api/financial-entries/${id}/confirm`, 'POST'),
  subscribe: (body) => req('/api/payments/subscribe', 'POST', body, false),
  pix: (body) => req('/api/payments/pix', 'POST', body),
  metaAds: () => req('/api/meta-ads'),
  saveMetaAdsConfig: (body) => req('/api/meta-ads/config', 'POST', body),
  disconnectMetaAds: () => req('/api/meta-ads/disconnect', 'POST'),
  sendMetaAdsEvent: (body) => req('/api/meta-ads/events', 'POST', body),
  broadcasts: () => req('/api/broadcasts'),
  createBroadcast: (body) => req('/api/broadcasts', 'POST', body),
  sendBroadcast: (id) => req(`/api/broadcasts/${id}/send`, 'POST'),
  deleteBroadcast: (id) => req(`/api/broadcasts/${id}`, 'DELETE'),
};

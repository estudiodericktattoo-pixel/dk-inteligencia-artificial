# Mapa de funcionalidades — protótipo v17 → este pacote

Verificado em 05/12/2026: o protótipo `prototipo-bot-whatsapp` (v17) publica as
ações abaixo. Cada uma tem uma rota equivalente neste pacote. Se uma rota não
existir aqui, é um defeito do pacote — avise o Muse.

## Bot de atendimento

| Ação do protótipo | Rota neste pacote |
|---|---|
| `botReply` (pergunta a área primeiro, responde por área, catálogo filtrado por local, áudio transcrito, imagem lida) | `POST /api/bot-reply` (+ `services/ai.js`) |
| `techBotReply` (bot técnico livre, qualquer dúvida) | `POST /api/tech-bot-reply` |
| `transcribeAudio` / `transcribeAudioFile` | Transcrição via API da IA em `services/ai.js`; no WhatsApp real, o áudio chega pelo webhook e é transcrito no servidor |
| `getNichePreset` | `GET /api/niche-presets/:niche` |
| `updateNicheConfig` | `POST /api/niche-config` |
| `setPresentationCategory` | Categoria no topo do client (`App.jsx`, estado `category`) |

## CRM

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addClient` / `updateClientStage` / `deleteClient` | `POST/PUT/DELETE /api/clients/:id` |
| `addOrder` / `updateOrderStatus` / `deleteOrder` | `POST/PUT/DELETE /api/orders/:id` |
| `addAppointment` / `updateAppointmentStatus` / `deleteAppointment` | `POST/PUT/DELETE /api/appointments/:id` |
| `addCharge` / `updateChargeStatus` / `deleteCharge` | `POST/PUT/DELETE /api/charges/:id` |
| `addCatalogProduct` / `updateCatalogProductAvailability` / `deleteCatalogProduct` | `POST/PUT/DELETE /api/catalog_products/:id` |
| `getOverview` | `GET /api/overview` |
| `seedDemo` | Dados de demonstração em `server/db.js` (3 bots de exemplo) |

## Bots (vários, nomes editáveis, extras opcionais)

| Ação do protótipo | Rota neste pacote |
|---|---|
| `createBot` / `updateBot` / `deleteBot` / `setBotEnabled` | `POST/PUT/DELETE /api/bots/:id` |
| `updateBotFollowupConfig` (tempo + mensagem por bot) | `POST /api/bots/:id/followup` |
| `updateFollowupConfig` (bot principal) | `POST /api/settings` + config por bot |

## Pendentes / Sem resposta + follow-up

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addPendingReply` / `markPendingReplied` / `deletePendingReply` | `POST/PUT/DELETE /api/pending_replies/:id` |
| `addFollowup` / `updateFollowupStatus` / `deleteFollowup` | `POST/PUT/DELETE /api/followups/:id` |
| `sendFollowup` | `POST /api/followups/:id/send` |
| `sendOwnerWhatsAppSummary` | `POST /api/owner-summary` |
| `sendPendingReminder` | `POST /api/reminders/run` (manual) |
| `runAutomaticOwnerReminders` (a cada 15 min, mesmo com CRM fechado) | `services/reminders.js` + `POST /api/reminders/run` |
| `updateReminderConfig` | `POST /api/reminder-config` |

## Financeiro

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addFinancialEntry` (manual) | `POST /api/financial_entries` |
| `confirmFinancialEntry` (Pix confirmado → vira recebido) | `POST /api/financial-entries/:id/confirm` |
| `deleteFinancialEntry` | `DELETE /api/financial_entries/:id` |
| Resumo (entrou/saiu/saldo dia e mês, quanto a IA vendeu) | `GET /api/financial-summary` |

## Fichas

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addAnamnesis` / `updateAnamnesisStatus` / `deleteAnamnesis` | `POST /api/anamnesis` (+ `PUT/DELETE` genérico via `crud` — ver `server/index.js`) |
| `addMinorForm` / `deleteMinorForm` | `POST /api/minor-forms` |
| Regra v17: nome completo uma vez só; sem assinatura do responsável, menor NÃO é atendido | Validado em `POST /api/anamnesis` e `POST /api/minor-forms` |

## Assinaturas / pagamento / dono

| Ação do protótipo | Rota neste pacote |
|---|---|
| `createSubscription` (checkout simulado, começa em teste) | `POST /api/payments/subscribe` (+ `services/mercadopago.js`) |
| `updateSubscriptionStatus` / `deleteSubscription` | `PUT/DELETE /api/subscriptions/:id` |
| `updatePaymentConfig` | `payment_config` em `server/db.js` (+ `.env`) |
| `updateSettings` (preço promo, preço depois, meses, bot extra) | `POST /api/settings` |

## Meta Ads (API de Conversões) — novidade 06/12/2026

Área "Conectar Meta Ads" no CRM do lojista: anúncio Click to WhatsApp →
WhatsApp → bot DK atende → venda fechada → CRM avisa a Meta.

| Ação do protótipo | Rota neste pacote |
|---|---|
| `getMetaAdsConfig` / `getMetaAdsEvents` (config + eventos + resumo) | `GET /api/meta-ads` (também em `GET /api/overview`, campo `metaAds`) |
| `updateMetaAdsConfig` (conta Meta Business, Pixel/conjunto de dados, token; token nunca devolvido, só `token_set`) | `POST /api/meta-ads/config` |
| `disconnectMetaAds` | `POST /api/meta-ads/disconnect` |
| `sendMetaAdsEvent` (Conversa iniciada, Orçamento pedido, Venda fechada/Purchase com valor) | `POST /api/meta-ads/events` |
| Venda da IA confirmada (Pix pago) → evento `venda_fechada` automático | `POST /api/financial-entries/:id/confirm` (só se o Meta Ads estiver conectado) |

Mapeamento para os eventos padrão da Meta (em `server/services/metaAds.js`):
`conversa_iniciada` → `Lead` · `orcamento_pedido` → `InitiateCheckout` ·
`venda_fechada` → `Purchase` (com valor em BRL). Privacidade: o WhatsApp vai
só como hash SHA-256; no banco só guardamos o hash, nunca o número aberto.

## Disparo em massa / Campanhas (API oficial do WhatsApp) — novidade 06/12/2026

Área "Disparo em massa / Campanhas" no CRM do lojista: criar campanha com
nome, tipo de mensagem modelo (promoção, lembrete, novidade ou personalizada,
texto editável com {nome}), prévia, seleção de clientes da base com busca,
botões Enviar agora, Agendar (data/hora) e Salvar rascunho; lista de
campanhas com status e resultados (receberam, leram, responderam).

| Ação do protótipo | Rota neste pacote |
|---|---|
| `getBroadcastCampaigns` (campanhas + destinatários + regras + modelos) | `GET /api/broadcasts` (também em `GET /api/overview`, campo `broadcasts`) |
| `createBroadcastCampaign` (rascunho / agendar / enviar agora) | `POST /api/broadcasts` |
| `sendBroadcastCampaign` (enviar rascunho/agendada agora) | `POST /api/broadcasts/:id/send` |
| `deleteBroadcastCampaign` | `DELETE /api/broadcasts/:id` |

Regras da Meta (em `server/services/broadcast.js`): só para quem já falou
com a loja e autorizou, só mensagem modelo aprovada, limite de conversas por
dia, spam pode bloquear o número. Envio de verdade só com WhatsApp oficial
configurado (`WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`) e modelo
aprovado no Meta Business; sem isso, o disparo é simulado (todos ficam
"entregue", leitura/resposta ilustrativas: primeiros 3 de cada 4 leem,
primeiros 2 de cada 4 respondem — igual ao exemplo do protótipo, 4/3/2).

## Workshop

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addWorkshopLead` / `updateWorkshopLeadStatus` / `deleteWorkshopLead` | `POST/PUT/DELETE /api/workshop_leads/:id` |

## Webhooks (só existem de verdade fora do protótipo)

| Função | Rota neste pacote |
|---|---|
| Receber mensagem no número do bot (WhatsApp oficial) | `POST /api/whatsapp/webhook` (+ verificação `GET`) |
| Confirmar Pix (Mercado Pago → venda da IA vira recebido) | `POST /api/payments/webhook` |

# Mapa de funcionalidades — DK v2 (reconstrução do protótipo atual, 06/12/2026)

Nome: só **DK** (não "DK Ink"). Cor principal roxa **#7c3aed**, branco e tons
claros. Navegação interna por **janelas**: tela de módulos agrupados →
janela em tela cheia (Voltar / X / Esc). Sem menu lateral, sem Workshop,
sem área do dono.

Preço no protótipo atual: **R$ 97/mês nos 3 primeiros meses, depois
R$ 197/mês, 7 dias grátis, bot extra +R$ 47/mês** (valor que aparece na
página pública do protótipo hoje — ver docs/LIMITES.md, item "Preço do bot
extra").

## Login e conta

| Ação do protótipo | Rota neste pacote |
|---|---|
| `login` (e-mail + senha, hash PBKDF2-SHA256, token 7 dias) | `POST /api/login` |
| `registerOwner` (UMA conta principal só) | `POST /api/register-owner` |
| `getAuthState` (tem dono? quem está logado?) | `GET /api/auth-state` |
| `logout` | `POST /api/logout` |
| `requestPasswordReset` (código de 6 números, 60 min, uso único, 5 tentativas) | `POST /api/request-password-reset` |
| `resetPasswordWithCode` | `POST /api/reset-password-with-code` |
| `changeMyPassword` (trocar senha, encerra outras sessões) | `POST /api/change-password` |
| `deleteMyAccount` (cancelar/excluir: EXCLUIR + senha atual) | `POST /api/delete-my-account` |
| `resetMainAccount` (SÓ PROTÓTIPO: digitar APAGAR na tela de login) | `POST /api/reset-main-account` |
| `getOverview` sem token → só dados públicos | `GET /api/overview` (bloqueado sem login) |

## Bot de atendimento (IA Comercial)

| Ação do protótipo | Rota neste pacote |
|---|---|
| `botReply` (pergunta a área, responde por área, catálogo filtrado por local, áudio, imagem) | `POST /api/bot-reply` (+ `services/ai.js`) |
| `techBotReply` (bot técnico livre, qualquer dúvida — módulo próprio dentro de Atendimento) | `POST /api/tech-bot-reply` |
| `transcribeAudio` / `transcribeAudioFile` | Contrato no servidor; transcrição de verdade depende da API de IA no webhook |
| `generateTattooArt` (arte com IA, enviada na conversa como base) | `POST /api/tattoo-arts` (+ `services/tattooArt.js`) |
| `addBotLearning` / `decideBotLearning` / `deleteBotLearning` (aprende sozinho, aprovar se quiser) | `POST /api/bot-learnings`, `POST /api/bot-learnings/:id/decide`, `DELETE /api/bot-learnings/:id` |
| `updateBotLearningConfig` (ligar/desligar aprendizado, só usa depois de aprovar) | `POST /api/bot-learning-config` |
| `createBot` / `updateBot` / `deleteBot` / `setBotEnabled` | `POST/PUT/DELETE /api/bots/:id` |
| `setBotStatus` (Iniciar / Pausar / Parar — exige login) | `POST /api/bots/:id/status` |
| `updateBotFollowupConfig` (tempo + mensagem por bot) | `POST /api/bots/:id/followup` |

## Agendamento Inteligente

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addAppointment` / `updateAppointmentStatus` / `deleteAppointment` | `POST /api/appointments`, `PUT/DELETE /api/appointments/:id` |
| `addProfessional` / `deleteProfessional` / `setProfessionalActive` | `POST/PUT/DELETE /api/professionals/:id` |
| `runSchedulingAutomations` (48h + 2h, no servidor a cada 15 min, sem duplicar) | `POST /api/scheduling/run` (+ `services/scheduling.js`, cron) |
| `respondAppointment` (confirmar / remarcar / cancelar, botões ou texto) | `POST /api/appointments/:id/respond` |
| `setAppointmentConfirmStatus` (aguardando, confirmado, remarcacao, cancelado, realizado, nao_compareceu) | `POST /api/appointments/:id/confirm-status` |
| `updateAutomationConfig` (7 interruptores + textos editáveis + fuso) | `GET/POST /api/automation-config` |
| Histórico por agendamento | `appointment_events` em `GET /api/overview` |

## Comercial

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addClient` / `updateClientStage` / `deleteClient` | `POST/PUT/DELETE /api/clients/:id` |
| Leads (cadastro separado, vira cliente) | `POST/PUT/DELETE /api/leads/:id` |
| Orçamentos (salvos, com status, convertem em pedido) | `POST/PUT/DELETE /api/quotes/:id` |
| `addOrder` / `updateOrderStatus` / `deleteOrder` | `POST/PUT/DELETE /api/orders/:id` |
| `createCampaign` (disparo em massa) | `POST /api/broadcasts` |

## Catálogo e Gestão

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addCatalogProduct` (foto, preço, local do piercing) | `POST /api/catalog_products` |
| `updateCatalogProductPricing` (preço, desconto %, categoria) | `POST /api/catalog-products/:id/pricing` |
| `updateCatalogProductStock` (estoque) | `POST /api/catalog-products/:id/stock` |
| `updateCatalogProductAvailability` / `deleteCatalogProduct` | `PUT/DELETE /api/catalog_products/:id` |
| Portfólio / Fotos | `POST/DELETE /api/portfolio_items/:id` |
| Profissionais / equipe | `POST/PUT/DELETE /api/professionals/:id` |

## Financeiro

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addFinancialEntry` (manual) | `POST /api/financial_entries` |
| `confirmFinancialEntry` (Pix confirmado → vira recebido) | `POST /api/financial-entries/:id/confirm` |
| `deleteFinancialEntry` | `DELETE /api/financial_entries/:id` |
| Resumo (entrou/saiu/saldo dia e mês, lucro, quanto a IA vendeu) | `GET /api/financial-summary` |
| `addCharge` / `updateChargeStatus` / `deleteCharge` | `POST/PUT/DELETE /api/charges/:id` |

## Fichas

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addAnamnesis` / `updateAnamnesisStatus` / `deleteAnamnesis` | `POST /api/anamnesis` (+ `PUT /api/anamnesis/:id/status`, `DELETE`) |
| `addMinorForm` / `deleteMinorForm` | `POST /api/minor-forms`, `DELETE /api/minor-forms/:id` |
| Regras: nome completo uma vez só; Sim/Não com detalhe; foto da identidade; assinatura desenhada; Face ID/digital; sem assinatura do responsável, menor NÃO é atendido | Validado em `POST /api/anamnesis` e `POST /api/minor-forms` |

## Pendentes / Sem resposta + follow-up

| Ação do protótipo | Rota neste pacote |
|---|---|
| `addPendingReply` / `markPendingReplied` / `deletePendingReply` | `POST/PUT/DELETE /api/pending_replies/:id` |
| `addFollowup` / `updateFollowupStatus` / `deleteFollowup` | `POST/PUT/DELETE /api/followups/:id` |
| `sendFollowup` | `POST /api/followups/:id/send` |
| `sendOwnerWhatsAppSummary` | `POST /api/owner-summary` |
| `sendPendingReminder` / `runAutomaticOwnerReminders` (a cada 15 min) | `services/reminders.js` + `POST /api/reminders/run` |
| `updateReminderConfig` | `POST /api/reminder-config` |

## Assinaturas / pagamento

| Ação do protótipo | Rota neste pacote |
|---|---|
| `createSubscription` (checkout simulado, começa em teste) | `POST /api/payments/subscribe` (+ `services/mercadopago.js`) |
| `updatePaymentConfig` (provedor, chave Pix) | `POST /api/payment-config` |
| `updateSettings` (preço promo, preço depois, meses, bot extra) | `POST /api/settings` |

## Meta Ads (API de Conversões)

| Ação do protótipo | Rota neste pacote |
|---|---|
| `updateMetaAdsConfig` (conta Meta Business, Pixel, token; token nunca devolvido) | `POST /api/meta-ads/config` |
| `disconnectMetaAds` | `POST /api/meta-ads/disconnect` |
| Eventos (Conversa iniciada, Orçamento pedido, Venda fechada/Purchase) | `POST /api/meta-ads/events` |
| Venda da IA confirmada → evento `venda_fechada` automático | `POST /api/financial-entries/:id/confirm` |

## Disparo em massa / Campanhas

| Ação do protótipo | Rota neste pacote |
|---|---|
| `createBroadcastCampaign` / `sendBroadcastCampaign` / `deleteBroadcastCampaign` | `POST /api/broadcasts`, `POST /api/broadcasts/:id/send`, `DELETE /api/broadcasts/:id` |

## Removido (não existe neste pacote)

- **Workshop**: tabela, rotas e telas removidas (o protótipo removeu na migração 0020).
- **Área do dono / Painel do dono**: removida. Com ela saíram **criar acesso de
  lojista, adicionar robô para lojista e configurar nicho** (`updateNicheConfig`,
  `setPresentationCategory`, `getNichePreset`). Não há cadastro livre de lojista:
  só existe a conta principal; o acesso de quem compra só é liberado depois da
  compra confirmada, e a liberação precisa ser reconstruída (ver docs/LIMITES.md).

## Webhooks (só existem de verdade fora do protótipo)

| Função | Rota neste pacote |
|---|---|
| Receber mensagem no número do bot (WhatsApp oficial) | `POST /api/whatsapp/webhook` (+ verificação `GET`) |
| Confirmar Pix (Mercado Pago → venda da IA vira recebido) | `POST /api/payments/webhook` |

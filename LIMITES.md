# Limites — o que é real, o que é simulado, o que falta (DK v2, 06/12/2026)

## O que é real neste pacote

- Servidor Node + Express + SQLite com todas as tabelas e rotas (ver
  `docs/FEATURES.md`).
- **Login real com senha e token no servidor**: hash PBKDF2-SHA256, sessão de
  7 dias (só o hash do token é guardado), uma conta principal só, "Esqueci a
  senha" com código de 6 números (60 min, uso único, 5 tentativas), trocar
  senha e cancelar/excluir conta. Sem token, o servidor devolve só dados
  públicos — sem login não dá para ver clientes, fichas, financeiro nem bots.
- Cliente React roxo (#7c3aed): página inicial curta no jeito da Atendrix,
  simulador do bot, navegação interna por **janelas** (tela de módulos →
  janela em tela cheia com Voltar / X / Esc), Dashboard, Atendimento (IA
  Comercial, Bot Técnico, Robô aprende, Robô cria imagem, Sem resposta),
  Agendamento Inteligente, Central de Automações, Comercial, Financeiro,
  Gestão e Configurações.
- Regras de negócio: preço em duas fases, follow-up separado por bot,
  catálogo filtrado por local do piercing, preço final com desconto,
  catálogo separado por categorias, controle de estoque, fichas com nome
  único e bloqueio de menor sem assinatura, venda da IA só contando depois
  do Pix confirmado, lembrete automático ao dono a cada 15 minutos,
  agendamento inteligente com confirmação 48h e lembrete 2h no servidor
  (a cada 15 min, sem duplicar), Meta Ads com os 3 eventos e disparo em
  massa com campanhas (receberam, leram, responderam).
- **Workshop removido por completo** e **área do dono removida por completo**.

## O que foi removido com a área do dono (atenção)

Quando a área do dono foi removida do protótipo, saíram junto:

1. **Criar acesso de lojista** — não há como criar login para quem comprou.
2. **Adicionar robô para o lojista** — não há entrega de robô por lojista.
3. **Configurar nicho / entrega por lojista** — não há seleção de nicho nem
   módulos por lojista.

Ou seja: hoje o pacote tem **uma conta principal só**. O checkout simulado
registra a assinatura em "teste", mas **não libera acesso sozinho**. Para
vender de verdade, é preciso reconstruir a liberação de acesso depois da
compra confirmada (Mercado Pago → webhook → criar acesso do lojista com
login e senha próprios, com bloqueio no servidor para cada lojista ver só
os dados dele). Não venda acesso antes de isso existir.

## Preço do bot extra — divergência a confirmar

- O pacote antigo (v1) usava **+R$ 29/mês** por bot extra.
- A página pública do protótipo atual mostra **+R$ 47/mês**.
- Este pacote v2 manteve o valor do protótipo atual: **+R$ 47/mês**.
- O Derick ainda não confirmou qual valor vale. Antes de lançar, confirme
  R$ 29 ou R$ 47 e ajuste em Configurações → Ajustes da plataforma
  (ou `extra_bot_price` na tabela `settings`).

## O que é simulado / precisa ligar de verdade

| Item | Estado no pacote | Para ligar de verdade |
|---|---|---|
| IA do bot | Sem `ANTHROPIC_API_KEY`, responde por regras (modo demonstração). Com a chave, responde pela API da IA, com os aprendizados aprovados no prompt. | Preencher `ANTHROPIC_API_KEY` no `.env` / na Vercel |
| Arte com IA | Sem `OPENAI_API_KEY`, gera um esboço-base em SVG, marcado como base. Com a chave, gera a imagem de verdade (DALL-E). | Preencher `OPENAI_API_KEY` no `.env` / na Vercel |
| WhatsApp | Sem `WHATSAPP_TOKEN`, só registra a mensagem e devolve link `wa.me`. As automações de agendamento (48h/2h) são registradas como simulação. | Meta Business + número só para o bot + `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID` |
| Disparo em massa (Campanhas) | **Simulação.** Sem `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` + modelo aprovado, a campanha só é registrada. | API oficial do WhatsApp Business + número só para o bot + modelos aprovados no Meta Business + só mandar para quem já falou com a loja e autorizou |
| Meta Ads (API de Conversões) | **Simulação.** Sem `META_CAPI_ACCESS_TOKEN` + `META_PIXEL_ID` + conexão no CRM, os eventos só são registrados no banco como "simulado" e a Meta não recebe nada. O token salvo no CRM nunca é devolvido (só `token_set`). O Pixel vai no site; o token, só no servidor. | Conta no Meta Business autorizada + Pixel no Gerenciador de Eventos + token da API de Conversões |
| Mercado Pago / Pix | Sem `MERCADOPAGO_ACCESS_TOKEN`, só registra. O checkout é simulado e não libera acesso. | Conta no Mercado Pago → Suas integrações → Access Token de produção + webhook de confirmação |
| E-mail do "Esqueci a senha" | **Pode falhar sem avisar.** O código é gerado e registrado no log do servidor, mas sem um provedor de e-mail configurado ele **não chega** no e-mail do usuário (foi o que aconteceu com o Derick). | Configurar um provedor de envio (Resend/SendGrid/SMTP) e ligar o envio na rota `/api/request-password-reset`. Enquanto isso, a tela de login tem a saída "Travou fora da conta?" (digitar APAGAR) — **só no protótipo**; na versão real, apagar sem senha vai exigir confirmação por e-mail. |
| Áudio | O simulador aceita texto; no WhatsApp real, o áudio chega pelo webhook e precisa de transcrição no servidor. | Serviço de transcrição (API da IA) ligado no webhook |
| Imagem | O bot usa a descrição da imagem; a leitura de imagem de verdade depende da API de visão da IA. | Chave da IA com visão + envio da imagem no webhook |

## Vercel — o que o deploy atual entrega (leia antes de lançar)

O `vercel.json` deste pacote publica o **client compilado (site estático)**.
Isso quer dizer:

- **O que funciona no site da Vercel sozinho:** página de vendas, simulador
  do bot em modo de demonstração (respostas por regras), preço e checkout
  simulado.
- **O que NÃO funciona só na Vercel:** login, painel por janelas, agenda,
  financeiro, fichas e automações — tudo isso precisa do **servidor Node**
  (`server/`) rodando, com o banco. O SQLite local não sobrevive na Vercel
  (disco efêmero) e não há servidor Node no deploy estático.
- **Para lançar a plataforma completa online:** suba o servidor em um
  hospedeiro de Node (Render, Railway ou VPS), com banco de produção
  (Postgres/Neon/Supabase), e aponte o site para ele com a variável
  `VITE_API_URL` no build do client. Sem isso, o site no ar é a vitrine +
  demonstração, não a plataforma.

## O que FALTA antes de vender para lojistas

1. **Liberação de acesso depois da compra** (ver "O que foi removido com a
   área do dono" acima): Mercado Pago → webhook → criar acesso do lojista,
   com bloqueio no servidor por lojista.
2. **Banco de produção.** O SQLite local (`server/dados.db`) não sobrevive
   bem na Vercel. Usar Vercel Postgres, Neon ou Supabase e migrar o esquema
   de `server/db.js`.
3. **Servidor online** (Render/Railway/VPS) + `VITE_API_URL` — ver item
   "Vercel" acima.
4. **WhatsApp oficial** via Meta Business, com número só para o bot, e
   modelos de mensagem aprovados (confirmação 48h, lembrete 2h, campanhas).
5. **Envio de e-mail de verdade** para o código de "Esqueci a senha".
6. **Confirmar o preço do bot extra** (R$ 29 ou R$ 47 — ver acima).
7. **Domínio** (`dkinteligencia.com.br`) no Registro.br, ligado na Vercel.
8. **Teste com 1 lojista piloto** antes de vender para os outros.
9. **Revisão da interface** — este pacote reconstrói as telas; confira cada
   fluxo (vendas, simulador, login, janelas, agenda, fichas, financeiro)
   antes de apresentar.

## O que NÃO fazer

- Não usar o número pessoal no bot (risco de bloqueio).
- Não colar chaves/senhas no chat, no GitHub ou em foto — só nas Variáveis de
  ambiente da Vercel / do hospedeiro do servidor.
- Não vender como "o mesmo protótipo" — este pacote é uma reconstrução; o
  código original do protótipo não foi exportado (ver README).
- Não prometer que o WhatsApp, o Pix e o Meta Ads já funcionam de verdade
  sem as chaves configuradas — sem elas, tudo é simulação registrada.

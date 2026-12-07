# Limites — o que é real, o que é simulado, o que falta (DK v3, 06/12/2026)

## O que é real neste pacote

- Servidor Node + Express + SQLite com todas as tabelas e rotas (ver
  `docs/FEATURES.md`).
- **Login real com senha e token no servidor**: hash PBKDF2-SHA256, sessão de
  7 dias (só o hash do token é guardado), uma conta principal só (o dono),
  "Esqueci a senha" com código de 6 números (60 min, uso único, 5 tentativas),
  trocar senha e cancelar/excluir conta. Sem token, o servidor devolve só dados
  públicos — sem login não dá para ver clientes, fichas, financeiro nem bots.
- **Área do dono (DK), separada do CRM do lojista:** lista de lojistas com
  perfil, plano (teste/ativo/cancelado) e robôs liberados; o dono atualiza o
  perfil do lojista (salva na hora e reflete no CRM dele), cria/bloqueia o
  acesso e redefine a senha, e ativa robôs para ele — o robô extra aumenta
  sozinho os robôs liberados. O acesso do lojista só é criado depois da
  compra/mensalidade confirmada (sem cadastro livre). O lojista não vê a
  Área do dono e não recebe dado do dono nem de outro lojista: o bloqueio é
  no servidor (`GET /api/overview` e o CRUD filtram por `owner_id` e as
  rotas `/api/owner/*` exigem role `dono`). O limite de robôs é aplicado no
  servidor (`POST /api/bots` recusa criar além de `bots_allowed`) e o CRM
  mostra o selo "Robôs liberados pela DK pra você: X de Y".
- **Menu simplificado:** só 6 áreas grandes na tela inicial (Visão geral,
  Robô do WhatsApp, Falta responder, Agenda, Clientes e Dinheiro); o resto
  fica em "Mais ferramentas", fechado por padrão.
- Cliente React roxo (#7c3aed): página inicial curta no jeito da Atendrix,
  simulador do bot, navegação interna por **janelas** (tela de módulos →
  janela em tela cheia com Voltar / X / Esc), Dashboard, Atendimento (IA
  Comercial, Bot Técnico, Robô cria imagem, Sem resposta), Agendamento
  Inteligente, Central de Automações, Comercial, Financeiro, Gestão e
  Configurações.
- Regras de negócio: preço em duas fases, follow-up separado por bot,
  catálogo filtrado por local do piercing, preço final com desconto,
  catálogo separado por categorias, controle de estoque, fichas com nome
  único e bloqueio de menor sem assinatura, venda da IA só contando depois
  do Pix confirmado, lembrete automático ao dono a cada 15 minutos,
  agendamento inteligente com confirmação 48h e lembrete 2h no servidor
  (a cada 15 min, sem duplicar), Meta Ads com os 3 eventos e disparo em
  massa com campanhas (receberam, leram, responderam).
- **Não existem nesta versão:** o modo de apresentação para eventos e o
  módulo de sugestões automáticas do bot (removidos do protótipo v33).
  Verificado por busca no pacote inteiro: zero ocorrências.

## Preço do bot extra — divergência a confirmar

- O site no ar (Vercel, v1) mostra **+R$ 29/mês** por bot extra.
- A página pública do protótipo atual (v33) mostra **+R$ 47/mês**.
- Este pacote v3 mantém o valor do protótipo atual: **+R$ 47/mês**
  (`extra_bot_price` na tabela `settings`, `.env.example` e na tela de
  vendas). O valor antigo (+R$ 29) não aparece em nenhum lugar do pacote.
- O Derick ainda não confirmou qual valor vale. Antes de lançar, confirme
  R$ 29 ou R$ 47 e ajuste em Ajustes (ou `extra_bot_price` na tabela
  `settings`). Se valer R$ 29, é só trocar esse número em um lugar.

## Limites conhecidos desta versão (leia antes de vender)

1. **Dados de demonstração compartilhados.** As linhas de demonstração
   (bots "Bot tatuagem / Bot venda de material / Bot piercing", clientes
   Rafael/Juliana/Mariana/Paulo, pendentes, follow-ups e lançamentos
   financeiros) têm `owner_id = NULL` e aparecem para qualquer lojista
   logado, como no protótipo. Os dados que o lojista cria (ou que o dono
   ativa para ele) têm `owner_id` = o id dele e só ele vê. **Antes de
   vender, apague as linhas de demonstração** (ou suba um banco limpo),
   para não misturar exemplo com dado real. A contagem de robôs do selo
   ("X de Y") e o limite de criação contam só os robôs do próprio lojista,
   não os de demonstração.
2. **Configurações globais (não por lojista).** Preço (`settings`), chave
   Pix (`payment_config`), Meta Ads (`meta_ads_config`), lembretes
   (`reminder_config`) e automações (`automation_config`) ainda são uma
   linha só, igual para todos — como no protótipo. Na prática, isso quer
   dizer: se dois lojistas usarem o mesmo servidor, o Pix e o Pixel
   configurados valem para os dois. Para vender de verdade com vários
   lojistas no mesmo servidor, é preciso migrar essas tabelas para uma
   linha por lojista (com `owner_id`) — ver "O que FALTA" abaixo.
3. **Artes da IA (`tattoo_arts`) sem dono.** As artes geradas não têm
   `owner_id` e aparecem para qualquer lojista logado. Mesmo tratamento do
   item 1: apagar as de demonstração antes de vender; migrar com
   `owner_id` junto com o item 2.
4. **Confirmação de compra marcada à mão.** O checkout do Mercado Pago é
   simulado e não libera acesso sozinho — o dono marca a confirmação ao
   criar o acesso na Área do dono. Para automatizar, ligue o webhook do
   Mercado Pago à criação de acesso (ver "O que FALTA").

## O que é simulado / precisa ligar de verdade

| Item | Estado no pacote | Para ligar de verdade |
|---|---|---|
| IA do bot | Sem `ANTHROPIC_API_KEY`, responde por regras (modo demonstração). Com a chave, responde pela API da IA. | Preencher `ANTHROPIC_API_KEY` no `.env` / na Vercel |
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
**Correção v2.1 (2026-12-06), mantida na v3:** o deploy da v2 falhou na Vercel com
`npm run build --prefix client` retornando código 254 — `vite: not found`.
Causa: a Vercel só roda `npm install` na raiz (`pacote-dk/`), e o Vite vive
em `client/package.json`; sem instalar as dependências do client, o build
não tinha o binário do Vite. Correção: `vercel.json` tem
`"installCommand": "npm install && npm install --prefix client"`, e o fluxo
completo (instalação limpa, sem `node_modules`, + build) foi testado de novo
na v3 e passa.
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

1. **Confirmar o preço do bot extra** (R$ 29 ou R$ 47 — ver acima).
2. **Banco de produção.** O SQLite local (`server/dados.db`) não sobrevive
   bem na Vercel. Usar Vercel Postgres, Neon ou Supabase e migrar o esquema
   de `server/db.js` — incluindo as configurações globais por lojista e as
   artes da IA (ver "Limites conhecidos", itens 2 e 3).
3. **Servidor online** (Render/Railway/VPS) + `VITE_API_URL` — ver item
   "Vercel" acima.
4. **WhatsApp oficial** via Meta Business, com número só para o bot, e
   modelos de mensagem aprovados (confirmação 48h, lembrete 2h, campanhas).
5. **Mercado Pago de verdade** + webhook ligando a confirmação de pagamento
   à criação automática do acesso do lojista (hoje a confirmação é marcada
   à mão pelo dono na Área do dono).
6. **Envio de e-mail de verdade** para o código de "Esqueci a senha".
7. **Apagar os dados de demonstração** antes de vender (ver "Limites
   conhecidos", item 1).
8. **Domínio** (`dkinteligencia.com.br`) no Registro.br, ligado na Vercel.
9. **Teste com 1 lojista piloto** antes de vender para os outros.
10. **Revisão da interface** — este pacote reconstrói as telas; confira cada
    fluxo (vendas, simulador, login, janelas, agenda, fichas, financeiro,
    Área do dono) antes de apresentar.

## O que NÃO fazer

- Não usar o número pessoal no bot (risco de bloqueio).
- Não colar chaves/senhas no chat, no GitHub ou em foto — só nas Variáveis de
  ambiente da Vercel / do hospedeiro do servidor.
- Não vender como "o mesmo protótipo" — este pacote é uma reconstrução; o
  código original do protótipo não foi exportado (ver README).
- Não prometer que o WhatsApp, o Pix e o Meta Ads já funcionam de verdade
  sem as chaves configuradas — sem elas, tudo é simulação registrada.

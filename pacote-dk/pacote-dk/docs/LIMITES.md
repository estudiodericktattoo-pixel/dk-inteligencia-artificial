# Limites — o que é real, o que é simulado, o que falta

## O que é real neste pacote

- Servidor Node + Express + SQLite com todas as tabelas e rotas.
- Cliente React com vendas, simulador, CRM, painel do dono, fichas e Workshop.
- Regras de negócio: preço em duas fases, follow-up separado por bot, catálogo
  filtrado por local do piercing, ficha com nome único e bloqueio de menor sem
  assinatura, venda da IA só contando depois do Pix confirmado, lembrete
  automático ao dono a cada 15 minutos, Meta Ads com os 3 eventos
  (conversa iniciada, orçamento pedido, venda fechada) e resumo de vendas
  vindas de anúncio, disparo em massa com campanhas (receberam, leram,
  responderam) e agendamento.

## O que é simulado / precisa ligar de verdade

| Item | Estado no pacote | Para ligar de verdade |
|---|---|---|
| IA do bot | Sem `ANTHROPIC_API_KEY`, responde por regras (modo demonstração). Com a chave, responde pela API da IA. | Preencher `ANTHROPIC_API_KEY` no `.env` / na Vercel |
| WhatsApp | Sem `WHATSAPP_TOKEN`, só registra a mensagem e devolve link `wa.me`. | Meta Business + número só para o bot + `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID` |
| Disparo em massa (Campanhas) | **Simulação.** Sem `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` + modelo aprovado, a campanha só é registrada: todos ficam "entregue" e leitura/resposta são ilustrativas (3 de 4 leem, 2 de 4 respondem — igual ao exemplo do protótipo, 4/3/2). Exemplo: "Promoção de fim de mês (exemplo)". | API oficial do WhatsApp Business + número só para o bot + modelos de mensagem aprovados no Meta Business (promoção, lembrete, novidade) + só mandar para quem já falou com a loja e autorizou. O envio respeita o limite de conversas por dia da conta; spam pode bloquear o número. |
| Meta Ads (API de Conversões) | **Simulação.** Sem `META_CAPI_ACCESS_TOKEN` + `META_PIXEL_ID` + conexão no CRM, os eventos só são registrados no banco como "simulado" e a Meta não recebe nada. O token salvo no CRM nunca é devolvido pela API (só `token_set`). Exemplos: Mariana (venda R$ 150 vinda de anúncio) e Paulo (só orçamento). | Conta no Meta Business autorizada + Pixel/conjunto de dados no Gerenciador de Eventos + gerar o token da API de Conversões e preencher `META_CAPI_ACCESS_TOKEN` e `META_PIXEL_ID` no `.env` / na Vercel + conectar no CRM → Conectar Meta Ads. Cada lojista conecta a própria conta de anúncios. |
| Mercado Pago / Pix | Sem `MERCADOPAGO_ACCESS_TOKEN`, só registra. | Conta no Mercado Pago → Suas integrações → Access Token de produção |
| Áudio | O simulador aceita texto; no WhatsApp real, o áudio chega pelo webhook e precisa de transcrição no servidor. | Serviço de transcrição (API da IA) ligado no webhook |
| Imagem | O bot usa a descrição da imagem; a leitura de imagem de verdade depende da API de visão da IA. | Chave da IA com visão + envio da imagem no webhook |

## O que FALTA antes de vender para lojistas

1. **Login real com senha (dono x lojista).** O pacote vem com seleção de área
   para demonstração, igual ao protótipo. Antes de entregar a lojistas, é
   preciso: hash de senha (`password_hash` já existe na tabela `users`),
   sessão/token, e bloqueio no servidor para o lojista só ver os dados dele.
   Sem isso, qualquer lojista poderia ver os dados do dono e dos outros.
2. **Banco de produção.** O SQLite local (`server/dados.db`) não sobrevive
   bem na Vercel (o disco é efêmero). Usar Vercel Postgres, Neon ou Supabase
   e migrar o esquema de `server/db.js`.
3. **Domínio** (`dkinteligencia.com.br`) no Registro.br, ligado na Vercel.
4. **Teste com 1 lojista piloto** antes de vender para os outros.
5. **Revisão da interface** — este pacote reconstrói as telas; confira cada
   fluxo (vendas, simulador, CRM, fichas, Workshop) antes de apresentar.

## O que NÃO fazer

- Não usar o número pessoal no bot (risco de bloqueio).
- Não colar chaves/senhas no chat, no GitHub ou em foto — só nas Variáveis de
  ambiente da Vercel.
- Não vender como "o mesmo protótipo" — este pacote é uma reconstrução; o
  código original do protótipo não foi exportado (ver README).

# DK Inteligência Artificial — Pacote de código (reconstrução)

**Leia isto primeiro — honestidade sobre o que é este pacote:**

O protótipo `prototipo-bot-whatsapp` (versão live **v17**, 05/12/2026) foi construído
dentro do Muse como artefato **web_fullstack**. Verificado em 05/12/2026 às 23h52:

- `artifact.status` → v17 live, nenhum build rodando, não compartilhado.
- `artifact.export` → **falhou**: *"not a web_static artifact (build format
  'bun-space-manifest-v1'); its behavior lives outside the page, so it cannot be
  exported to one .html file."*

Ou seja: **não existe um botão que exporte o código-fonte original do protótipo.**
O código original não está acessível para download, e nenhum arquivo aqui finge
que é o original.

**O que este pacote É:** uma reconstrução completa e executável do produto,
escrita a partir da especificação real do protótipo — as 60+ ações publicadas
pelo protótipo (ver `docs/FEATURES.md`, com o mapa ação → rota da API), o modelo
de dados, as regras de negócio (preço em duas fases, follow-up separado por bot,
catálogo filtrado por local do piercing, fichas com Sim/Não + assinatura +
biometria, lembrete automático ao dono a cada 15 min, Financeiro, separação
dono/lojista, modo Workshop) e o comportamento verificado em cada versão
(v8–v17). Quem instalar este pacote tem um sistema funcionando, não um esqueleto
vazio — mas a interface e o código são novos, escritos aqui, e precisam de
revisão/teste antes de vender para lojistas.

**Atualização 06/12/2026 — Disparo em massa / Campanhas:** o protótipo ganhou
a área "Disparo em massa / Campanhas" no CRM do lojista (API oficial do
WhatsApp Business — Meta), e este pacote foi atualizado junto: serviço
`server/services/broadcast.js`, tabelas `broadcast_campaigns` e
`broadcast_recipients`, rotas `/api/broadcasts*` e a aba "disparo" no CRM,
com o exemplo "Promoção de fim de mês (exemplo)" — 4 receberam, 3 leram,
2 responderam. **No pacote o disparo é simulado** — sem o WhatsApp oficial
configurado e sem modelo de mensagem aprovado pela Meta, ninguém recebe de
verdade; ver "Disparo em massa" em `docs/LIMITES.md`.

**Atualização 06/12/2026 — Conectar Meta Ads:** o protótipo ganhou a área
"Conectar Meta Ads" no CRM do lojista (API de Conversões da Meta), e este
pacote foi atualizado junto: serviço `server/services/metaAds.js`, tabelas
`meta_ads_config` e `meta_ads_events`, rotas `/api/meta-ads*` e a aba
"meta-ads" no CRM, com os exemplos Mariana (venda de R$ 150 vinda de
anúncio) e Paulo (só orçamento). **No pacote a conexão é simulada** — sem o
token real da Meta, os eventos só são registrados; ver "Meta Ads" em
`docs/LIMITES.md`.

**O que este pacote NÃO é:** o código original do protótipo, nem uma cópia
byte a byte dele. Não suba achando que é o mesmo arquivo que estava no Muse.

## Estrutura

```
pacote-dk/
├── README.md                  ← este arquivo
├── package.json               ← scripts: dev, build, start
├── vercel.json                ← deploy na Vercel (plano grátis Hobby)
├── .env.example               ← variáveis que precisam ser preenchidas
├── .gitignore
├── server/                    ← Node + Express + SQLite nativo (node:sqlite, Node 22+)
│   ├── package.json
│   ├── index.js               ← servidor, rotas da API, webhooks
│   ├── db.js                  ← esquema do banco (todas as tabelas)
│   └── services/
│       ├── ai.js              ← chamada à IA (Muse) + fallback por regras
│       ├── whatsapp.js        ← API oficial do WhatsApp (Meta) — ligar de verdade
│       ├── broadcast.js       ← Disparo em massa / Campanhas — simulação sem WhatsApp oficial
│       ├── mercadopago.js     ← Mercado Pago — ligar de verdade
│       ├── metaAds.js         ← Meta Ads / API de Conversões — simulação sem token real
│       └── reminders.js       ← lembrete automático ao dono (15 min)
├── client/                    ← React + Vite (página de vendas, simulador, CRM,
│   │                            painel do dono, fichas, Workshop)
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── api.js
│       ├── App.jsx
│       └── styles.css
└── docs/
    ├── FEATURES.md            ← mapa: cada ação do protótipo → rota neste pacote
    └── LIMITES.md             ← o que é real, o que é simulado, o que falta
```

## Como subir no GitHub (do computador — no celular é muito difícil)

O Derick está no GitHub pelo celular, na tela de "Configuração rápida /
uploading an existing file". Subir ~25 arquivos um por um no celular não é
viável. O caminho prático:

1. Baixe o arquivo **`pacote-dk.zip`** (ao lado desta pasta) no computador.
2. Descompacte. Vai aparecer a pasta `pacote-dk`.
3. No GitHub, abra o repositório `estudiodericktattoo-pixel/dk-inteligência-artificial`.
4. Clique em **Add file → Upload files** (ou no link "uploading an existing file").
5. Arraste **o conteúdo da pasta `pacote-dk`** (os arquivos e pastas de dentro
   dela, não a pasta em si) para dentro da página do GitHub.
6. Clique em **Commit changes**.
7. O README deste pacote vira a capa do repositório.

> Atenção ao nome do repositório: ele foi criado como `dk-inteligência-artificial`
> (com acento). Funciona, mas acento em nome de repositório pode dar dor de cabeça
> em endereço e em ferramentas. Se quiser, renomeie para `dk-inteligencia-artificial`
> (sem acento) em Settings → General → Repository name. Não é obrigatório.

## Como importar na Vercel (plano grátis Hobby, US$ 0)

1. Na Vercel: **Add New → Project → Import Git Repository**.
2. Escolha `estudiodericktattoo-pixel/dk-inteligência-artificial` (ou o nome novo,
   sem acento).
3. **Não escolha o Pro (US$ 20).** Fique no Hobby.
4. Em **Environment Variables**, preencha as variáveis do `.env.example`
   (banco, Mercado Pago, WhatsApp, IA, Meta Ads) — sem elas o site abre, mas pagamento,
   WhatsApp, IA e Meta Ads ficam no modo de demonstração.
5. **Deploy.** A Vercel dá um endereço provisório, tipo
   `dk-inteligencia-artificial.vercel.app`.
6. Teste: vendas, simulador, CRM, Financeiro, fichas e Workshop.

## Rodar no computador (desenvolvimento)

```bash
npm install          # instala server + client
npm run dev          # server na porta 3001, client na porta 5173
```

Banco: SQLite, arquivo `server/dados.db` (criado sozinho na primeira vez).
Em produção na Vercel, troque pelo banco da Vercel (Vercel Postgres ou
Neon/Supabase — ver `docs/LIMITES.md`).

## Preço do produto (já configurado)

- R$ 97/mês nos 3 primeiros meses, depois R$ 197/mês.
- 7 dias grátis. Bot extra opcional (valor editável em Configurar).
- Editável em `server/db.js` (tabela `settings`) e no CRM → Configurar.

## O que ainda falta para vender de verdade

1. Ligar o Mercado Pago de verdade (chave no `.env` / na Vercel).
2. Ligar o WhatsApp oficial via Meta Business, com número só para o bot.
3. Ligar a IA de verdade (chave da API) — sem ela, o bot responde por regras.
4. Ligar o Meta Ads de verdade: token da API de Conversões
   (`META_CAPI_ACCESS_TOKEN`) + Pixel/conjunto de dados real (`META_PIXEL_ID`)
   + conta do Meta Business autorizada. Sem isso, os eventos do "Conectar
   Meta Ads" ficam como simulação e a Meta não recebe nada (ver `docs/LIMITES.md`).
5. Ligar o Disparo em massa de verdade: WhatsApp oficial (item 2) + modelos
   de mensagem aprovados no Meta Business (promoção, lembrete, novidade).
   Sem isso, as campanhas só são registradas como simulação e ninguém recebe
   de verdade (ver `docs/LIMITES.md`).
6. Login real com senha (dono x lojista) — hoje o pacote vem com seleção de
   área para demonstração e bloqueio simples; o login com senha e bloqueio no
   servidor precisa ser ativado antes de entregar a lojistas (ver `docs/LIMITES.md`).
7. Banco de dados de produção (não usar o SQLite local na Vercel).
8. Domínio (ex.: `dkinteligencia.com.br`) no Registro.br.
9. Teste com 1 lojista piloto antes de vender para os outros.

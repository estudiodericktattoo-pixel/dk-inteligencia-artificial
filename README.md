# DK — Pacote de código (reconstrução v3, protótipo v33)

**Leia isto primeiro — honestidade sobre o que é este pacote:**

O protótipo `prototipo-bot-whatsapp` foi construído dentro do Muse como
artefato **web_fullstack**. Não existe um botão que exporte o código-fonte
original do protótipo. O código original não está acessível para download,
e nenhum arquivo aqui finge que é o original.

**O que este pacote É:** uma reconstrução completa e executável do produto,
escrita a partir da especificação real do protótipo atual — as ações
publicadas por ele (ver `docs/FEATURES.md`, com o mapa ação → rota da API),
o modelo de dados, as regras de negócio e o comportamento verificado em
cada versão. Quem instalar este pacote tem um sistema funcionando, não um
esqueleto vazio — mas a interface e o código são novos, escritos aqui, e
precisam de revisão/teste antes de vender para lojistas.

**Versão 3.0 — 06/12/2026 (protótipo v33):** reconstrução exata do
protótipo atual, sem mudanças de produto:

- Nome só **DK** (não "DK Ink"). Cor principal roxa **#7c3aed**, branco e
  tons claros.
- Página inicial curta no jeito da Atendrix, sem seleção de categorias.
- **Login real com senha e token no servidor**, uma conta principal só,
  "Esqueci a senha" com código de 6 números, saída "Travou fora da conta?"
  (digitar APAGAR — só protótipo) e Minha conta com trocar senha e
  cancelar/excluir conta.
- **Menu simplificado:** a tela inicial mostra só 6 áreas grandes e claras
  — Visão geral, Robô do WhatsApp, Falta responder, Agenda, Clientes e
  Dinheiro — sem grupos nem submenus. Todo o resto (Produtos, Fotos,
  Fichas, Equipe, Cobrança, Disparo, Arte com IA, Automações, Bot Técnico,
  Anúncios, Ajustes) fica atrás de um único botão "Mais ferramentas",
  fechado por padrão.
- Navegação interna por **janelas**: cada área abre sua própria janela em
  tela cheia (Voltar / X / Esc). Sem menu lateral, sem cartões soltos.
- **Área do dono (DK) — de volta, separada do CRM do lojista, só para o
  dono:** lista de lojistas com perfil, plano (teste/ativo/cancelado, com
  mensalidade por fase: R$ 97 nos 3 primeiros meses, depois R$ 197) e
  robôs liberados. Em cada cartão o dono atualiza o perfil do lojista
  (nome da loja, responsável, contato, plano, robôs liberados — salva na
  hora e reflete no CRM dele), cria/bloqueia o acesso e redefine a senha
  (o acesso só é criado depois da compra/mensalidade confirmada, sem
  cadastro livre) e ativa robôs para ele — inclusive robô extra, com nome,
  WhatsApp, finalidade, prompt e módulos; ativar o extra aumenta sozinho
  a quantidade de robôs liberados dele. O lojista não vê a aba do dono,
  não recebe dado do dono nem de outro lojista (bloqueio no servidor), vê
  só os robôs liberados, com o selo "Robôs liberados pela DK pra você:
  X de Y", e não consegue criar robô além do limite — o extra é ativado
  pelo dono.
- Dashboard com resumo financeiro, agendamentos do dia, clientes, vendas,
  indicadores e clientes que faltam responder piscando.
- Atendimento: IA Comercial, **Bot Técnico como módulo próprio**, Robô
  cria imagem (arte com IA como base para o tatuador), Sem resposta e
  follow-up separado por bot.
- **Agendamento Inteligente**: IA agenda, confirmação 48h antes, lembrete
  2h antes, confirmar/remarcar/cancelar interpretados (botões e texto),
  6 status, histórico por agendamento, automação no servidor a cada 15 min
  sem duplicar. Central de Automações com liga/desliga por recurso e textos
  editáveis.
- Comercial (clientes, leads, funil, orçamentos, pedidos, disparo em
  massa), Financeiro (receitas, despesas, lucro, relatórios), Gestão
  (produtos com estoque, profissionais, fichas de anamnese e de menor
  completas), Configurações (integrações, personalização, usuários, IAs,
  Meta Ads, pagamento).
- Catálogo com fotos, preço, **desconto em %**, categoria (separado por
  categorias) e estoque. Bot com vários bots editáveis, Iniciar/Pausar/
  Parar, áudio e leitura de imagem.
- **Dois recursos da versão anterior não existem mais nesta versão** (nem
  no menu, nem no servidor, nem nas telas): o modo de apresentação para
  eventos e o módulo de sugestões automáticas do bot. O pacote foi
  verificado com busca por esses termos: zero ocorrências.

**O que este pacote NÃO é:** o código original do protótipo, nem uma cópia
byte a byte dele. Não suba achando que é o mesmo arquivo que estava no Muse.

## Estrutura

```
pacote-dk-v3/
├── README.md                  ← este arquivo
├── package.json               ← scripts: dev, build, start
├── vercel.json                ← deploy na Vercel (plano grátis Hobby) — site estático
├── .env.example               ← variáveis que precisam ser preenchidas
├── .gitignore
├── server/                    ← Node + Express + SQLite nativo (node:sqlite, Node 22+)
│   ├── package.json
│   ├── index.js               ← servidor, rotas da API, login real, Área do dono, webhooks
│   ├── db.js                  ← esquema do banco (todas as tabelas)
│   └── services/
│       ├── ai.js              ← chamada à IA (Muse) + fallback por regras
│       ├── tattooArt.js       ← arte com IA (DALL-E com chave; esboço-base sem ela)
│       ├── scheduling.js      ← agendamento inteligente (48h/2h, servidor, 15 min, sem duplicar)
│       ├── whatsapp.js        ← API oficial do WhatsApp (Meta) — ligar de verdade
│       ├── broadcast.js       ← Disparo em massa / Campanhas — simulação sem WhatsApp oficial
│       ├── mercadopago.js     ← Mercado Pago — ligar de verdade
│       ├── metaAds.js         ← Meta Ads / API de Conversões — simulação sem token real
│       └── reminders.js       ← lembrete automático ao dono (15 min)
├── client/                    ← React + Vite (página de vendas, simulador, painel por janelas, fichas, Área do dono)
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── api.js             ← cliente da API (token, VITE_API_URL)
│       ├── App.jsx            ← telas: vendas, simulador, login, módulos, janelas, Área do dono
│       └── styles.css         ← tema roxo #7c3aed
└── docs/
    ├── FEATURES.md            ← mapa: cada ação do protótipo → rota neste pacote
    └── LIMITES.md             ← o que é real, o que é simulado, o que falta — LEIA
```

## Como subir no GitHub (do computador — no celular é muito difícil)

1. Baixe o arquivo **`pacote-dk-v3.zip`** no computador.
2. Descompacte. Vai aparecer a pasta `pacote-dk-v3`.
3. No GitHub, abra o repositório `estudiodericktattoo-pixel/dk-inteligencia-artificial`.
4. Entre na pasta **`pacote-dk/`** que já existe lá dentro e **substitua o
   conteúdo dela pelo conteúdo da pasta `pacote-dk-v3`** (ou, se preferir
   manter a v2.1 guardada, suba a pasta `pacote-dk-v3/` inteira como pasta
   nova e mude o Root Directory na Vercel para `pacote-dk-v3`).
5. Clique em **Add file → Upload files**, arraste os arquivos e confirme
   a substituição quando o GitHub perguntar.
6. Clique em **Commit changes**.
7. A Vercel redeploya sozinha quando o commit entra no GitHub. Não precisa
   mexer na Vercel — **desde que o Root Directory continue apontando para
   a pasta que você subiu**.

> Atenção ao nome do repositório: ele foi criado como `dk-inteligência-artificial`
> (com acento). Funciona, mas acento em nome de repositório pode dar dor de cabeça
> em endereço e em ferramentas. Se quiser, renomeie para `dk-inteligencia-artificial`
> (sem acento) em Settings → General → Repository name. Não é obrigatório.

## Como importar na Vercel (plano grátis Hobby, US$ 0)

1. Na Vercel: **Add New → Project → Import Git Repository**.
2. Escolha `estudiodericktattoo-pixel/dk-inteligencia-artificial` (ou o nome novo,
   sem acento).
3. **Não escolha o Pro (US$ 20).** Fique no Hobby.
4. **Root Directory: `pacote-dk`** (ou `pacote-dk-v3`, se você subiu a pasta
   nova — o importante é apontar para a pasta que tem o `vercel.json`).
5. Em **Environment Variables**, preencha as variáveis do `.env.example`
   (banco, Mercado Pago, WhatsApp, IA, Meta Ads) — sem elas o site abre, mas
   pagamento, WhatsApp, IA e Meta Ads ficam no modo de demonstração.
6. **Deploy.** A Vercel dá um endereço provisório, tipo
   `dk-inteligencia-artificial.vercel.app`.

**LEIA `docs/LIMITES.md`, item "Vercel", antes de lançar:** o deploy da
Vercel publica o site estático (página de vendas + simulador em demonstração).
Login, painel por janelas, agenda, financeiro, fichas e automações precisam
do servidor Node rodando em outro hospedeiro (Render, Railway ou VPS), com
banco de produção, apontando o site para ele com `VITE_API_URL`.

## Rodar no computador (desenvolvimento)

```bash
npm run install:all   # instala server + client
npm run dev           # server na porta 3001, client na porta 5173
```

Banco: SQLite, arquivo `server/dados.db` (criado sozinho na primeira vez).
Em produção, troque pelo banco da Vercel (Vercel Postgres ou
Neon/Supabase — ver `docs/LIMITES.md`).

Primeiro uso: na tela de login, crie a **conta principal** (nome, e-mail e
senha) — esta é a conta do **dono (DK)**. Depois dela, só entra quem tem
e-mail e senha. O acesso de lojista é criado pelo dono na **Área do dono**,
depois da compra confirmada — não há cadastro livre. Se esquecer a senha
e o código não chegar por e-mail, use "Travou fora da conta?" na tela de
login e digite **APAGAR** (só no protótipo).

## Preço do produto (já configurado)

- R$ 97/mês nos 3 primeiros meses, depois R$ 197/mês.
- 7 dias grátis. Bot extra opcional: **+R$ 47/mês** (valor do protótipo
  atual — ver a divergência em `docs/LIMITES.md`).
- Editável em Ajustes (o preço do plano do lojista é editado pelo dono na
  Área do dono, no cartão do lojista).

## O que ainda falta para vender de verdade

1. Ligar o Mercado Pago de verdade (chave no `.env` / na Vercel) e ligar o
   webhook de confirmação à criação de acesso — hoje a confirmação de
   compra é marcada à mão pelo dono na Área do dono.
2. Ligar o WhatsApp oficial via Meta Business, com número só para o bot.
3. Ligar a IA de verdade (chave da API) — sem ela, o bot responde por regras.
4. Ligar o Meta Ads de verdade: token da API de Conversões
   (`META_CAPI_ACCESS_TOKEN`) + Pixel real (`META_PIXEL_ID`).
5. Ligar o Disparo em massa de verdade: WhatsApp oficial + modelos de
   mensagem aprovados no Meta Business.
6. Ligar o envio de e-mail de verdade para o código de "Esqueci a senha".
7. Banco de dados de produção (não usar o SQLite local na Vercel) — e
   migrar as configurações que hoje são globais (preço, Pix, Meta Ads,
   automações) para uma tabela por lojista (ver `docs/LIMITES.md`).
8. Servidor online (Render/Railway/VPS) + `VITE_API_URL`.
9. Domínio (ex.: `dkinteligencia.com.br`) no Registro.br.
10. Teste com 1 lojista piloto antes de vender para os outros.

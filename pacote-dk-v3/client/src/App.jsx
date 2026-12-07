// DK — plataforma de gestão, atendimento e IA para tatuadores (v3, protótipo v33)
// Só "DK" (não "DK Ink"). Cor principal roxa #7c3aed, branco e tons claros.
// Navegação interna por JANELAS: tela de módulos -> janela em tela cheia
// (Voltar / X / Esc). Sem menu lateral, sem cartões soltos.
// Página inicial: só 6 áreas grandes e claras; o resto fica em
// "Mais ferramentas" (fechado por padrão). Página inicial curta, no jeito
// da Atendrix, sem seleção de categorias.
// Área do dono (DK) é tela separada, só para role 'dono'.
// NÃO EXISTEM aqui: modo de apresentação para eventos nem o módulo que
// o módulo de sugestões automáticas do bot (removido do protótipo v33).
import React, { useEffect, useState, useRef } from 'react';
import { api } from './api.js';

const BRL = (v) => `R$ ${Number(v || 0).toFixed(2)}`;
const finalPrice = (p) => {
  const price = Number(p.price || 0);
  const d = Math.min(100, Math.max(0, Number(p.discount_percent || 0)));
  return price * (1 - d / 100);
};
const CONFIRM_LABELS = {
  aguardando: 'Aguardando confirmação', confirmado: 'Confirmado',
  remarcacao: 'Remarcação solicitada', cancelado: 'Cancelado',
  realizado: 'Realizado', nao_compareceu: 'Não compareceu',
};

// Menu simplificado (protótipo v33): a tela inicial mostra SÓ 6 áreas
// grandes e claras, sem grupos nem submenus. Todo o resto fica escondido
// atrás do botão "Mais ferramentas", fechado por padrão.
const MAIN_SECTIONS = [
  { key: 'dashboard', name: 'Visão geral', hint: 'Resumo, agenda de hoje, vendas e pendentes' },
  { key: 'ia-comercial', name: 'Robô do WhatsApp', hint: 'Atendente comercial, bots e vendas' },
  { key: 'sem-resposta', name: 'Falta responder', hint: 'Quem falta responder, piscando' },
  { key: 'agenda', name: 'Agenda', hint: 'Agendamentos, confirmação 48h e lembrete 2h' },
  { key: 'funil', name: 'Clientes', hint: 'Clientes, leads, orçamentos e pedidos' },
  { key: 'financeiro', name: 'Dinheiro', hint: 'Receitas, despesas, lucro e relatórios' },
];
const MORE_SECTIONS = [
  { key: 'produtos', name: 'Produtos', hint: 'Catálogo com preço, desconto e estoque' },
  { key: 'fotos', name: 'Fotos', hint: 'Portfólio e fotos do catálogo' },
  { key: 'anamnese', name: 'Fichas', hint: 'Ficha de anamnese e de menor de idade' },
  { key: 'menor', name: 'Ficha de menor de idade', hint: 'Autorização do responsável' },
  { key: 'profissionais', name: 'Equipe', hint: 'Profissionais e quem atende cada horário' },
  { key: 'cobranca', name: 'Cobrança', hint: 'Cobranças e Pix' },
  { key: 'disparo', name: 'Disparo', hint: 'Disparo em massa / campanhas' },
  { key: 'robo-cria-imagem', name: 'Arte com IA', hint: 'Arte com IA como base para o tatuador' },
  { key: 'automacoes', name: 'Automações', hint: 'Central de Automações: liga/desliga e textos' },
  { key: 'bot-tecnico', name: 'Bot Técnico', hint: 'Tira dúvidas técnicas de tatuagem' },
  { key: 'meta-ads', name: 'Anúncios', hint: 'Conectar Meta Ads: Pixel e API de Conversões (simulado)' },
  { key: 'ajustes', name: 'Ajustes', hint: 'Preço, pagamento, lembretes e Minha conta' },
];
const SECTION_META = {};
[...MAIN_SECTIONS, ...MORE_SECTIONS].forEach(s => { SECTION_META[s.key] = s; });

export default function App() {
  const [auth, setAuth] = useState({ has_owner: false, user: null });
  const [tab, setTab] = useState('vendas'); // vendas | simulador | entrar
  const [data, setData] = useState(null);
  const [fin, setFin] = useState(null);
  const [win, setWin] = useState(null); // chave da janela aberta, ou null = tela de módulos
  const [apiDown, setApiDown] = useState(false);

  const load = async () => {
    const st = await api.authState();
    if (st && !st.error) setAuth(st);
    const d = await api.overview();
    if (d && d.error === 'api-indisponivel') { setApiDown(true); return; }
    setApiDown(false);
    setData(d);
    const f = await api.financialSummary();
    if (f && !f.error) setFin(f);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!win) return;
    const onKey = (e) => { if (e.key === 'Escape') setWin(null); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [win]);

  const logged = !!auth.user;
  const isOwner = auth.user?.role === 'dono';
  const pending = (data?.pending || []).length;
  const settings = data?.settings || { promo_price: 97, regular_price: 197, promo_months: 3, extra_bot_price: 47, trial_days: 7 };

  const logout = async () => { await api.logout(); api.setToken(null); setAuth({ ...auth, user: null }); setData(null); setWin(null); setTab('vendas'); };

  return (
    <div>
      <header className="topbar">
        <div className="brand"><span className="logo">DK</span> DK <span className="brand-sub">Inteligência Artificial</span></div>
        <div className="topnav">
          {!logged && <>
            <button className={tab === 'vendas' ? 'active' : ''} onClick={() => setTab('vendas')}>Página de vendas</button>
            <button className={tab === 'simulador' ? 'active' : ''} onClick={() => setTab('simulador')}>Simulador do bot</button>
            <button className="cta-small" onClick={() => setTab('entrar')}>Entrar</button>
          </>}
          {logged && isOwner && <>
            <span className="small">Olá, {auth.user.name} (DK)</span>
            <button onClick={() => { setWin(null); }}>Área do dono</button>
            <button onClick={logout}>Sair</button>
          </>}
          {logged && !isOwner && <>
            <span className="small">Olá, {auth.user.name}</span>
            <button onClick={() => { setWin(null); }}>Meu painel</button>
            <button onClick={logout}>Sair</button>
          </>}
        </div>
      </header>

      {apiDown && <div className="alert">Servidor da DK não conectado neste endereço. A página pública funciona, mas login, painel e agendamento precisam do servidor rodando (ver README).</div>}

      {!logged && tab === 'vendas' && <Sales settings={settings} onStart={() => setTab('simulador')} onLogin={() => setTab('entrar')} />}
      {!logged && tab === 'simulador' && <Simulator bots={data?.bots || []} />}
      {!logged && tab === 'entrar' && <AuthScreen auth={auth} onLogged={load} />}

      {logged && isOwner && <OwnerPanel />}
      {logged && !isOwner && !win && data && <ModulesScreen data={data} pending={pending} onOpen={setWin} />}
      {logged && win && data && (
        <div className="window" role="dialog" aria-modal="true">
          <div className="window-bar">
            <button className="back" onClick={() => setWin(null)}>← Voltar</button>
            <div className="window-title">
              <strong>{SECTION_META[win]?.name}</strong>
              <span className="small">{SECTION_META[win]?.hint}</span>
            </div>
            {win === 'sem-resposta' && pending > 0 && <span className="badge blink">{pending} sem resposta</span>}
            <button className="close" onClick={() => setWin(null)} aria-label="Fechar">✕</button>
          </div>
          <div className="window-body">
            <SectionView section={win} data={data} fin={fin} reload={load} onOpen={setWin} />
          </div>
        </div>
      )}
      <footer>DK Inteligência Artificial · Falado: Deca · Escrito: DK · Cor: roxo</footer>
    </div>
  );
}

// ---------- página de vendas (curta, no jeito da Atendrix) ----------
function Sales({ settings, onStart, onLogin }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const subscribe = async () => {
    if (!email.includes('@')) { setMsg('Digite um e-mail válido.'); return; }
    const r = await api.subscribe({ email });
    setMsg(r.ok === false && r.simulated
      ? 'Checkout simulado neste pacote — sem Mercado Pago configurado, nenhuma cobrança real foi feita. O acesso é liberado depois da compra confirmada.'
      : 'Assinatura registrada (simulação). O acesso é liberado depois da compra confirmada — sem cadastro livre.');
  };
  return (
    <main>
      <section className="hero">
        <h1>Não perca cliente no WhatsApp: a DK responde em segundos.</h1>
        <p>Ela atende 24h no seu número: tira dúvidas, agenda, cobra e passa para você quando precisa de gente — sem perder o histórico. Tudo em um painel só.</p>
        <p className="small">✓ Sem cartão de crédito · ✓ Pronto em minutos · ✓ Cancele quando quiser</p>
        <div className="chat-demo">
          <div className="msg bot">Oi! Vocês atendem hoje? 😊</div>
          <div className="msg bot">Olá! Sim, temos horário hoje às 16h. Posso agendar para você?</div>
          <div className="msg voce">Pode sim!</div>
          <div className="small">🤖 Respondido pela IA · Responde na hora, 24h por dia</div>
        </div>
        <div className="strip"><span>24/7</span> a IA responde na hora, todo dia <span>·</span> <span>1 painel</span> tudo junto <span>·</span> <span>Pix</span> na hora de fechar <span>·</span> <span>7 dias</span> grátis, sem cartão</div>
        <div className="cards6">
          <div className="mini"><strong>IA que responde sozinha</strong><span>Atende 24h com tom humano, em português.</span></div>
          <div className="mini"><strong>IA que vende</strong><span>Fecha o pedido e gera o Pix.</span></div>
          <div className="mini"><strong>Agendamento inteligente</strong><span>Agenda, confirma 48h antes e lembra 2h antes.</span></div>
          <div className="mini"><strong>CRM completo</strong><span>Clientes, funil, pedidos e fichas.</span></div>
          <div className="mini"><strong>Sem resposta, piscando</strong><span>O painel avisa quem você ainda não respondeu.</span></div>
          <div className="mini"><strong>Disparo em massa</strong><span>Mande promoção para a sua base de uma vez.</span></div>
        </div>
        <h2>No ar em 3 passos</h2>
        <ol className="steps">
          <li><strong>1. Crie sua conta</strong> — comece o teste grátis de 7 dias, sem cartão.</li>
          <li><strong>2. Conecte o WhatsApp</strong> — pela API oficial da Meta, no seu número.</li>
          <li><strong>3. Atenda com IA</strong> — o bot responde e você assume quando quiser.</li>
        </ol>
        <div className="price">
          <div><strong>R$ {settings.promo_price}/mês</strong><span> nos {settings.promo_months} primeiros meses</span></div>
          <div>Depois: <strong>R$ {settings.regular_price}/mês</strong> · 7 dias grátis · Bot extra opcional (+R$ {settings.extra_bot_price}/mês) · Suporte 100% disponível</div>
        </div>
        <div className="row">
          <input placeholder="Seu e-mail para começar o teste" value={email} onChange={e => setEmail(e.target.value)} />
          <button className="cta" onClick={subscribe}>Começar 7 dias grátis</button>
        </div>
        {msg && <p className="small">{msg}</p>}
        <p className="small">O acesso é liberado depois da compra confirmada — sem cadastro livre. Já tem conta? <button className="link" onClick={onLogin}>Entrar</button></p>
        <button className="cta" onClick={onStart}>Testar o bot agora</button>
      </section>
    </main>
  );
}

// ---------- simulador do bot ----------
function Simulator({ bots }) {
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Oi! Aqui é a DK. Me conta o que você quer — tatuagem, piercing, estética, loja, mecânico ou empresa — que eu já te atendo.' }]);
  const [text, setText] = useState('');
  const [area, setArea] = useState(null);
  const [botId, setBotId] = useState('');
  const send = async () => {
    if (!text.trim()) return;
    const userText = text; setText('');
    setMsgs(m => [...m, { from: 'voce', text: userText }]);
    const out = await api.botReply({ text: userText, bot_id: botId || null, area });
    if (out.error) { setMsgs(m => [...m, { from: 'bot', text: 'Servidor da DK não conectado agora. Tente de novo quando o servidor estiver no ar.' }]); return; }
    if (out.area) setArea(out.area);
    let reply = out.reply || 'Não consegui responder agora. Tenta de novo?';
    if (out.products && out.products.length) {
      reply += '\n' + out.products.map(p => `• ${p.name} — ${p.discount > 0 ? `de R$ ${Number(p.price).toFixed(2)} por R$ ${Number(p.final).toFixed(2)}` : `R$ ${Number(p.price).toFixed(2)}`}`).join('\n');
    }
    setMsgs(m => [...m, { from: 'bot', text: reply, area: out.area, art: out.generated_art || null }]);
  };
  const createArt = async () => {
    const idea = prompt('Descreva a arte que o cliente quer (ex.: leão em traço fino no antebraço):');
    if (!idea) return;
    setMsgs(m => [...m, { from: 'voce', text: `Cria a arte pra mim: ${idea}` }]);
    const out = await api.botReply({ text: `Cria a arte pra mim: ${idea}`, bot_id: botId || null, area });
    setMsgs(m => [...m, { from: 'bot', text: out.reply || 'Arte criada — é só uma base para o tatuador adaptar depois.', art: out.generated_art || null }]);
  };
  return (
    <section className="card">
      <h2>Simulador do bot</h2>
      <p className="small">O bot também escuta áudio e lê imagem no WhatsApp de verdade.</p>
      <label>Bot:
        <select value={botId} onChange={e => setBotId(e.target.value)}>
          <option value="">Bot principal (geral)</option>
          {bots.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <div className="chat">
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.from}`}>
            {m.area && <span className="areabadge">{m.area}</span>} {m.text}
            {m.art && m.art.image_url && <div><img src={m.art.image_url} alt="Arte gerada pela IA — base para o tatuador" style={{ maxWidth: '100%', borderRadius: 10, marginTop: 8 }} /><div className="small">Arte gerada por IA — só uma base para o tatuador adaptar e finalizar.</div></div>}
          </div>
        ))}
      </div>
      <div className="row">
        <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Escreva aqui..." />
        <button className="cta" onClick={send}>Enviar</button>
      </div>
      <button onClick={createArt}>Criar a arte com IA</button>
      <p className="small">Dica: escreva “quero trágus” e veja o bot mandar só as joias de trágus, nunca as de boca.</p>
    </section>
  );
}

// ---------- login / criar conta / esqueci a senha ----------
function AuthScreen({ auth, onLogged }) {
  const [mode, setMode] = useState(auth.has_owner ? 'login' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPass, setNewPass] = useState('');
  const [msg, setMsg] = useState('');
  const [showResetAccount, setShowResetAccount] = useState(false);
  const [apagar, setApagar] = useState('');

  const done = async (r) => {
    if (r && r.token) { api.setToken(r.token); setMsg('Entrou!'); await onLogged(); }
    else setMsg(r?.error || 'Não foi possível entrar.');
  };
  const doLogin = async () => done(await api.login({ email, password }));
  const doRegister = async () => done(await api.registerOwner({ name, email, password }));
  const doForgot = async () => {
    const r = await api.requestPasswordReset({ email });
    setMsg('Código gerado. Atenção: o envio por e-mail depende de um provedor configurado — se o código não chegar, use "Travou fora da conta?" abaixo.');
    setMode('reset-code');
  };
  const doResetCode = async () => done(await api.resetPasswordWithCode({ email, code, new_password: newPass }));
  const doResetAccount = async () => {
    const r = await api.resetMainAccount({ confirm: apagar });
    if (r && r.deleted) { setMsg('Conta apagada. Agora crie uma conta nova.'); setMode('register'); setShowResetAccount(false); await onLogged(); }
    else setMsg(r?.error || 'Não foi possível apagar a conta.');
  };

  return (
    <section className="card auth">
      <h2>{mode === 'register' ? 'Criar a conta principal' : mode === 'forgot' ? 'Esqueci minha senha' : mode === 'reset-code' ? 'Digite o código' : 'Entrar na DK'}</h2>
      {!auth.has_owner && <p className="small">Ainda não existe conta principal. Crie a primeira conta — depois dela, só entra quem tem e-mail e senha.</p>}
      {auth.has_owner && <p className="small">Lojista: entre com o e-mail e a senha liberados pela DK depois da compra confirmada. Sem cadastro livre.</p>}
      {auth.has_owner && mode === 'register' && <p className="small">Já existe uma conta principal. Entre com e-mail e senha.</p>}
      {mode === 'register' && <div className="row"><input placeholder="Seu nome" value={name} onChange={e => setName(e.target.value)} /></div>}
      <div className="row"><input placeholder="E-mail da conta" value={email} onChange={e => setEmail(e.target.value)} /></div>
      {(mode === 'login' || mode === 'register') && <div className="row"><input type="password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} /></div>}
      {mode === 'reset-code' && <>
        <div className="row"><input placeholder="Código de 6 números" value={code} onChange={e => setCode(e.target.value)} /></div>
        <div className="row"><input type="password" placeholder="Senha nova" value={newPass} onChange={e => setNewPass(e.target.value)} /></div>
      </>}
      {mode === 'login' && <button className="cta" onClick={doLogin}>Entrar</button>}
      {mode === 'register' && <button className="cta" onClick={doRegister}>Criar minha conta</button>}
      {mode === 'forgot' && <button className="cta" onClick={doForgot}>Enviar código por e-mail</button>}
      {mode === 'reset-code' && <button className="cta" onClick={doResetCode}>Criar senha nova e entrar</button>}
      <div className="row">
        {mode !== 'login' && auth.has_owner && <button onClick={() => setMode('login')}>Voltar para o login</button>}
        {mode === 'login' && <button onClick={() => setMode('forgot')}>Esqueci minha senha</button>}
        {mode === 'login' && !auth.has_owner && <button onClick={() => setMode('register')}>Criar conta principal</button>}
      </div>
      {msg && <p className="small">{msg}</p>}
      <hr />
      <h3>Travou fora da conta?</h3>
      <p className="small">O código não chegou? Apague a conta atual e comece de novo. <strong>Só no protótipo:</strong> na versão real, apagar sem senha vai exigir confirmação por e-mail.</p>
      {!showResetAccount && <button onClick={() => setShowResetAccount(true)}>Apague a conta atual e comece de novo</button>}
      {showResetAccount && <>
        <div className="row"><input placeholder="Digite APAGAR para confirmar" value={apagar} onChange={e => setApagar(e.target.value)} /></div>
        <button className="danger" onClick={doResetAccount}>Apagar conta e começar de novo</button>
      </>}
    </section>
  );
}

// ---------- tela de módulos (primeira página interna) ----------
// Menu simplificado (protótipo v33): só 6 áreas grandes e claras, sem
// grupos nem submenus. O resto fica em "Mais ferramentas", fechado por padrão.
function ModulesScreen({ data, pending, onOpen }) {
  const [showMore, setShowMore] = useState(false);
  const followupsDue = (data.followups || []).filter(f => f.status === 'aguardando').length;
  const myBots = data.myBots || null;
  const storeName = data.profile?.store_name || data.settings?.store_name || 'DK';
  return (
    <main className="modules">
      <h1>{storeName} — painel de gestão</h1>
      <p className="small">Toque em uma área para abrir. Cada área abre na sua própria janela.</p>
      {myBots && <p className="seal">🤖 Robôs liberados pela DK pra você: {myBots.released} de {myBots.allowed}</p>}
      {pending > 0 && (
        <button className="alert-blink" onClick={() => onOpen('sem-resposta')}>
          {pending} pessoa(s) esperando resposta{ followupsDue > 0 ? ` · ${followupsDue} follow-up(s) pronto(s)` : '' } — toque para ver quem está esperando
        </button>
      )}
      <div className="module-grid">
        {MAIN_SECTIONS.map(s => (
          <button key={s.key} className="module" onClick={() => onOpen(s.key)}>
            <strong>{s.name}</strong>
            <span className="small">{s.hint}</span>
            {s.key === 'sem-resposta' && pending > 0 && <span className="badge blink">{pending}</span>}
          </button>
        ))}
      </div>
      <button className="more-toggle" onClick={() => setShowMore(v => !v)}>
        {showMore ? '▲ Esconder mais ferramentas' : '▼ Mais ferramentas'}
      </button>
      {showMore && (
        <div className="module-grid">
          {MORE_SECTIONS.map(s => (
            <button key={s.key} className="module" onClick={() => onOpen(s.key)}>
              <strong>{s.name}</strong>
              <span className="small">{s.hint}</span>
            </button>
          ))}
        </div>
      )}
      <p className="small">Clientes: {(data.clients || []).length} · Robôs: {(data.bots || []).length} · Produtos: {(data.catalog || []).length}</p>
    </main>
  );
}

// ---------- utilitários de tela ----------
function DeleteBtn({ onDelete, label = '🗑 Excluir' }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="del" onClick={() => setAsk(true)}>{label}</button>;
  return <span className="del-confirm">
    Excluir?
    <button className="danger" onClick={async () => { await onDelete(); setAsk(false); }}>Sim, excluir</button>
    <button onClick={() => setAsk(false)}>Não</button>
  </span>;
}
function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(file);
  });
}
function SignaturePad({ value, onChange }) {
  const ref = useRef(null);
  const drawing = useRef(false);
  const draw = (e) => {
    const c = ref.current; if (!c || !drawing.current) return;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d');
    ctx.lineWidth = 2; ctx.strokeStyle = '#1e1b2e'; ctx.lineCap = 'round';
    const x = (e.clientX ?? (e.touches && e.touches[0].clientX)) - rect.left;
    const y = (e.clientY ?? (e.touches && e.touches[0].clientY)) - rect.top;
    ctx.lineTo(x, y); ctx.stroke();
  };
  const end = () => { drawing.current = false; if (ref.current) onChange(ref.current.toDataURL()); };
  return (
    <div>
      <canvas ref={ref} width={320} height={120} className="sig"
        onMouseDown={(e) => { drawing.current = true; const c = ref.current; const r = c.getBoundingClientRect(); c.getContext('2d').beginPath(); c.getContext('2d').moveTo(e.clientX - r.left, e.clientY - r.top); }}
        onMouseMove={draw} onMouseUp={end} onMouseLeave={end}
        onTouchStart={(e) => { drawing.current = true; }} onTouchMove={draw} onTouchEnd={end} />
      <div className="row"><button onClick={() => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); onChange(''); }}>Limpar assinatura</button></div>
      {value && <p className="small">Assinatura registrada.</p>}
    </div>
  );
}

// ---------- roteador das janelas ----------
function SectionView({ section, data, fin, reload, onOpen }) {
  switch (section) {
    case 'dashboard': return <Dashboard data={data} fin={fin} onOpen={onOpen} />;
    case 'ia-comercial': return <CommercialBot data={data} reload={reload} />;
    case 'bot-tecnico': return <TechBot />;
    case 'robo-cria-imagem': return <CreateArt data={data} reload={reload} />;
    case 'sem-resposta': return <Pending data={data} reload={reload} />;
    case 'agenda': return <Agenda data={data} reload={reload} />;
    case 'automacoes': return <Automations data={data} reload={reload} />;
    case 'funil': return <Funnel data={data} reload={reload} />;
    case 'disparo': return <BroadcastTab broadcasts={data.broadcasts} clients={data.clients} reload={reload} />;
    case 'financeiro': return <Finance data={data} fin={fin} reload={reload} />;
    case 'cobranca': return <Charges data={data} reload={reload} />;
    case 'produtos': return <Catalog data={data} reload={reload} />;
    case 'fotos': return <Photos data={data} reload={reload} />;
    case 'profissionais': return <Professionals data={data} reload={reload} />;
    case 'anamnese': return <AnamneseWindow data={data} reload={reload} />;
    case 'menor': return <MinorWindow data={data} reload={reload} />;
    case 'ajustes': return <SettingsWindow data={data} reload={reload} />;
    case 'meta-ads': return <MetaAdsTab meta={data.metaAds} reload={reload} />;
    default: return <p>Seção não encontrada.</p>;
  }
}

// ---------- Dashboard ----------
function Dashboard({ data, fin, onOpen }) {
  const today = new Date().toISOString().slice(0, 10);
  const todayAppts = (data.appointments || []).filter(a => a.date === today);
  const confirmed = (data.appointments || []).filter(a => a.confirm_status === 'confirmado').length;
  const totalAppts = (data.appointments || []).length;
  const rate = totalAppts ? Math.round((confirmed / totalAppts) * 100) : 0;
  const activities = [
    ...(data.orders || []).slice(0, 3).map(o => `Pedido: ${o.description} — ${BRL(o.value)}`),
    ...(data.financial || []).slice(0, 3).map(f => `${f.kind === 'entrada' ? 'Entrada' : 'Saída'}: ${f.description} — ${BRL(f.value)}`),
    ...(data.appointments || []).slice(0, 3).map(a => `Agenda: ${a.client_name} — ${a.date} ${a.time}`),
  ];
  return (
    <div>
      {data.pending.length > 0 && (
        <div className="alert-blink">
          {data.pending.length} pessoa(s) esperando resposta
          <button onClick={() => onOpen('sem-resposta')}>Responder agora</button>
        </div>
      )}
      <div className="stats">
        <div className="stat"><span>Financeiro de hoje</span><strong>{fin ? BRL(fin.today.entrada - fin.today.saida) : '—'}</strong><small>Entrou {fin ? BRL(fin.today.entrada) : ''} · Saiu {fin ? BRL(fin.today.saida) : ''}</small></div>
        <div className="stat"><span>Mês atual (lucro)</span><strong>{fin ? BRL(fin.month.lucro) : '—'}</strong><small>Entrou {fin ? BRL(fin.month.entrada) : ''} · Saiu {fin ? BRL(fin.month.saida) : ''}</small></div>
        <div className="stat"><span>Agendamentos de hoje</span><strong>{todayAppts.length}</strong><small>{todayAppts.filter(a => a.confirm_status === 'confirmado').length} confirmado(s)</small></div>
        <div className="stat"><span>Clientes e vendas</span><strong>{(data.clients || []).length} clientes</strong><small>{(data.orders || []).length} pedido(s) · IA vendeu {fin ? BRL(fin.aiSold) : ''} no mês</small></div>
      </div>
      <h3>Agenda de hoje</h3>
      {todayAppts.length === 0 && <p className="small">Nenhum agendamento hoje.</p>}
      {todayAppts.map(a => <div key={a.id} className="item">{a.time} — {a.client_name} — {a.service || ''} — {CONFIRM_LABELS[a.confirm_status] || a.confirm_status}</div>)}
      <h3>Indicadores</h3>
      <p>Taxa de confirmação: {rate}% · Sem resposta agora: {data.pending.length} · Follow-ups aguardando: {(data.followups || []).filter(f => f.status === 'aguardando').length}</p>
      <h3>Atividades recentes</h3>
      {activities.length === 0 && <p className="small">Nada por aqui ainda.</p>}
      {activities.map((a, i) => <div key={i} className="item">{a}</div>)}
    </div>
  );
}

// ---------- Atendimento: IA Comercial + bots ----------
function CommercialBot({ data, reload }) {
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [wa, setWa] = useState('');
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [editWa, setEditWa] = useState('');
  const [fuHours, setFuHours] = useState({});
  const [fuMsg, setFuMsg] = useState({});

  const atLimit = data.myBots ? data.myBots.released >= data.myBots.allowed : false;
  const create = async () => {
    if (!name.trim()) { alert('Dê um nome para o bot (ex.: Bot tatuagem).'); return; }
    const r = await api.add('bots', { name: name.trim(), purpose, whatsapp_number: wa || null, status: 'parado', enabled: 0 });
    if (r && r.error) { alert(r.error); return; }
    setName(''); setPurpose(''); setWa(''); reload();
  };
  const setStatus = async (b, status) => { await api.setBotStatus(b.id, status); reload(); };
  const saveEdit = async (b) => {
    await api.update('bots', b.id, { name: editName, prompt: editPrompt, whatsapp_number: editWa || null });
    setEditId(null); reload();
  };
  const saveFu = async (b) => {
    await api.saveBotFollowup(b.id, { followup_hours: Number(fuHours[b.id] ?? b.followup_hours), followup_message: fuMsg[b.id] ?? b.followup_message });
    alert('Follow-up deste bot salvo.'); reload();
  };
  return (
    <div>
      <h3>IA Comercial — atendente que vende</h3>
      {data.myBots && <p className="seal">🤖 Robôs liberados pela DK pra você: {data.myBots.released} de {data.myBots.allowed}</p>}
      <p className="small">O bot atende no WhatsApp, tira dúvidas, orça e fecha a venda. Plano base: 1 bot. Bots extras são opcionais e custam +R$ {data.settings?.extra_bot_price || 47}/mês cada — o robô extra é ativado pela DK pra você.</p>
      <Simulator bots={data.bots || []} />
      <h3>Meus bots</h3>
      {(data.bots || []).map(b => (
        <div key={b.id} className="item bot-item">
          <div><strong>{b.name}</strong>{b.owner_id ? '' : ' (demo)'} — {b.purpose || ''} — status: <strong>{b.status || 'parado'}</strong> — follow-up a cada {b.followup_hours}h{b.modules ? ` — módulos: ${JSON.parse(b.modules).join(', ')}` : ''}</div>
          <div className="row">
            <button onClick={() => setStatus(b, 'iniciado')}>Iniciar</button>
            <button onClick={() => setStatus(b, 'pausado')}>Pausar</button>
            <button onClick={() => setStatus(b, 'parado')}>Parar</button>
            <button onClick={() => { setEditId(b.id); setEditName(b.name); setEditPrompt(b.prompt || ''); setEditWa(b.whatsapp_number || ''); }}>Editar</button>
            <DeleteBtn onDelete={async () => { await api.remove('bots', b.id); reload(); }} />
          </div>
          {editId === b.id && <div>
            <div className="row"><input value={editName} onChange={e => setEditName(e.target.value)} placeholder="Nome do bot" /></div>
            <div className="row"><input value={editWa} onChange={e => setEditWa(e.target.value)} placeholder="WhatsApp do bot (número dedicado)" /></div>
            <div className="row"><textarea value={editPrompt} onChange={e => setEditPrompt(e.target.value)} placeholder="Texto de conversa do bot (prompt)" rows={3} /></div>
            <button className="cta" onClick={() => saveEdit(b)}>Salvar bot</button>
          </div>}
          <div className="row">
            <input type="number" min="1" value={fuHours[b.id] ?? b.followup_hours} onChange={e => setFuHours(s => ({ ...s, [b.id]: e.target.value }))} placeholder="Horas p/ follow-up" />
            <input value={fuMsg[b.id] ?? b.followup_message} onChange={e => setFuMsg(s => ({ ...s, [b.id]: e.target.value }))} placeholder="Mensagem de follow-up deste bot" />
            <button onClick={() => saveFu(b)}>Salvar follow-up</button>
          </div>
        </div>
      ))}
      <h3>Adicionar bot</h3>
      {atLimit
        ? <p className="small">Você já tem {data.myBots.released} de {data.myBots.allowed} robô(s) liberado(s). Para liberar outro robô, fale com a DK — é a DK quem ativa o robô extra pra você.</p>
        : <>
          <div className="row"><input placeholder="Nome do bot (ex.: Bot piercing)" value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="row"><input placeholder="Para que serve? (ex.: só orçamento de piercing)" value={purpose} onChange={e => setPurpose(e.target.value)} /></div>
          <div className="row"><input placeholder="WhatsApp que o bot vai atender (número dedicado)" value={wa} onChange={e => setWa(e.target.value)} /></div>
          <button className="cta" onClick={create}>Criar bot (nasce parado)</button>
        </>}
    </div>
  );
}

// ---------- Bot Técnico (módulo próprio dentro de Atendimento) ----------
function TechBot() {
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Oi! Sou o Bot Técnico da DK. Pode perguntar qualquer dúvida técnica de tatuagem — cartucho, máquina, fonte, tinta, técnica, regulagem, biossegurança. Sem pergunta pronta, pode perguntar livre.' }]);
  const [text, setText] = useState('');
  const send = async () => {
    if (!text.trim()) return;
    const t = text; setText('');
    setMsgs(m => [...m, { from: 'voce', text: t }]);
    const out = await api.techBotReply({ text: t });
    setMsgs(m => [...m, { from: 'bot', text: out.reply || out.error || 'Não consegui responder agora.' }]);
  };
  return (
    <div>
      <h3>Bot Técnico — assistente do profissional</h3>
      <p className="small">Para o tatuador tirar dúvida técnica sem precisar do Derick: traço estourando, diluir tinta, sombreado, cartucho, máquina, fonte, tinta, biossegurança e cuidados.</p>
      <div className="chat">
        {msgs.map((m, i) => <div key={i} className={`msg ${m.from}`}>{m.text}</div>)}
      </div>
      <div className="row">
        <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Pergunte qualquer dúvida técnica..." />
        <button className="cta" onClick={send}>Perguntar</button>
      </div>
    </div>
  );
}

// ---------- Robô cria imagem ----------
function CreateArt({ data, reload }) {
  const [idea, setIdea] = useState('');
  const [style, setStyle] = useState('traço fino');
  const [loc, setLoc] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!idea.trim()) { alert('Descreva a ideia da arte.'); return; }
    setBusy(true);
    const r = await api.createTattooArt({ idea, style, body_location: loc });
    setBusy(false);
    if (r && r.error) { alert(r.error); return; }
    setIdea(''); reload();
  };
  return (
    <div>
      <h3>Robô cria imagem — arte com IA</h3>
      <p className="small">O robô cria a imagem da arte que o cliente quer e manda automaticamente na conversa — só como base para o tatuador adaptar e finalizar depois.</p>
      <div className="row"><input placeholder="Ideia da arte (ex.: leão em traço fino)" value={idea} onChange={e => setIdea(e.target.value)} /></div>
      <div className="row">
        <input placeholder="Estilo (ex.: traço fino)" value={style} onChange={e => setStyle(e.target.value)} />
        <input placeholder="Local do corpo (ex.: antebraço)" value={loc} onChange={e => setLoc(e.target.value)} />
      </div>
      <button className="cta" onClick={create} disabled={busy}>{busy ? 'Criando...' : 'Criar a arte com IA'}</button>
      <h3>Artes da IA</h3>
      {(data.tattooArts || []).length === 0 && <p className="small">Nenhuma arte ainda.</p>}
      {(data.tattooArts || []).map(a => (
        <div key={a.id} className="item">
          <img src={a.image_url} alt={a.idea} style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 10 }} />
          <div><strong>{a.idea}</strong><div className="small">{a.style || ''} {a.body_location ? `· ${a.body_location}` : ''}</div></div>
          <DeleteBtn onDelete={async () => { await api.deleteTattooArt(a.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

// ---------- Sem resposta / follow-up ----------
function Pending({ data, reload }) {
  return (
    <div>
      <h3>Pendentes / Sem resposta {data.pending.length > 0 && <span className="badge blink">{data.pending.length}</span>}</h3>
      <p className="small">Quem você não respondeu ainda. A IA lembra você no seu WhatsApp quando passa o tempo sem resposta.</p>
      {data.pending.length === 0 && <p>Ninguém esperando agora.</p>}
      {data.pending.map(p => (
        <div key={p.id} className="item blink-row">
          <strong>{p.name}</strong> — “{p.message}”
          <button onClick={async () => { await api.update('pending_replies', p.id, { status: 'respondido' }); reload(); }}>Respondi</button>
          <DeleteBtn onDelete={async () => { await api.remove('pending_replies', p.id); reload(); }} />
        </div>
      ))}
      <div className="row">
        <button onClick={async () => { await api.runReminders(); alert('Lembrete automático verificado.'); reload(); }}>Testar lembrete automático agora</button>
        <button onClick={async () => { const r = await api.ownerSummary(); alert(r.message); }}>Mandar resumo no meu WhatsApp</button>
      </div>
      <h3>Follow-up automático — separado por bot</h3>
      {(data.bots || []).map(b => (
        <div key={b.id} className="item">
          <strong>{b.name}</strong> — a cada {b.followup_hours}h sem retorno
          <div className="small">{b.followup_message}</div>
          {(data.followups || []).filter(f => f.bot_id === b.id).map(f => (
            <span key={f.id} className="chip">{f.client_name} ({f.status})
              <button onClick={async () => { await api.sendFollowup(f.id); reload(); }}>Enviar agora</button>
            </span>
          ))}
        </div>
      ))}
      <p className="small">Follow-up do bot principal (geral):</p>
      {(data.followups || []).filter(f => !f.bot_id).map(f => (
        <span key={f.id} className="chip">{f.client_name} ({f.status})
          <button onClick={async () => { await api.sendFollowup(f.id); reload(); }}>Enviar agora</button>
        </span>
      ))}
    </div>
  );
}

// ---------- Agenda inteligente ----------
function Agenda({ data, reload }) {
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [respText, setRespText] = useState({});
  const [respDate, setRespDate] = useState({});
  const [respTime, setRespTime] = useState({});
  const [showHist, setShowHist] = useState(null);

  const create = async () => {
    if (!clientName.trim() || !date || !time) { alert('Informe cliente, data e horário.'); return; }
    const r = await api.addAppointment({ client_name: clientName.trim(), phone: phone || null, service: service || null, professional_id: professionalId || null, date, time });
    if (r && r.error) { alert(r.error); return; }
    setClientName(''); setPhone(''); setService(''); setDate(''); setTime(''); reload();
  };
  const respond = async (a) => {
    const r = await api.respondAppointment(a.id, { response: respText[a.id] || '', new_date: respDate[a.id] || undefined, new_time: respTime[a.id] || undefined });
    if (r && r.error) { alert(r.error); return; }
    alert(r.action === 'confirmar' ? 'Presença confirmada.' : r.action === 'cancelar' ? 'Agendamento cancelado e horário liberado.' : r.needs_new_slot ? 'Remarcação solicitada — escolha o novo horário.' : 'Agendamento remarcado. Nova confirmação será enviada.');
    reload();
  };
  const events = (id) => (data.appointmentEvents || []).filter(e => e.appointment_id === id);
  return (
    <div>
      <h3>Agenda inteligente</h3>
      <p className="small">A IA agenda pelo WhatsApp: identifica o serviço, consulta a agenda, apresenta horários, identifica o profissional e confirma. 48h antes ela confirma a presença; 2h antes, lembra o cliente. Tudo roda no servidor, mesmo com o site fechado.</p>
      <h3>Novo agendamento</h3>
      <div className="row"><input placeholder="Nome do cliente" value={clientName} onChange={e => setClientName(e.target.value)} /></div>
      <div className="row"><input placeholder="WhatsApp do cliente" value={phone} onChange={e => setPhone(e.target.value)} /></div>
      <div className="row"><input placeholder="Serviço (ex.: tatuagem no braço)" value={service} onChange={e => setService(e.target.value)} /></div>
      <div className="row">
        <select value={professionalId} onChange={e => setProfessionalId(e.target.value)}>
          <option value="">Profissional (qualquer um disponível)</option>
          {(data.professionals || []).filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name} — {p.role || ''}</option>)}
        </select>
      </div>
      <div className="row"><input type="date" value={date} onChange={e => setDate(e.target.value)} /><input type="time" value={time} onChange={e => setTime(e.target.value)} /></div>
      <button className="cta" onClick={create}>Agendar</button>
      <div className="row"><button onClick={async () => { const r = await api.runScheduling(); alert(r.ok ? `Verificação rodada: ${r.confirmations.length} confirmação(ões) de 48h, ${r.reminders.length} lembrete(s) de 2h.` : (r.reason || 'Automações desligadas.')); reload(); }}>Executar verificação agora (48h / 2h)</button></div>
      <h3>Agendamentos</h3>
      {(data.appointments || []).length === 0 && <p className="small">Nenhum agendamento ainda.</p>}
      {(data.appointments || []).map(a => (
        <div key={a.id} className="item appt">
          <div><strong>{a.client_name}</strong> — {a.service || 'atendimento'} — {a.date} às {a.time} — {a.professional_name || 'sem profissional'} — <strong>{CONFIRM_LABELS[a.confirm_status] || a.confirm_status}</strong><div className="small">{a.phone || ''} {a.confirm_48h_sent_at ? '· confirmação 48h enviada' : ''} {a.reminder_2h_sent_at ? '· lembrete 2h enviado' : ''}</div></div>
          <div className="row">
            <select value={a.confirm_status} onChange={async (e) => { await api.setConfirmStatus(a.id, e.target.value); reload(); }}>
              {Object.entries(CONFIRM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button onClick={() => setShowHist(showHist === a.id ? null : a.id)}>{showHist === a.id ? 'Esconder histórico' : 'Histórico'}</button>
            <DeleteBtn onDelete={async () => { await api.remove('appointments', a.id); reload(); }} />
          </div>
          <div className="row">
            <input placeholder="Resposta do cliente (ex.: confirmo / quero remarcar / cancelar)" value={respText[a.id] || ''} onChange={e => setRespText(s => ({ ...s, [a.id]: e.target.value }))} />
            <input type="date" value={respDate[a.id] || ''} onChange={e => setRespDate(s => ({ ...s, [a.id]: e.target.value }))} />
            <input type="time" value={respTime[a.id] || ''} onChange={e => setRespTime(s => ({ ...s, [a.id]: e.target.value }))} />
            <button onClick={() => respond(a)}>Registrar resposta</button>
          </div>
          {showHist === a.id && <div className="hist">
            {events(a.id).length === 0 && <p className="small">Sem histórico ainda.</p>}
            {events(a.id).map(ev => <div key={ev.id} className="small">• {ev.kind} — {ev.message || ''} ({ev.created_at})</div>)}
          </div>}
        </div>
      ))}
    </div>
  );
}

// ---------- Central de Automações ----------
function Automations({ data, reload }) {
  const cfg = data.automationConfig || {};
  const [confirmTpl, setConfirmTpl] = useState(cfg.confirm_template || '');
  const [reminderTpl, setReminderTpl] = useState(cfg.reminder_template || '');
  const [tz, setTz] = useState(cfg.timezone || 'America/Sao_Paulo');
  useEffect(() => { setConfirmTpl(cfg.confirm_template || ''); setReminderTpl(cfg.reminder_template || ''); setTz(cfg.timezone || 'America/Sao_Paulo'); }, [data.automationConfig]);
  const toggles = [
    ['ai_scheduling', 'Agendamento automático por IA'],
    ['confirm_48h', 'Confirmação 48 horas antes'],
    ['reminder_2h', 'Lembrete 2 horas antes'],
    ['custom_messages', 'Mensagens personalizadas'],
    ['confirm_retries', 'Novas tentativas de confirmação'],
    ['admin_notifications', 'Notificações administrativas'],
    ['whatsapp_integration', 'Integração com WhatsApp'],
  ];
  const toggle = async (key) => { await api.saveAutomationConfig({ [key]: cfg[key] ? 0 : 1 }); reload(); };
  const saveTexts = async () => { await api.saveAutomationConfig({ confirm_template: confirmTpl, reminder_template: reminderTpl, timezone: tz }); alert('Textos e fuso salvos.'); reload(); };
  return (
    <div>
      <h3>Central de Automações</h3>
      <p className="small">Cada recurso tem seu próprio botão de ligar/desligar. As automações rodam no servidor a cada 15 minutos, mesmo com você fora do site.</p>
      {toggles.map(([key, label]) => (
        <div key={key} className="item">
          <strong>{label}</strong>
          <button onClick={() => toggle(key)}>{cfg[key] ? 'Ligado — tocar para desligar' : 'Desligado — tocar para ligar'}</button>
        </div>
      ))}
      <h3>Textos enviados pela IA (editáveis)</h3>
      <p className="small">Use {'{nome}'}, {'{servico}'}, {'{data}'}, {'{hora}'} e {'{profissional}'}.</p>
      <label>Confirmação 48h antes<textarea value={confirmTpl} onChange={e => setConfirmTpl(e.target.value)} rows={4} /></label>
      <label>Lembrete 2h antes<textarea value={reminderTpl} onChange={e => setReminderTpl(e.target.value)} rows={3} /></label>
      <div className="row"><input placeholder="Fuso horário da loja (ex.: America/Sao_Paulo)" value={tz} onChange={e => setTz(e.target.value)} /></div>
      <button className="cta" onClick={saveTexts}>Salvar textos e fuso</button>
      <div className="row"><button onClick={async () => { const r = await api.runScheduling(); alert(r.ok ? 'Verificação executada.' : (r.reason || 'Automações desligadas.')); reload(); }}>Executar verificação agora</button></div>
    </div>
  );
}

// ---------- Comercial: funil, clientes, leads, orçamentos, pedidos ----------
function Funnel({ data, reload }) {
  const [sub, setSub] = useState('clientes');
  const [cName, setCName] = useState('');
  const [cWa, setCWa] = useState('');
  const [cArea, setCArea] = useState('tatuagem');
  const [lName, setLName] = useState('');
  const [lWa, setLWa] = useState('');
  const [lInterest, setLInterest] = useState('');
  const [qClient, setQClient] = useState('');
  const [qDesc, setQDesc] = useState('');
  const [qValue, setQValue] = useState('');
  const [oDesc, setODesc] = useState('');
  const [oValue, setOValue] = useState('');

  const addClient = async () => { if (!cName.trim()) return; await api.add('clients', { name: cName.trim(), whatsapp: cWa || null, area: cArea, stage: 'novo' }); setCName(''); setCWa(''); reload(); };
  const addLead = async () => { if (!lName.trim()) return; await api.add('leads', { name: lName.trim(), whatsapp: lWa || null, interest: lInterest || null, stage: 'novo' }); setLName(''); setLWa(''); setLInterest(''); reload(); };
  const addQuote = async () => { if (!qDesc.trim()) return; await api.add('quotes', { client_name: qClient || 'Cliente', description: qDesc.trim(), value: Number(qValue || 0), status: 'pendente' }); setQClient(''); setQDesc(''); setQValue(''); reload(); };
  const addOrder = async () => { if (!oDesc.trim()) return; await api.add('orders', { description: oDesc.trim(), value: Number(oValue || 0), status: 'pendente', origin: 'manual' }); setODesc(''); setOValue(''); reload(); };
  const stages = ['novo', 'contato', 'orcamento', 'fechado', 'perdido'];
  return (
    <div>
      <h3>Funil de clientes</h3>
      <div className="tabs">
        {['clientes', 'leads', 'orcamentos', 'pedidos'].map(t => <button key={t} className={sub === t ? 'active' : ''} onClick={() => setSub(t)}>{t}</button>)}
      </div>
      {sub === 'clientes' && <>
        <div className="row"><input placeholder="Nome do cliente" value={cName} onChange={e => setCName(e.target.value)} /><input placeholder="WhatsApp" value={cWa} onChange={e => setCWa(e.target.value)} />
          <select value={cArea} onChange={e => setCArea(e.target.value)}>{['tatuagem', 'piercing', 'estetica', 'loja', 'mecanico', 'empresa'].map(a => <option key={a} value={a}>{a}</option>)}</select>
          <button className="cta" onClick={addClient}>Adicionar cliente</button></div>
        {(data.clients || []).map(c => (
          <div key={c.id} className="item"><strong>{c.name}</strong> — {c.whatsapp || ''} — {c.area || ''} —
            <select value={c.stage} onChange={async (e) => { await api.update('clients', c.id, { stage: e.target.value }); reload(); }}>{stages.map(s => <option key={s} value={s}>{s}</option>)}</select>
            <DeleteBtn onDelete={async () => { await api.remove('clients', c.id); reload(); }} />
          </div>
        ))}
      </>}
      {sub === 'leads' && <>
        <div className="row"><input placeholder="Nome do lead" value={lName} onChange={e => setLName(e.target.value)} /><input placeholder="WhatsApp" value={lWa} onChange={e => setLWa(e.target.value)} /><input placeholder="Interesse" value={lInterest} onChange={e => setLInterest(e.target.value)} /><button className="cta" onClick={addLead}>Adicionar lead</button></div>
        {(data.leads || []).map(l => (
          <div key={l.id} className="item"><strong>{l.name}</strong> — {l.whatsapp || ''} — {l.interest || ''} —
            <select value={l.stage} onChange={async (e) => { await api.update('leads', l.id, { stage: e.target.value }); reload(); }}>{stages.map(s => <option key={s} value={s}>{s}</option>)}</select>
            <button onClick={async () => { await api.add('clients', { name: l.name, whatsapp: l.whatsapp, area: 'tatuagem', stage: 'contato' }); await api.remove('leads', l.id); reload(); }}>Virar cliente</button>
            <DeleteBtn onDelete={async () => { await api.remove('leads', l.id); reload(); }} />
          </div>
        ))}
      </>}
      {sub === 'orcamentos' && <>
        <div className="row"><input placeholder="Cliente" value={qClient} onChange={e => setQClient(e.target.value)} /><input placeholder="O que foi orçado" value={qDesc} onChange={e => setQDesc(e.target.value)} /><input placeholder="Valor" type="number" value={qValue} onChange={e => setQValue(e.target.value)} /><button className="cta" onClick={addQuote}>Criar orçamento</button></div>
        {(data.quotes || []).map(q => (
          <div key={q.id} className="item"><strong>{q.client_name}</strong> — {q.description} — {BRL(q.value)} —
            <select value={q.status} onChange={async (e) => { await api.update('quotes', q.id, { status: e.target.value }); reload(); }}>{['pendente', 'aprovado', 'recusado', 'convertido'].map(s => <option key={s} value={s}>{s}</option>)}</select>
            {q.status === 'aprovado' && <button onClick={async () => { await api.add('orders', { description: q.description, value: q.value, status: 'pendente', origin: 'manual' }); await api.update('quotes', q.id, { status: 'convertido' }); reload(); }}>Converter em pedido</button>}
            <DeleteBtn onDelete={async () => { await api.remove('quotes', q.id); reload(); }} />
          </div>
        ))}
      </>}
      {sub === 'pedidos' && <>
        <div className="row"><input placeholder="Descrição do pedido" value={oDesc} onChange={e => setODesc(e.target.value)} /><input placeholder="Valor" type="number" value={oValue} onChange={e => setOValue(e.target.value)} /><button className="cta" onClick={addOrder}>Adicionar pedido</button></div>
        {(data.orders || []).map(o => (
          <div key={o.id} className="item"><strong>{o.description}</strong> — {BRL(o.value)} — {o.status} — {o.origin === 'ia' ? 'venda da IA' : 'manual'}
            <select value={o.status} onChange={async (e) => { await api.update('orders', o.id, { status: e.target.value }); reload(); }}>{['pendente', 'confirmado', 'entregue', 'cancelado'].map(s => <option key={s} value={s}>{s}</option>)}</select>
            <DeleteBtn onDelete={async () => { await api.remove('orders', o.id); reload(); }} />
          </div>
        ))}
      </>}
    </div>
  );
}

// ---------- Disparo em massa ----------
function BroadcastTab({ broadcasts, clients, reload }) {
  const campaigns = broadcasts?.campaigns || [];
  const rules = broadcasts?.rules || [];
  const templateTypes = broadcasts?.templateTypes || {};
  const [name, setName] = useState('');
  const [type, setType] = useState('promocao');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState({});
  const [scheduledAt, setScheduledAt] = useState('');
  const contacts = [...(clients || []).map(c => ({ id: `c-${c.id}`, client_id: c.id, name: c.name, whatsapp: c.whatsapp || '' }))];
  const filtered = contacts.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));
  const selectedList = contacts.filter(c => selected[c.id]);
  const defaultText = templateTypes[type]?.defaultText || '';
  const preview = (message.trim() || defaultText).replace('{nome}', 'Ana');
  const submit = async (action) => {
    if (!name.trim()) { alert('Dê um nome para a campanha.'); return; }
    if (selectedList.length === 0) { alert('Escolha pelo menos 1 cliente.'); return; }
    if (action === 'agendar' && !scheduledAt) { alert('Para agendar, informe data e hora.'); return; }
    const res = await api.createBroadcast({ name: name.trim(), template_type: type, message_text: message.trim() || defaultText, recipients: selectedList.map(c => ({ client_id: c.client_id || null, name: c.name, whatsapp: c.whatsapp || null })), action, scheduled_at: scheduledAt || undefined });
    if (res.ok === false) { alert(res.error || 'Não foi possível salvar a campanha.'); return; }
    setName(''); setMessage(''); setSelected({}); setScheduledAt('');
    alert(action === 'enviar' ? 'Campanha enviada (simulação neste pacote — sem WhatsApp oficial, ninguém recebeu de verdade).' : action === 'agendar' ? 'Campanha agendada.' : 'Rascunho salvo.');
    reload();
  };
  return (
    <div>
      <h3>Disparo em massa / Campanhas</h3>
      <p className="small">Mande uma mensagem para vários clientes da base de uma vez, pela API oficial do WhatsApp (Meta).</p>
      <ul className="small">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
      <p className="small">⚠️ <strong>Disparo simulado neste pacote:</strong> sem o WhatsApp oficial configurado, a campanha só é registrada — ninguém recebe de verdade.</p>
      <div className="row"><input placeholder="Nome da campanha" value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="row"><select value={type} onChange={e => { setType(e.target.value); setMessage(''); }}>{Object.entries(templateTypes).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
      <div className="row"><textarea placeholder="Mensagem modelo — use {nome}" value={message} onChange={e => setMessage(e.target.value)} rows={3} /></div>
      <p className="small">Prévia: “{preview}”</p>
      <h3>Quem recebe ({selectedList.length} selecionado(s))</h3>
      <div className="row"><input placeholder="Buscar cliente..." value={search} onChange={e => setSearch(e.target.value)} /></div>
      {filtered.length === 0 && <p className="small">Nenhum cliente com esse nome. Cadastre clientes no Funil primeiro.</p>}
      {filtered.map(c => <label key={c.id} className="item" style={{ display: 'block' }}><input type="checkbox" checked={!!selected[c.id]} onChange={() => setSelected(s => ({ ...s, [c.id]: !s[c.id] }))} /> {c.name} {c.whatsapp ? `— ${c.whatsapp}` : ''}</label>)}
      <div className="row"><input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} /></div>
      <button className="cta" onClick={() => submit('enviar')}>Enviar agora</button>
      <button onClick={() => submit('agendar')}>Agendar</button>
      <button onClick={() => submit('rascunho')}>Salvar rascunho</button>
      <h3>Campanhas</h3>
      {campaigns.map(c => (
        <div key={c.id} className="item"><strong>{c.name}</strong> — {c.status}{c.simulated ? ' (simulação)' : ''} — {c.total_recipients} destinatário(s)
          {c.status === 'enviada' && <div className="small">Receberam: {c.delivered} · Leram: {c.read_count} · Responderam: {c.replied}</div>}
          {c.status !== 'enviada' && <button onClick={async () => { await api.sendBroadcast(c.id); reload(); }}>Enviar agora</button>}
          <DeleteBtn onDelete={async () => { await api.deleteBroadcast(c.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

// ---------- Financeiro ----------
function Finance({ data, fin, reload }) {
  const [kind, setKind] = useState('entrada');
  const [desc, setDesc] = useState('');
  const [value, setValue] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const add = async () => {
    if (!desc.trim() || !value) { alert('Informe descrição e valor.'); return; }
    await api.add('financial_entries', { kind, description: desc.trim(), value: Number(value), date, status: 'confirmado', origin: 'manual' });
    setDesc(''); setValue(''); reload();
  };
  return (
    <div>
      <h3>Financeiro</h3>
      {fin && <>
        <div className="stats">
          <div className="stat"><span>Hoje — entrou</span><strong>{BRL(fin.today.entrada)}</strong></div>
          <div className="stat"><span>Hoje — saiu</span><strong>{BRL(fin.today.saida)}</strong></div>
          <div className="stat"><span>Mês — entrou</span><strong>{BRL(fin.month.entrada)}</strong></div>
          <div className="stat"><span>Mês — saiu</span><strong>{BRL(fin.month.saida)}</strong></div>
          <div className="stat"><span>Lucro do mês</span><strong>{BRL(fin.month.lucro)}</strong></div>
          <div className="stat"><span>Quanto a IA vendeu</span><strong>{BRL(fin.aiSold)}</strong></div>
        </div>
      </>}
      <p className="small">A IA gera o Pix na hora de fechar, usando a conta de pagamento da loja. A venda nasce “aguardando pagamento” e só entra no total quando o Pix confirma. Não há conexão direta com banco.</p>
      <h3>Lançar entrada / despesa</h3>
      <div className="row">
        <select value={kind} onChange={e => setKind(e.target.value)}><option value="entrada">Receita (entrada)</option><option value="saida">Despesa (saída)</option></select>
        <input placeholder="Descrição" value={desc} onChange={e => setDesc(e.target.value)} />
        <input placeholder="Valor" type="number" value={value} onChange={e => setValue(e.target.value)} />
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        <button className="cta" onClick={add}>Lançar</button>
      </div>
      {(data.financial || []).map(f => (
        <div key={f.id} className="item">{f.kind === 'entrada' ? 'Entrada' : 'Saída'} — {f.description} — {BRL(f.value)} — {f.date} — {f.status}
          {f.status === 'pendente' && <button onClick={async () => { await api.confirmEntry(f.id); reload(); }}>Confirmar recebimento</button>}
          <DeleteBtn onDelete={async () => { await api.remove('financial_entries', f.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

function Charges({ data, reload }) {
  const [desc, setDesc] = useState('');
  const [value, setValue] = useState('');
  const [due, setDue] = useState('');
  const [method, setMethod] = useState('pix');
  const add = async () => {
    if (!desc.trim() || !value) return;
    await api.add('charges', { description: desc.trim(), value: Number(value), due_date: due || null, method, status: 'pendente' });
    setDesc(''); setValue(''); reload();
  };
  return (
    <div>
      <h3>Cobrança</h3>
      <div className="row"><input placeholder="Descrição da cobrança" value={desc} onChange={e => setDesc(e.target.value)} /><input placeholder="Valor" type="number" value={value} onChange={e => setValue(e.target.value)} /><input type="date" value={due} onChange={e => setDue(e.target.value)} />
        <select value={method} onChange={e => setMethod(e.target.value)}><option value="pix">Pix</option><option value="cartao">Cartão</option><option value="boleto">Boleto</option><option value="dinheiro">Dinheiro</option></select>
        <button className="cta" onClick={add}>Criar cobrança</button></div>
      {(data.charges || []).map(c => (
        <div key={c.id} className="item">{c.description} — {BRL(c.value)} — vence {c.due_date || '—'} — {c.method} —
          <select value={c.status} onChange={async (e) => { await api.update('charges', c.id, { status: e.target.value }); reload(); }}>{['pendente', 'pago', 'atrasado', 'cancelado'].map(s => <option key={s} value={s}>{s}</option>)}</select>
          <DeleteBtn onDelete={async () => { await api.remove('charges', c.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

// ---------- Catálogo / Gestão ----------
function Catalog({ data, reload }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [stock, setStock] = useState('');
  const [photo, setPhoto] = useState('');
  const [filter, setFilter] = useState('todas');
  const [editId, setEditId] = useState(null);
  const [ePrice, setEPrice] = useState('');
  const [eDiscount, setEDiscount] = useState('');
  const [eCategory, setECategory] = useState('');
  const categories = [...new Set((data.catalog || []).map(p => p.category).filter(Boolean))];
  const shown = filter === 'todas' ? (data.catalog || []) : (data.catalog || []).filter(p => p.category === filter);
  const onPhoto = async (e) => { const f = e.target.files && e.target.files[0]; if (f) setPhoto(await fileToDataUrl(f)); };
  const add = async () => {
    if (!name.trim()) { alert('Dê um nome para o produto.'); return; }
    await api.add('catalog_products', { name: name.trim(), price: Number(price || 0), discount_percent: Number(discount || 0), category: category || null, location: location || null, stock_qty: Number(stock || 0), photo_url: photo || null, available: 1 });
    setName(''); setPrice(''); setDiscount(''); setCategory(''); setLocation(''); setStock(''); setPhoto(''); reload();
  };
  const savePricing = async (p) => {
    await api.saveCatalogPricing(p.id, { price: Number(ePrice), discount_percent: Number(eDiscount), category: eCategory || null });
    setEditId(null); reload();
  };
  return (
    <div>
      <h3>Produtos e estoque</h3>
      <p className="small">O lojista cadastra as imagens e produtos e é responsável por eles. O bot só manda o produto do local pedido — se for trágus, só trágus, nunca boca.</p>
      <div className="row"><input placeholder="Nome do produto" value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="row">
        <input placeholder="Preço" type="number" value={price} onChange={e => setPrice(e.target.value)} />
        <input placeholder="Desconto %" type="number" min="0" max="100" value={discount} onChange={e => setDiscount(e.target.value)} />
        <input placeholder="Categoria (ex.: joias, material)" value={category} onChange={e => setCategory(e.target.value)} />
      </div>
      <div className="row">
        <input placeholder="Local do piercing (ex.: tragus)" value={location} onChange={e => setLocation(e.target.value)} />
        <input placeholder="Estoque (quantidade)" type="number" value={stock} onChange={e => setStock(e.target.value)} />
      </div>
      <div className="row"><label>Foto do produto <input type="file" accept="image/*" onChange={onPhoto} /></label>{photo && <span className="small">Foto carregada.</span>}</div>
      <button className="cta" onClick={add}>Adicionar produto</button>
      <h3>Separar por categoria</h3>
      <div className="chips">
        <button className={filter === 'todas' ? 'active' : ''} onClick={() => setFilter('todas')}>Todas</button>
        {categories.map(c => <button key={c} className={filter === c ? 'active' : ''} onClick={() => setFilter(c)}>{c}</button>)}
      </div>
      {shown.length === 0 && <p className="small">Nenhum produto nesta categoria.</p>}
      {shown.map(p => (
        <div key={p.id} className="item">
          {p.photo_url && <img src={p.photo_url} alt={p.name} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 8 }} />}
          <div><strong>{p.name}</strong> — {p.discount_percent > 0 ? <>de {BRL(p.price)} por <strong>{BRL(finalPrice(p))}</strong> ({p.discount_percent}% off)</> : BRL(p.price)} — {p.category || 'sem categoria'} — {p.location || ''} — estoque: {p.stock_qty ?? 0} — {p.available ? 'disponível' : 'indisponível'}</div>
          <div className="row">
            <button onClick={() => { setEditId(p.id); setEPrice(p.price); setEDiscount(p.discount_percent || 0); setECategory(p.category || ''); }}>Editar valor e desconto</button>
            <button onClick={async () => { await api.update('catalog_products', p.id, { available: p.available ? 0 : 1 }); reload(); }}>{p.available ? 'Indisponível' : 'Disponível'}</button>
            <DeleteBtn onDelete={async () => { await api.remove('catalog_products', p.id); reload(); }} />
          </div>
          {editId === p.id && <div className="row">
            <input type="number" value={ePrice} onChange={e => setEPrice(e.target.value)} placeholder="Preço" />
            <input type="number" min="0" max="100" value={eDiscount} onChange={e => setEDiscount(e.target.value)} placeholder="Desconto %" />
            <input value={eCategory} onChange={e => setECategory(e.target.value)} placeholder="Categoria" />
            <button className="cta" onClick={() => savePricing(p)}>Salvar valor</button>
          </div>}
        </div>
      ))}
    </div>
  );
}

function Photos({ data, reload }) {
  const [title, setTitle] = useState('');
  const [photo, setPhoto] = useState('');
  const onPhoto = async (e) => { const f = e.target.files && e.target.files[0]; if (f) setPhoto(await fileToDataUrl(f)); };
  const add = async () => {
    if (!photo) { alert('Escolha uma foto.'); return; }
    await api.add('portfolio_items', { title: title || 'Foto', photo_url: photo });
    setTitle(''); setPhoto(''); reload();
  };
  return (
    <div>
      <h3>Fotos — portfólio</h3>
      <div className="row"><input placeholder="Título da foto" value={title} onChange={e => setTitle(e.target.value)} /><input type="file" accept="image/*" onChange={onPhoto} /><button className="cta" onClick={add}>Adicionar foto</button></div>
      {(data.portfolio || []).map(p => (
        <div key={p.id} className="item">
          {p.photo_url && <img src={p.photo_url} alt={p.title} style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 8 }} />}
          <strong>{p.title}</strong>
          <DeleteBtn onDelete={async () => { await api.remove('portfolio_items', p.id); reload(); }} />
        </div>
      ))}
      <h3>Fotos do catálogo</h3>
      {(data.catalog || []).filter(p => p.photo_url).map(p => (
        <div key={p.id} className="item"><img src={p.photo_url} alt={p.name} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 8 }} /><strong>{p.name}</strong></div>
      ))}
    </div>
  );
}

function Professionals({ data, reload }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('tatuador');
  const [wa, setWa] = useState('');
  const add = async () => {
    if (!name.trim()) return;
    await api.add('professionals', { name: name.trim(), role, whatsapp: wa || null, active: 1 });
    setName(''); setWa(''); reload();
  };
  return (
    <div>
      <h3>Profissionais</h3>
      <p className="small">Quem atende cada horário. Profissional inativo não é oferecido em novos agendamentos.</p>
      <div className="row"><input placeholder="Nome do profissional" value={name} onChange={e => setName(e.target.value)} /><input placeholder="Função (tatuador, piercer...)" value={role} onChange={e => setRole(e.target.value)} /><input placeholder="WhatsApp" value={wa} onChange={e => setWa(e.target.value)} /><button className="cta" onClick={add}>Adicionar profissional</button></div>
      {(data.professionals || []).map(p => (
        <div key={p.id} className="item"><strong>{p.name}</strong> — {p.role || ''} — {p.whatsapp || ''} — {p.active ? 'ativo' : 'inativo'}
          <button onClick={async () => { await api.update('professionals', p.id, { active: p.active ? 0 : 1 }); reload(); }}>{p.active ? 'Desativar' : 'Ativar'}</button>
          <DeleteBtn onDelete={async () => { await api.remove('professionals', p.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

// ---------- Fichas ----------
const HEALTH_QUESTIONS = [
  'Usa medicação?', 'Tem doença de pele?', 'Tem alergia?', 'É diabético(a)?',
  'Tem problema de cicatrização?', 'Está grávida ou amamentando?', 'Já fez tatuagem ou piercing antes?',
  'Tem alguma doença que precisa avisar?', 'Usa anticoagulante?',
];
function HealthQuestions({ answers, onChange }) {
  return (
    <div>
      <h3>Saúde — responda Sim ou Não</h3>
      <p className="small">Se for Sim, escreva o detalhe. Ex.: usa medicação? Qual?</p>
      {HEALTH_QUESTIONS.map(q => (
        <div key={q} className="item">
          <strong>{q}</strong>
          <button className={answers[q]?.yn === 'sim' ? 'active' : ''} onClick={() => onChange(q, 'sim')}>Sim</button>
          <button className={answers[q]?.yn === 'nao' ? 'active' : ''} onClick={() => onChange(q, 'nao')}>Não</button>
          {answers[q]?.yn === 'sim' && <input placeholder="Detalhe: qual?" value={answers[q]?.detail || ''} onChange={e => onChange(q, 'sim', e.target.value)} />}
        </div>
      ))}
    </div>
  );
}
function IdPhoto({ value, onChange }) {
  const onFile = async (e) => { const f = e.target.files && e.target.files[0]; if (f) onChange(await fileToDataUrl(f)); };
  return <div className="row"><label>Anexar imagem da identidade (RG/CPF) <input type="file" accept="image/*" onChange={onFile} /></label>{value && <span className="small">Identidade anexada.</span>}</div>;
}
function Biometric({ confirmed, method, onConfirm }) {
  return (
    <div className="row">
      <button onClick={() => onConfirm('faceid')}>Confirmar com Face ID</button>
      <button onClick={() => onConfirm('digital')}>Confirmar com digital</button>
      {confirmed && <span className="small">Confirmado ({method === 'faceid' ? 'Face ID' : 'digital'}).</span>}
    </div>
  );
}

function AnamneseWindow({ data, reload }) {
  const [fullName, setFullName] = useState('');
  const [answers, setAnswers] = useState({});
  const [idPhoto, setIdPhoto] = useState('');
  const [sig, setSig] = useState('');
  const [bio, setBio] = useState({ confirmed: false, method: null });
  const [consent, setConsent] = useState(false);
  const setAns = (q, yn, detail) => setAnswers(a => ({ ...a, [q]: { yn, detail: detail ?? a[q]?.detail ?? '' } }));
  const save = async () => {
    if (!fullName.trim()) { alert('Informe o nome completo (uma vez só).'); return; }
    if (!consent) { alert('O cliente precisa aceitar o consentimento informado.'); return; }
    const r = await api.addAnamnesis({ full_name: fullName.trim(), data: { answers, consent }, id_photo_url: idPhoto || null, signature_data: sig || null, biometric_confirmed: bio.confirmed ? 1 : 0, biometric_method: bio.method });
    if (r && r.error) { alert(r.error); return; }
    alert('Ficha de anamnese salva.');
    setFullName(''); setAnswers({}); setIdPhoto(''); setSig(''); setBio({ confirmed: false, method: null }); setConsent(false); reload();
  };
  return (
    <div>
      <h3>Ficha de anamnese</h3>
      <p className="small">Ficha completa e segura para proteger a profissional: contraindicações e consentimento informado. Nome completo uma vez só.</p>
      <div className="row"><input placeholder="Nome completo" value={fullName} onChange={e => setFullName(e.target.value)} /></div>
      <HealthQuestions answers={answers} onChange={setAns} />
      <IdPhoto value={idPhoto} onChange={setIdPhoto} />
      <h3>Assinatura eletrônica (desenhe na tela)</h3>
      <SignaturePad value={sig} onChange={setSig} />
      <h3>Confirmação do consentimento</h3>
      <Biometric confirmed={bio.confirmed} method={bio.method} onConfirm={(m) => setBio({ confirmed: true, method: m })} />
      <label className="item"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> Li e aceito o consentimento informado e as contraindicações.</label>
      <button className="cta" onClick={save}>Salvar ficha de anamnese</button>
      <h3>Fichas salvas</h3>
      {(data.anamnesis || []).map(a => (
        <div key={a.id} className="item">Anamnese — {a.full_name} — {a.status}
          <select value={a.status} onChange={async (e) => { await api.update('anamnesis', a.id, { status: e.target.value }); reload(); }}>{['aguardando_revisao', 'aprovado', 'recusado'].map(s => <option key={s} value={s}>{s}</option>)}</select>
          <DeleteBtn onDelete={async () => { await api.remove('anamnesis', a.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

function MinorWindow({ data, reload }) {
  const [minorName, setMinorName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [answers, setAnswers] = useState({});
  const [idPhoto, setIdPhoto] = useState('');
  const [sig, setSig] = useState('');
  const [bio, setBio] = useState({ confirmed: false, method: null });
  const setAns = (q, yn, detail) => setAnswers(a => ({ ...a, [q]: { yn, detail: detail ?? a[q]?.detail ?? '' } }));
  const save = async () => {
    if (!minorName.trim() || !guardianName.trim()) { alert('Informe o nome do menor e do responsável.'); return; }
    if (!sig) { alert('Sem a assinatura do responsável, o menor NÃO pode ser atendido.'); return; }
    const r = await api.addMinorForm({ minor_name: minorName.trim(), guardian_name: guardianName.trim(), data: { answers }, id_photo_url: idPhoto || null, signature_data: sig, biometric_confirmed: bio.confirmed ? 1 : 0, biometric_method: bio.method });
    if (r && r.error) { alert(r.error); return; }
    alert('Ficha de menor salva e autorizada pelo responsável.');
    setMinorName(''); setGuardianName(''); setAnswers({}); setIdPhoto(''); setSig(''); setBio({ confirmed: false, method: null }); reload();
  };
  return (
    <div>
      <h3>Ficha de menor de idade</h3>
      <p className="small">Para menor de idade, a autorização do responsável é obrigatória. Sem a assinatura do responsável, o menor NÃO é atendido.</p>
      <div className="row"><input placeholder="Nome do menor" value={minorName} onChange={e => setMinorName(e.target.value)} /></div>
      <div className="row"><input placeholder="Nome do responsável" value={guardianName} onChange={e => setGuardianName(e.target.value)} /></div>
      <HealthQuestions answers={answers} onChange={setAns} />
      <IdPhoto value={idPhoto} onChange={setIdPhoto} />
      <h3>Assinatura do responsável (desenhe na tela)</h3>
      <SignaturePad value={sig} onChange={setSig} />
      <h3>Confirmação do responsável</h3>
      <Biometric confirmed={bio.confirmed} method={bio.method} onConfirm={(m) => setBio({ confirmed: true, method: m })} />
      <button className="cta" onClick={save}>Salvar ficha de menor</button>
      <h3>Fichas salvas</h3>
      {(data.minorForms || []).map(m => (
        <div key={m.id} className="item">Menor — {m.minor_name} (responsável: {m.guardian_name}) — {m.authorized ? 'autorizado' : 'NÃO ATENDER — sem assinatura'}
          <DeleteBtn onDelete={async () => { await api.remove('minor-forms', m.id); reload(); }} />
        </div>
      ))}
    </div>
  );
}

// ---------- Configurações / Ajustes ----------
function SettingsWindow({ data, reload }) {
  const [storeName, setStoreName] = useState(data.settings?.store_name || 'DK');
  const [promo, setPromo] = useState(data.settings?.promo_price || 97);
  const [regular, setRegular] = useState(data.settings?.regular_price || 197);
  const [extra, setExtra] = useState(data.settings?.extra_bot_price || 47);
  const [pixKey, setPixKey] = useState(data.paymentConfig?.pix_key || '');
  const [provider, setProvider] = useState(data.paymentConfig?.provider || 'mercadopago');
  const [ownerWa, setOwnerWa] = useState(data.reminderConfig?.owner_whatsapp || '');
  const [ownerEmail, setOwnerEmail] = useState(data.reminderConfig?.owner_email || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [delPass, setDelPass] = useState('');

  const saveSettings = async () => { await api.saveSettings({ store_name: storeName, promo_price: Number(promo), regular_price: Number(regular), extra_bot_price: Number(extra) }); alert('Ajustes salvos.'); reload(); };
  const savePayment = async () => { await api.savePaymentConfig({ provider, pix_key: pixKey }); alert('Pagamento salvo. O Pix gerado pelo bot usa essa conta — o dinheiro vai direto para a loja.'); reload(); };
  const saveReminder = async () => { await api.saveReminderConfig({ owner_whatsapp: ownerWa, owner_email: ownerEmail }); alert('Lembrete salvo.'); reload(); };
  const changePass = async () => {
    const r = await api.changePassword({ current_password: curPass, new_password: newPass });
    alert(r.ok ? 'Senha trocada. Outras sessões foram encerradas.' : (r.error || 'Não foi possível trocar a senha.'));
    setCurPass(''); setNewPass('');
  };
  const deleteAccount = async () => {
    const r = await api.deleteMyAccount({ confirm: 'EXCLUIR', current_password: delPass });
    if (r && r.deleted) { api.setToken(null); window.location.reload(); }
    else alert(r?.error || 'Não foi possível cancelar a conta.');
  };
  return (
    <div>
      <h3>Ajustes da plataforma</h3>
      <div className="row"><input placeholder="Nome da loja" value={storeName} onChange={e => setStoreName(e.target.value)} /></div>
      <div className="row">
        <input type="number" placeholder="Preço promo (R$)" value={promo} onChange={e => setPromo(e.target.value)} />
        <input type="number" placeholder="Preço depois (R$)" value={regular} onChange={e => setRegular(e.target.value)} />
        <input type="number" placeholder="Bot extra (R$/mês)" value={extra} onChange={e => setExtra(e.target.value)} />
      </div>
      <button className="cta" onClick={saveSettings}>Salvar ajustes</button>
      <h3>Pagamento — Mercado Pago (simulado)</h3>
      <p className="small">O bot gera o Pix na hora de fechar a venda usando a conta da loja. Sem o token do Mercado Pago configurado no servidor, é só simulação — nenhuma cobrança real acontece.</p>
      <div className="row">
        <select value={provider} onChange={e => setProvider(e.target.value)}><option value="mercadopago">Mercado Pago</option><option value="asaas">Asaas</option><option value="pagbank">PagBank</option><option value="pix_direto">Pix direto</option><option value="outro">Outro</option></select>
        <input placeholder="Chave Pix da loja" value={pixKey} onChange={e => setPixKey(e.target.value)} />
        <button onClick={savePayment}>Salvar pagamento</button>
      </div>
      <h3>Lembrete ao dono (Pendentes)</h3>
      <div className="row"><input placeholder="WhatsApp do dono" value={ownerWa} onChange={e => setOwnerWa(e.target.value)} /><input placeholder="E-mail do dono" value={ownerEmail} onChange={e => setOwnerEmail(e.target.value)} /><button onClick={saveReminder}>Salvar lembrete</button></div>
      <h3>Minha conta</h3>
      <div className="row"><input type="password" placeholder="Senha atual" value={curPass} onChange={e => setCurPass(e.target.value)} /><input type="password" placeholder="Senha nova" value={newPass} onChange={e => setNewPass(e.target.value)} /><button onClick={changePass}>Trocar senha</button></div>
      <div className="row"><input type="password" placeholder="Senha atual para confirmar" value={delPass} onChange={e => setDelPass(e.target.value)} /><button className="danger" onClick={deleteAccount}>Cancelar e excluir minha conta (digite EXCLUIR na confirmação)</button></div>
      <p className="small">Para cancelar, confirme digitando EXCLUIR + a senha atual. Depois de cancelar, dá para criar uma conta principal nova.</p>
      <h3>Usuários</h3>
      <p className="small">Seu acesso foi liberado pela DK depois da compra confirmada. Para liberar outro robô, mudar seu plano ou redefinir sua senha, fale com a DK — o acesso de lojista é gerenciado na Área do dono.</p>
    </div>
  );
}

// ---------- Área do dono (DK) — só role 'dono' ----------
// Lista de lojistas com perfil, plano e robôs liberados. O dono atualiza o
// perfil (salva na hora e reflete no CRM do lojista), cria/bloqueia o acesso
// e redefine a senha, e ativa robôs para o lojista (o extra aumenta sozinho
// a quantidade de robôs liberados dele). O lojista nunca vê esta tela.
const BOT_MODULES = ['atendimento', 'agenda', 'fichas', 'catalogo', 'financeiro', 'disparo'];
function OwnerPanel() {
  const [summary, setSummary] = useState(null);
  const [lojistas, setLojistas] = useState([]);
  const [msg, setMsg] = useState('');
  const [f, setF] = useState({ name: '', store_name: '', email: '', whatsapp: '', password: '', plan: 'teste', plan_price: 97, plan_phase: 'promo', bots_allowed: 1, purchase_confirmed: false });
  const [saved, setSaved] = useState({});
  const [botForm, setBotForm] = useState({});
  const [tempPass, setTempPass] = useState({});

  const load = async () => {
    const sm = await api.ownerSummaryData();
    if (sm && !sm.error) setSummary(sm);
    const lj = await api.listLojistas();
    if (lj && !lj.error) setLojistas(lj.lojistas || []);
  };
  useEffect(() => { load(); }, []);

  const saveField = async (id, field, value) => {
    const r = await api.updateLojista(id, { [field]: value });
    if (r && r.error) { setMsg(r.error); return; }
    setSaved(s => ({ ...s, [`${id}-${field}`]: 'Salvo ✓' }));
    setTimeout(() => setSaved(s => ({ ...s, [`${id}-${field}`]: '' })), 2000);
    setLojistas(ls => ls.map(l => (l.id === id ? { ...l, ...r.lojista } : l)));
  };
  const create = async () => {
    if (!f.purchase_confirmed) { setMsg('Só crie o acesso depois da compra/mensalidade confirmada. Marque a confirmação de compra.'); return; }
    const r = await api.createLojista(f);
    if (r && r.error) { setMsg(r.error); return; }
    setMsg(`Acesso criado para ${r.lojista.store_name || r.lojista.name} (${r.lojista.email}).`);
    setF({ name: '', store_name: '', email: '', whatsapp: '', password: '', plan: 'teste', plan_price: 97, plan_phase: 'promo', bots_allowed: 1, purchase_confirmed: false });
    load();
  };
  const toggleBlock = async (l) => {
    const r = await api.blockLojista(l.id, l.access_blocked ? 0 : 1);
    if (r && r.error) { setMsg(r.error); return; }
    setMsg(r.lojista.access_blocked ? `Acesso de ${l.store_name || l.name} bloqueado.` : `Acesso de ${l.store_name || l.name} liberado.`);
    load();
  };
  const resetPass = async (l) => {
    const r = await api.resetLojistaPassword(l.id, {});
    if (r && r.error) { setMsg(r.error); return; }
    setTempPass(t => ({ ...t, [l.id]: r.temporary_password }));
  };
  const activateBot = async (l) => {
    const bf = botForm[l.id] || {};
    if (!bf.name || !bf.name.trim()) { setMsg('Dê um nome para o robô.'); return; }
    const r = await api.activateBotForLojista(l.id, { name: bf.name.trim(), whatsapp_number: bf.whatsapp_number || null, purpose: bf.purpose || null, prompt: bf.prompt || null, modules: bf.modules || [] });
    if (r && r.error) { setMsg(r.error); return; }
    setMsg(`Robô "${r.bot.name}" ativado para ${l.store_name || l.name}. Robôs liberados agora: ${r.lojista.bots_allowed}.`);
    setBotForm(b => ({ ...b, [l.id]: {} }));
    load();
  };
  const toggleModule = (lojistaId, mod) => {
    setBotForm(b => {
      const cur = b[lojistaId] || {};
      const mods = cur.modules || [];
      return { ...b, [lojistaId]: { ...cur, modules: mods.includes(mod) ? mods.filter(m => m !== mod) : [...mods, mod] } };
    });
  };

  return (
    <main className="modules">
      <h1>Área do dono — DK</h1>
      <p className="small">Só você (dono) vê esta área. O lojista vê só o próprio CRM, nunca isto nem os dados de outro lojista.</p>
      {summary && (
        <div className="stats">
          <div className="stat"><span>Lojistas</span><strong>{summary.total_lojistas}</strong><small>{summary.em_teste} em teste · {summary.ativos} ativos · {summary.cancelados} cancelados</small></div>
          <div className="stat"><span>Receita mensal (ativos)</span><strong>{BRL(summary.receita_mensal_ativos)}</strong></div>
          <div className="stat"><span>Robôs liberados</span><strong>{summary.total_bots_liberados}</strong></div>
        </div>
      )}
      {msg && <p className="small">{msg}</p>}
      <h2>Criar acesso de lojista</h2>
      <p className="small">O acesso só é criado depois da compra/mensalidade confirmada. Sem cadastro livre.</p>
      <div className="card">
        <div className="row"><input placeholder="Nome do responsável" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
        <div className="row"><input placeholder="Nome da loja" value={f.store_name} onChange={e => setF({ ...f, store_name: e.target.value })} /></div>
        <div className="row"><input placeholder="E-mail do lojista" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /><input placeholder="WhatsApp (contato)" value={f.whatsapp} onChange={e => setF({ ...f, whatsapp: e.target.value })} /></div>
        <div className="row"><input type="password" placeholder="Senha inicial do lojista" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></div>
        <div className="row">
          <select value={f.plan} onChange={e => setF({ ...f, plan: e.target.value })}><option value="teste">Plano: teste</option><option value="ativo">Plano: ativo</option><option value="cancelado">Plano: cancelado</option></select>
          <input type="number" placeholder="Mensalidade (R$)" value={f.plan_price} onChange={e => setF({ ...f, plan_price: e.target.value })} />
          <select value={f.plan_phase} onChange={e => setF({ ...f, plan_phase: e.target.value })}><option value="promo">Fase: promo (R$ 97)</option><option value="regular">Fase: regular (R$ 197)</option></select>
          <input type="number" min="1" placeholder="Robôs liberados" value={f.bots_allowed} onChange={e => setF({ ...f, bots_allowed: e.target.value })} />
        </div>
        <label className="item"><input type="checkbox" checked={f.purchase_confirmed} onChange={e => setF({ ...f, purchase_confirmed: e.target.checked })} /> Compra/mensalidade confirmada — liberar o acesso (obrigatório)</label>
        <button className="cta" onClick={create}>Criar acesso do lojista</button>
      </div>
      <h2>Lojistas ({lojistas.length})</h2>
      {lojistas.length === 0 && <p className="small">Nenhum lojista ainda. Crie o acesso acima depois da compra confirmada.</p>}
      {lojistas.map(l => {
        const bf = botForm[l.id] || {};
        return (
          <div key={l.id} className="card owner-card">
            <h3>{l.store_name || '(sem nome da loja)'} — {l.name}</h3>
            <p className="small">{l.email} · {l.whatsapp || 'sem WhatsApp'} · Plano: <strong>{l.plan}</strong> ({l.plan_phase === 'promo' ? 'R$ 97 — 3 primeiros meses' : 'R$ 197'}) · Mensalidade: {BRL(l.plan_price)} · Robôs liberados: <strong>{l.bots_released} de {l.bots_allowed}</strong> · {l.access_blocked ? '⛔ Acesso bloqueado' : 'Acesso liberado'}</p>
            <div className="row"><input placeholder="Nome da loja" defaultValue={l.store_name || ''} onBlur={e => { if (e.target.value !== (l.store_name || '')) saveField(l.id, 'store_name', e.target.value); }} /><input placeholder="Responsável" defaultValue={l.name} onBlur={e => { if (e.target.value !== l.name) saveField(l.id, 'name', e.target.value); }} /></div>
            <div className="row"><input placeholder="Contato (WhatsApp)" defaultValue={l.whatsapp || ''} onBlur={e => { if (e.target.value !== (l.whatsapp || '')) saveField(l.id, 'whatsapp', e.target.value); }} /><input placeholder="E-mail" defaultValue={l.email} onBlur={e => { if (e.target.value !== l.email) saveField(l.id, 'email', e.target.value); }} /></div>
            <div className="row">
              <select defaultValue={l.plan} onChange={e => saveField(l.id, 'plan', e.target.value)}><option value="teste">teste</option><option value="ativo">ativo</option><option value="cancelado">cancelado</option></select>
              <select defaultValue={l.plan_phase} onChange={e => saveField(l.id, 'plan_phase', e.target.value)}><option value="promo">promo (R$ 97)</option><option value="regular">regular (R$ 197)</option></select>
              <input type="number" placeholder="Mensalidade (R$)" defaultValue={l.plan_price} onBlur={e => { if (Number(e.target.value) !== Number(l.plan_price)) saveField(l.id, 'plan_price', Number(e.target.value)); }} />
              <input type="number" min="1" placeholder="Robôs liberados" defaultValue={l.bots_allowed} onBlur={e => { if (Number(e.target.value) !== Number(l.bots_allowed)) saveField(l.id, 'bots_allowed', Number(e.target.value)); }} />
            </div>
            <p className="small">Os campos acima salvam sozinhos quando você sai do campo (ou muda o plano). {saved[`${l.id}-store_name`] || saved[`${l.id}-name`] || saved[`${l.id}-plan`] || saved[`${l.id}-plan_price`] || saved[`${l.id}-bots_allowed`] || ''}</p>
            <div className="row">
              <button onClick={() => toggleBlock(l)}>{l.access_blocked ? 'Liberar acesso' : 'Bloquear acesso'}</button>
              <button onClick={() => resetPass(l)}>Redefinir senha</button>
              <DeleteBtn label="🗑 Excluir lojista" onDelete={async () => { const r = await api.deleteLojista(l.id); if (r && r.error) setMsg(r.error); else { setMsg('Lojista excluído.'); load(); } }} />
            </div>
            {tempPass[l.id] && <p className="small">Senha nova de {l.store_name || l.name}: <strong>{tempPass[l.id]}</strong> — anote e passe ao lojista, ela não aparece de novo.</p>}
            <h3>Ativar robô para este lojista</h3>
            <p className="small">Ativar um robô extra aumenta sozinho os robôs liberados dele (de {l.bots_allowed} para {l.bots_allowed + 1}).</p>
            <div className="row"><input placeholder="Nome do robô (ex.: Bot piercing)" value={bf.name || ''} onChange={e => setBotForm(b => ({ ...b, [l.id]: { ...bf, name: e.target.value } }))} /></div>
            <div className="row"><input placeholder="WhatsApp do robô (número dedicado)" value={bf.whatsapp_number || ''} onChange={e => setBotForm(b => ({ ...b, [l.id]: { ...bf, whatsapp_number: e.target.value } }))} /></div>
            <div className="row"><input placeholder="Para que serve? (ex.: só orçamento de piercing)" value={bf.purpose || ''} onChange={e => setBotForm(b => ({ ...b, [l.id]: { ...bf, purpose: e.target.value } }))} /></div>
            <div className="row"><textarea placeholder="Texto de conversa do robô (prompt)" rows={2} value={bf.prompt || ''} onChange={e => setBotForm(b => ({ ...b, [l.id]: { ...bf, prompt: e.target.value } }))} /></div>
            <div className="row"><span className="small">Módulos do robô:</span>{BOT_MODULES.map(m => <label key={m} className="chip"><input type="checkbox" checked={(bf.modules || []).includes(m)} onChange={() => toggleModule(l.id, m)} /> {m}</label>)}</div>
            <button className="cta" onClick={() => activateBot(l)}>Ativar robô para este lojista</button>
          </div>
        );
      })}
    </main>
  );
}

// ---------- Meta Ads ----------
function MetaAdsTab({ meta, reload }) {
  const config = meta?.config || {};
  const events = meta?.events || [];
  const [account, setAccount] = useState(config.business_account || '');
  const [pixel, setPixel] = useState(config.pixel_id || '');
  const [token, setToken] = useState('');
  const [evName, setEvName] = useState('');
  const [evEvent, setEvEvent] = useState('conversa_iniciada');
  const [evValue, setEvValue] = useState('');
  const [evAd, setEvAd] = useState('');
  const save = async () => {
    if (!account.trim() || !pixel.trim()) { alert('Preencha a conta do Meta Business e o ID do Pixel / conjunto de dados.'); return; }
    await api.saveMetaAdsConfig({ business_account: account, pixel_id: pixel, access_token: token || undefined });
    setToken('');
    alert(config.connected ? 'Configuração do Meta Ads salva.' : 'Meta Ads conectado (simulação no pacote — sem token real da Meta, os eventos só são registrados).');
    reload();
  };
  const sendTest = async () => {
    if (!evName.trim()) { alert('Digite o nome do cliente.'); return; }
    await api.sendMetaAdsEvent({ client_name: evName, event_name: evEvent, value: Number(evValue || 0), ad_name: evAd || undefined });
    setEvName(''); setEvValue(''); setEvAd('');
    alert('Evento registrado. Sem token real da Meta, ele fica como “simulado”.');
    reload();
  };
  return (
    <div>
      <h3>Conectar Meta Ads</h3>
      <p className="small">Anúncio Click to WhatsApp → a pessoa chama no WhatsApp → o bot DK atende → venda fechada → o CRM avisa a Meta pela API de Conversões, para a Meta saber qual anúncio vende.</p>
      <p className="small"><strong>Como funciona:</strong> 1) a pessoa clica no anúncio · 2) cai no WhatsApp e o bot atende na hora · 3) o bot passa o orçamento ou fecha a venda · 4) o CRM manda o evento para a Meta.</p>
      <p className="small"><strong>Eventos:</strong> Conversa iniciada · Orçamento pedido · Venda fechada (Purchase, com o valor).</p>
      <p className="small">⚠️ <strong>Conexão simulada neste pacote:</strong> sem o token real da Meta, os eventos só são registrados aqui. Para ligar de verdade: ID do Pixel no site + token da API de Conversões no servidor (ver README).</p>
      <p className="small">🔒 <strong>Privacidade:</strong> nome e número vão para a Meta criptografados (hash SHA-256), nunca abertos.</p>
      <h3>Status: {config.connected ? 'Conectado (simulação)' : 'Não conectado'}</h3>
      <div className="row"><input placeholder="Conta do Meta Business" value={account} onChange={e => setAccount(e.target.value)} /></div>
      <div className="row"><input placeholder="ID do Pixel / conjunto de dados" value={pixel} onChange={e => setPixel(e.target.value)} /></div>
      <div className="row"><input type="password" placeholder="Token da API de Conversões (nunca é mostrado)" value={token} onChange={e => setToken(e.target.value)} /></div>
      <p className="small">{config.token_set ? 'Há um token salvo (valor nunca exibido). Deixe em branco para manter o atual.' : 'Nenhum token salvo ainda.'}</p>
      <button className="cta" onClick={save}>{config.connected ? 'Salvar alterações' : 'Conectar'}</button>
      {config.connected && <button onClick={async () => { await api.disconnectMetaAds(); reload(); }}>Desconectar</button>}
      <h3>Eventos enviados</h3>
      <p>{meta?.salesFromAds || 0} venda(s) vindas de anúncio, somando {BRL(meta?.salesTotal || 0)}</p>
      {events.map(e => <div key={e.id} className="item">{e.client_name} — {e.event_label} {e.value ? `— ${BRL(e.value)}` : ''} {e.ad_name ? `— ${e.ad_name}` : ''} — {e.status}</div>)}
      <h3>Registrar evento de teste</h3>
      <div className="row"><input placeholder="Nome do cliente" value={evName} onChange={e => setEvName(e.target.value)} /></div>
      <div className="row">
        <select value={evEvent} onChange={e => setEvEvent(e.target.value)}>
          <option value="conversa_iniciada">Conversa iniciada</option>
          <option value="orcamento_pedido">Orçamento pedido</option>
          <option value="venda_fechada">Venda fechada (Purchase)</option>
        </select>
        <input placeholder="Valor (só p/ venda)" value={evValue} onChange={e => setEvValue(e.target.value)} />
        <input placeholder="Nome do anúncio" value={evAd} onChange={e => setEvAd(e.target.value)} />
      </div>
      <button onClick={sendTest}>Registrar evento</button>
    </div>
  );
}

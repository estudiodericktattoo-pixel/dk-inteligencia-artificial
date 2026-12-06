// DK Inteligência Artificial — interface
// Página de vendas + simulador do bot + CRM + painel do dono + Workshop + fichas.
// O bot pergunta a área primeiro e depois conversa naquela área.
// O follow-up é separado por bot e fica no CRM, em Pendentes / Sem resposta.
import React, { useEffect, useState } from 'react';
import { api } from './api.js';

const AREAS = ['tatuagem', 'piercing', 'estetica', 'loja', 'mecanico', 'empresa'];

export default function App() {
  const [role, setRole] = useState('visitante'); // visitante | dono | lojista
  const [view, setView] = useState('vendas');   // vendas | simulador | crm | dono | workshop
  const [category, setCategory] = useState('tatuagem');
  const [data, setData] = useState(null);
  const [fin, setFin] = useState(null);

  const load = async () => {
    setData(await api.overview());
    setFin(await api.financialSummary());
  };
  useEffect(() => { load(); }, []);

  const pending = (data?.pending || []).length;
  const followupsDue = (data?.followups || []).filter(f => f.status === 'aguardando').length;
  const settings = data?.settings || { promo_price: 97, regular_price: 197, promo_months: 3, extra_bot_price: 29 };

  return (
    <div>
      <header className="topbar">
        <div className="brand"><span className="logo">DK</span> DK Inteligência Artificial</div>
        <div className="rolebar">
          Entrar como:
          <button className={role === 'visitante' ? 'active' : ''} onClick={() => { setRole('visitante'); setView('vendas'); }}>Visitante</button>
          <button className={role === 'dono' ? 'active' : ''} onClick={() => { setRole('dono'); setView('dono'); }}>Dono — DK</button>
          <button className={role === 'lojista' ? 'active' : ''} onClick={() => { setRole('lojista'); setView('crm'); }}>Lojista</button>
        </div>
      </header>

      <div className="catbar">
        <span>Categoria da apresentação:</span>
        {AREAS.map(a => (
          <button key={a} className={category === a ? 'active' : ''} onClick={() => setCategory(a)}>{a}</button>
        ))}
      </div>

      {pending > 0 && (
        <div className="alert-blink">
          {pending} pessoa(s) esperando resposta{ followupsDue > 0 ? ` · ${followupsDue} follow-up(s) pronto(s) pra disparar` : '' }
          <button onClick={() => setView('crm')}>Ver quem está esperando</button>
        </div>
      )}

      <nav className="nav">
        <button onClick={() => setView('vendas')}>Vendas</button>
        <button onClick={() => setView('simulador')}>Simulador do bot</button>
        {(role !== 'visitante') && <button onClick={() => setView('crm')}>CRM {pending > 0 && <span className="badge">{pending}</span>}</button>}
        {role === 'dono' && <button onClick={() => setView('dono')}>Painel do dono</button>}
        <button onClick={() => setView('workshop')}>Workshop</button>
      </nav>

      {view === 'vendas' && <Sales settings={settings} category={category} onStart={() => setView('simulador')} />}
      {view === 'simulador' && <Simulator bots={data?.bots || []} />}
      {view === 'crm' && data && <CRM data={data} fin={fin} reload={load} />}
      {view === 'dono' && data && <Owner data={data} fin={fin} reload={load} />}
      {view === 'workshop' && data && <Workshop data={data} reload={load} />}
      <footer>DK Inteligência Artificial · Falado: Deca · Escrito: DK</footer>
    </div>
  );
}

function Sales({ settings, category, onStart }) {
  return (
    <section className="hero">
      <h1>DK Inteligência Artificial · Para lojistas</h1>
      <p>Seu bot atende no WhatsApp na hora, mesmo quando você está trabalhando — e segura o cliente sem ele fechar com outro.</p>
      <p className="pill">Categoria: {category} · Tatuagem e piercing são só exemplos — serve para qualquer profissão.</p>
      <div className="price">
        <div><strong>R$ {settings.promo_price}/mês</strong><span> nos {settings.promo_months} primeiros meses</span></div>
        <div>Depois: <strong>R$ {settings.regular_price}/mês</strong></div>
        <div>7 dias grátis · Bot extra opcional (+R$ {settings.extra_bot_price}/mês) · Suporte 100% disponível</div>
      </div>
      <button className="cta" onClick={onStart}>Testar o bot agora</button>
      <p className="small">O follow-up é separado por bot e fica no CRM, em Pendentes / Sem resposta.</p>
    </section>
  );
}

function Simulator({ bots }) {
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Oi! Aqui é a DK Inteligência Artificial. Pra qual área seria o seu atendimento? Pode ser tatuagem, piercing, estética, loja, mecânico ou empresa.' }]);
  const [text, setText] = useState('');
  const [area, setArea] = useState(null);
  const [botId, setBotId] = useState('');

  const send = async () => {
    if (!text.trim()) return;
    const userText = text; setText('');
    setMsgs(m => [...m, { from: 'voce', text: userText }]);
    const out = await api.botReply({ text: userText, bot_id: botId || null, area });
    if (out.area) setArea(out.area);
    let reply = out.reply || 'Não consegui responder agora. Tenta de novo?';
    if (out.products && out.products.length) {
      reply += '\n' + out.products.map(p => `• ${p.name} — R$ ${Number(p.price).toFixed(2)}`).join('\n');
    }
    setMsgs(m => [...m, { from: 'bot', text: reply, area: out.area }]);
  };

  return (
    <section className="card">
      <h2>Simulador do bot</h2>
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
          </div>
        ))}
      </div>
      <div className="row">
        <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()}
          placeholder="Escreva aqui... (o bot também escuta áudio e lê imagem no WhatsApp de verdade)" />
        <button className="cta" onClick={send}>Enviar</button>
      </div>
      <p className="small">Dica: escreva “quero trágus” e veja o bot mandar só as joias de trágus, nunca as de boca.</p>
    </section>
  );
}

function CRM({ data, fin, reload }) {
  const [tab, setTab] = useState('pendentes');
  const tabs = ['pendentes', 'clientes', 'pedidos', 'agenda', 'cobranca', 'catalogo', 'portfolio', 'financeiro', 'fichas', 'bots', 'meta-ads', 'disparo'];
  return (
    <section className="card">
      <h2>Meu CRM</h2>
      <div className="tabs">{tabs.map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === 'pendentes' && (
        <div>
          <h3>Pendentes / Sem resposta {data.pending.length > 0 && <span className="badge blink">{data.pending.length}</span>}</h3>
          {data.pending.length === 0 && <p>Ninguém esperando agora.</p>}
          {data.pending.map(p => (
            <div key={p.id} className="item">
              <strong>{p.name}</strong> — “{p.message}”
              <button onClick={async () => { await api.update('pending_replies', p.id, { status: 'respondido' }); reload(); }}>Respondi</button>
            </div>
          ))}
          <button onClick={async () => { await api.runReminders(); alert('Lembrete automático verificado.'); reload(); }}>Testar lembrete automático agora</button>
          <button onClick={async () => { const r = await api.ownerSummary(); alert(r.message); }}>Mandar resumo no meu WhatsApp</button>

          <h3>Follow-up automático — separado por bot</h3>
          {(data.bots || []).map(b => (
            <div key={b.id} className="item">
              <strong>{b.name}</strong> — a cada {b.followup_hours}h sem retorno
              <div className="small">{b.followup_message}</div>
              <div>
                {data.followups.filter(f => f.bot_id === b.id).map(f => (
                  <span key={f.id} className="chip">{f.client_name} ({f.status})
                    <button onClick={async () => { await api.sendFollowup(f.id); reload(); }}>Enviar agora</button>
                  </span>
                ))}
              </div>
            </div>
          ))}
          <p className="small">Follow-up do bot principal (geral):</p>
          {data.followups.filter(f => !f.bot_id).map(f => (
            <span key={f.id} className="chip">{f.client_name} ({f.status})
              <button onClick={async () => { await api.sendFollowup(f.id); reload(); }}>Enviar agora</button>
            </span>
          ))}
        </div>
      )}

      {tab === 'clientes' && <SimpleList title="Clientes" items={data.clients} fields={['name', 'whatsapp', 'area', 'stage']} />}
      {tab === 'pedidos' && <SimpleList title="Pedidos" items={data.orders} fields={['description', 'value', 'status', 'origin']} />}
      {tab === 'agenda' && <SimpleList title="Agenda" items={data.appointments} fields={['client_name', 'date', 'time', 'status']} />}
      {tab === 'cobranca' && <SimpleList title="Cobrança" items={data.charges} fields={['description', 'value', 'due_date', 'method', 'status']} />}
      {tab === 'catalogo' && <SimpleList title="Catálogo (o lojista cadastra e é responsável pelas imagens)" items={data.catalog} fields={['name', 'location', 'price', 'available']} />}
      {tab === 'portfolio' && <SimpleList title="Portfólio" items={data.portfolio} fields={['title', 'description']} />}

      {tab === 'financeiro' && fin && (
        <div>
          <h3>Financeiro</h3>
          <p>Hoje — entrou: R$ {fin.today.entrada.toFixed(2)} · saiu: R$ {fin.today.saida.toFixed(2)}</p>
          <p>No mês — entrou: R$ {fin.month.entrada.toFixed(2)} · saiu: R$ {fin.month.saida.toFixed(2)} · saldo: R$ {(fin.month.entrada - fin.month.saida).toFixed(2)}</p>
          <p>Quanto a IA vendeu: R$ {Number(fin.aiSold).toFixed(2)}</p>
          <p className="small">A IA gera o Pix/link na hora de fechar, usando a conta de pagamento do lojista. A venda nasce “aguardando pagamento” e só entra no total quando o Pix confirma. Não há conexão direta com banco.</p>
          {data.financial.map(f => (
            <div key={f.id} className="item">{f.kind === 'entrada' ? 'Entrada' : 'Saída'} — {f.description} — R$ {Number(f.value).toFixed(2)} — {f.status}
              {f.status === 'pendente' && <button onClick={async () => { await api.confirmEntry(f.id); reload(); }}>Confirmar recebimento</button>}
            </div>
          ))}
        </div>
      )}

      {tab === 'fichas' && (
        <div>
          <h3>Fichas de anamnese e de menor de idade</h3>
          <p className="small">Perguntas de saúde com Sim/Não — se Sim, abre o campo do detalhe. Foto da identidade (RG/CPF), assinatura desenhada na tela e confirmação por Face ID/digital. Nome completo uma vez só. Sem assinatura do responsável, o menor NÃO é atendido.</p>
          {data.anamnesis.map(a => <div key={a.id} className="item">Anamnese — {a.full_name} — {a.status}</div>)}
          {data.minorForms.map(m => <div key={m.id} className="item">Menor — {m.minor_name} (responsável: {m.guardian_name}) — {m.authorized ? 'autorizado' : 'NÃO ATENDER — sem assinatura'}</div>)}
        </div>
      )}

      {tab === 'meta-ads' && <MetaAdsTab meta={data.metaAds} reload={reload} />}

      {tab === 'disparo' && <BroadcastTab broadcasts={data.broadcasts} clients={data.clients} reload={reload} />}

      {tab === 'bots' && (
        <div>
          <h3>Bots do cliente</h3>
          <p className="small">Plano base: 1 bot. Bots extras são opcionais — o cliente contrata se precisar. Nomes são editáveis.</p>
          {data.bots.map(b => (
            <div key={b.id} className="item">
              <strong>{b.name}</strong> — {b.purpose} — {b.enabled ? 'ligado' : 'desligado'} — follow-up a cada {b.followup_hours}h
              <button onClick={async () => { await api.update('bots', b.id, { enabled: b.enabled ? 0 : 1 }); reload(); }}>{b.enabled ? 'Desligar' : 'Ligar'}</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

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

  // Contatos de demonstração (mesmos do exemplo do protótipo) — a base de
  // clientes do pacote começa vazia; quando houver clientes, eles aparecem
  // junto e podem ser selecionados do mesmo jeito.
  const demoContacts = [
    { id: 'demo-ana', name: 'Ana', whatsapp: '' },
    { id: 'demo-carlos', name: 'Carlos', whatsapp: '' },
    { id: 'demo-beatriz', name: 'Beatriz', whatsapp: '' },
    { id: 'demo-fernanda', name: 'Fernanda', whatsapp: '' },
  ];
  const contacts = [...(clients || []).map(c => ({ id: `c-${c.id}`, client_id: c.id, name: c.name, whatsapp: c.whatsapp || '' })), ...demoContacts];
  const filtered = contacts.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));
  const selectedList = contacts.filter(c => selected[c.id]);
  const defaultText = templateTypes[type]?.defaultText || '';
  const preview = (message.trim() || defaultText).replace('{nome}', 'Ana');

  const toggle = (id) => setSelected(s => ({ ...s, [id]: !s[id] }));
  const selectAll = () => setSelected(Object.fromEntries(filtered.map(c => [c.id, true])));
  const clearAll = () => setSelected({});

  const submit = async (action) => {
    if (!name.trim()) { alert('Dê um nome para a campanha.'); return; }
    if (selectedList.length === 0) { alert('Escolha pelo menos 1 cliente para receber a campanha.'); return; }
    if (action === 'agendar' && !scheduledAt) { alert('Para agendar, informe data e hora.'); return; }
    const res = await api.createBroadcast({
      name: name.trim(), template_type: type,
      message_text: message.trim() || defaultText,
      recipients: selectedList.map(c => ({ client_id: c.client_id || null, name: c.name, whatsapp: c.whatsapp || null })),
      action, scheduled_at: scheduledAt || undefined,
    });
    if (res.ok === false) { alert(res.error || 'Não foi possível salvar a campanha.'); return; }
    setName(''); setMessage(''); setSelected({}); setScheduledAt('');
    alert(action === 'enviar'
      ? 'Campanha enviada (simulação neste pacote — sem WhatsApp oficial, ninguém recebeu de verdade).'
      : action === 'agendar' ? 'Campanha agendada.' : 'Rascunho salvo.');
    reload();
  };

  return (
    <div>
      <h3>Disparo em massa / Campanhas</h3>
      <p className="small">Mande uma mensagem para vários clientes da base de uma vez — promoção, lembrete ou novidade — pela API oficial do WhatsApp (Meta). Depois veja quem recebeu, leu e respondeu.</p>
      <p className="small">⚠️ <strong>Regras da Meta:</strong></p>
      <ul className="small">
        {rules.map((r, i) => <li key={i}>{r}</li>)}
        {rules.length === 0 && <li>Só para quem já falou com a loja e autorizou; só mensagem modelo aprovada; limite por dia; spam pode bloquear o número.</li>}
      </ul>
      <p className="small">⚠️ <strong>Disparo simulado neste pacote:</strong> sem o WhatsApp oficial configurado, a campanha só é registrada aqui — ninguém recebe de verdade. Para ligar de verdade, precisa da API oficial da Meta, número só para o bot e o modelo de mensagem aprovado (ver README / docs/LIMITES.md).</p>

      <h3>Criar campanha</h3>
      <div className="row"><input placeholder="Nome da campanha (ex.: Promoção de fim de mês)" value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="row">
        <select value={type} onChange={e => { setType(e.target.value); setMessage(''); }}>
          {Object.entries(templateTypes).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          {Object.keys(templateTypes).length === 0 && <option value="promocao">Promoção</option>}
        </select>
      </div>
      <div className="row"><textarea placeholder="Mensagem modelo — use {nome} para o nome do cliente" value={message} onChange={e => setMessage(e.target.value)} rows={3} /></div>
      <p className="small">Prévia de como chega: “{preview}”</p>

      <h3>Quem recebe ({selectedList.length} selecionado(s))</h3>
      <div className="row"><input placeholder="Buscar cliente por nome..." value={search} onChange={e => setSearch(e.target.value)} /></div>
      <button onClick={selectAll}>Selecionar todos</button>
      <button onClick={clearAll}>Limpar</button>
      {filtered.length === 0 && <p className="small">Nenhum contato com esse nome.</p>}
      {filtered.map(c => (
        <label key={c.id} className="item" style={{ display: 'block' }}>
          <input type="checkbox" checked={!!selected[c.id]} onChange={() => toggle(c.id)} /> {c.name} {c.whatsapp ? `— ${c.whatsapp}` : '(contato de demonstração)'}
        </label>
      ))}
      <div className="row"><input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} /></div>
      <button className="cta" onClick={() => submit('enviar')}>Enviar agora</button>
      <button onClick={() => submit('agendar')}>Agendar</button>
      <button onClick={() => submit('rascunho')}>Salvar rascunho</button>

      <h3>Campanhas</h3>
      {campaigns.length === 0 && <p>Nenhuma campanha ainda.</p>}
      {campaigns.map(c => (
        <div key={c.id} className="item">
          <strong>{c.name}</strong> — {c.status}{c.simulated ? ' (simulação)' : ''} — {c.total_recipients} destinatário(s)
          {c.status === 'enviada' && <div className="small">Receberam: {c.delivered} · Leram: {c.read_count} · Responderam: {c.replied}</div>}
          {c.status === 'agendada' && <div className="small">Agendada para: {c.scheduled_at}</div>}
          <div className="small">{(c.recipients || []).map(r => `${r.client_name} (${r.status})`).join(' · ')}</div>
          {c.status !== 'enviada' && <button onClick={async () => { await api.sendBroadcast(c.id); reload(); }}>Enviar agora</button>}
          <button onClick={async () => { await api.deleteBroadcast(c.id); reload(); }}>Apagar</button>
        </div>
      ))}
    </div>
  );
}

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
      <p className="small">Anúncio Click to WhatsApp → a pessoa chama no WhatsApp → o bot DK atende → venda fechada → o CRM avisa a Meta pela API de Conversões, para a Meta aprender qual anúncio vende e mostrar ele para mais gente parecida com quem comprou. Sem isso, a Meta só sabe que clicaram; com isso, ela sabe que vendeu.</p>
      <p className="small"><strong>Como funciona:</strong> 1) a pessoa clica no anúncio · 2) cai no WhatsApp e o bot atende na hora · 3) o bot passa o orçamento ou fecha a venda · 4) o CRM manda o evento para a Meta.</p>
      <p className="small"><strong>Eventos que o CRM envia:</strong> Conversa iniciada (clicou e chamou) · Orçamento pedido · Venda fechada (Purchase, com o valor).</p>
      <p className="small">⚠️ <strong>Conexão simulada neste pacote:</strong> sem o token real da Meta, os eventos só são registrados aqui, não chegam na Meta de verdade. Para ligar de verdade, preencha o token da API de Conversões e o Pixel real (ver README / docs/LIMITES.md).</p>
      <p className="small">🔒 <strong>Privacidade:</strong> nome e número do cliente vão para a Meta criptografados (hash SHA-256), nunca abertos. Aqui no banco só guardamos o hash do WhatsApp.</p>

      <h3>Status: {config.connected ? 'Conectado (simulação)' : 'Não conectado'}</h3>
      <div className="row"><input placeholder="Conta do Meta Business" value={account} onChange={e => setAccount(e.target.value)} /></div>
      <div className="row"><input placeholder="ID do Pixel / conjunto de dados" value={pixel} onChange={e => setPixel(e.target.value)} /></div>
      <div className="row"><input type="password" placeholder="Token da API de Conversões (fica salvo; nunca é mostrado)" value={token} onChange={e => setToken(e.target.value)} /></div>
      <p className="small">{config.token_set ? 'Há um token salvo (valor nunca exibido). Deixe em branco para manter o atual.' : 'Nenhum token salvo ainda.'}</p>
      <button className="cta" onClick={save}>{config.connected ? 'Salvar alterações' : 'Conectar'}</button>
      {config.connected && <button onClick={async () => { await api.disconnectMetaAds(); reload(); }}>Desconectar</button>}

      <h3>Eventos enviados</h3>
      <p>{meta?.salesFromAds || 0} venda(s) vindas de anúncio, somando R$ {Number(meta?.salesTotal || 0).toFixed(2)}</p>
      {events.length === 0 && <p>Nenhum evento ainda.</p>}
      {events.map(e => (
        <div key={e.id} className="item">{e.client_name} — {e.event_label} {e.value ? `— R$ ${Number(e.value).toFixed(2)}` : ''} {e.ad_name ? `— ${e.ad_name}` : ''} — {e.status}</div>
      ))}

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

function SimpleList({ title, items, fields }) {
  return (
    <div>
      <h3>{title}</h3>
      {(!items || items.length === 0) && <p>Nada aqui ainda.</p>}
      {items.map((it, i) => (
        <div key={it.id || i} className="item">{fields.map(f => `${it[f] ?? ''}`).join(' · ')}</div>
      ))}
    </div>
  );
}

function Owner({ data, fin, reload }) {
  const settings = data.settings;
  const receita = (data.subscriptions || []).reduce((s, sub) => s + Number(sub.plan_price || 0), 0);
  return (
    <section className="card">
      <h2>Painel do dono — DK Inteligência Artificial</h2>
      <p>Lojistas: {data.subscriptions.length} · Receita estimada: R$ {receita.toFixed(2)}/mês</p>
      <p>Preço: R$ {settings.promo_price} nos {settings.promo_months} primeiros meses, depois R$ {settings.regular_price}.</p>
      <h3>Assinaturas</h3>
      {data.subscriptions.map(s => (
        <div key={s.id} className="item">{s.lojista_name} — R$ {Number(s.plan_price).toFixed(2)} — {s.phase} — {s.status}
          <button onClick={async () => { await api.update('subscriptions', s.id, { status: s.status === 'ativo' ? 'cancelado' : 'ativo' }); reload(); }}>{s.status === 'ativo' ? 'Cancelar' : 'Ativar'}</button>
        </div>
      ))}
      <h3>Lista de Interessados (Workshop)</h3>
      {data.workshopLeads.map(l => <div key={l.id} className="item">{l.name} — {l.whatsapp} — {l.studio || ''} {l.city || ''} — {l.status}</div>)}
      <h3>Entrega e nicho (por lojista)</h3>
      <p className="small">Escolha o nicho na entrega e ligue/desligue os módulos. Ex.: piercing/estética/tatuagem usa anamnese e menor de idade; mecânico usa só portfólio, sem anamnese.</p>
    </section>
  );
}

function Workshop({ data, reload }) {
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [studio, setStudio] = useState('');
  const [city, setCity] = useState('');
  const [interest, setInterest] = useState('');

  const add = async () => {
    if (!name.trim() || !whatsapp.trim()) { alert('Nome e WhatsApp são obrigatórios.'); return; }
    await api.add('workshop_leads', { name, whatsapp, studio, city, interest });
    setName(''); setWhatsapp(''); setStudio(''); setCity(''); setInterest('');
    reload();
  };
  const copyAll = () => {
    const txt = data.workshopLeads.map(l => `${l.name} — ${l.whatsapp}`).join('\n');
    navigator.clipboard.writeText(txt);
    alert('Nomes e WhatsApps copiados.');
  };

  return (
    <section className="card">
      <h2>Modo Workshop — Lista de Interessados</h2>
      <p className="small">Roteiro em 4 passos: 1) slides na TV · 2) simulador na categoria Tatuagem · 3) bot técnico para os alunos · 4) pegar o nome e o WhatsApp de quem se interessou.</p>
      <div className="row"><input placeholder="Nome" value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="row"><input placeholder="WhatsApp" value={whatsapp} onChange={e => setWhatsapp(e.target.value)} /></div>
      <div className="row"><input placeholder="Estúdio" value={studio} onChange={e => setStudio(e.target.value)} /></div>
      <div className="row"><input placeholder="Cidade" value={city} onChange={e => setCity(e.target.value)} /></div>
      <div className="row"><input placeholder="O que interessou?" value={interest} onChange={e => setInterest(e.target.value)} /></div>
      <button className="cta" onClick={add}>Adicionar na lista</button>
      <p>{data.workshopLeads.length} pessoa(s) na lista</p>
      {data.workshopLeads.map(l => (
        <div key={l.id} className="item">{l.name} — {l.whatsapp} — {l.studio || ''} {l.city || ''} — {l.interest || ''} — {l.status}
          <a href={`https://wa.me/${String(l.whatsapp).replace(/\D/g, '')}`} target="_blank" rel="noreferrer">Chamar no WhatsApp</a>
        </div>
      ))}
      <button onClick={copyAll}>Copiar todos os nomes e WhatsApps</button>
    </section>
  );
}

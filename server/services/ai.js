// IA do bot — DK Inteligência Artificial
// Usa a API da Anthropic (Muse) quando ANTHROPIC_API_KEY está configurada.
// Sem a chave, o bot responde por regras (modo de demonstração) — nunca inventa
// que a IA respondeu quando não respondeu.
// fetch global do Node 18+ (node-fetch v3 não funciona com require)

const AREAS = ['tatuagem', 'piercing', 'estetica', 'estética', 'loja', 'mecanico', 'mecânico', 'material', 'empresa'];

function detectArea(text) {
  const t = (text || '').toLowerCase();
  if (t.includes('tatuag') || t.includes('tattoo')) return 'tatuagem';
  if (t.includes('piercing') || t.includes('tragus') || t.includes('trágus') || t.includes('helix') || t.includes('orelha')) return 'piercing';
  if (t.includes('estetica') || t.includes('estética') || t.includes('limpeza de pele') || t.includes('sobrancelha')) return 'estetica';
  if (t.includes('mecanico') || t.includes('mecânico') || t.includes('carro') || t.includes('oleo') || t.includes('óleo') || t.includes('onix')) return 'mecanico';
  if (t.includes('material') || t.includes('kit')) return 'material';
  if (t.includes('loja') || t.includes('comprar')) return 'loja';
  return null;
}

function ruleReply({ text, area, bot, products }) {
  const t = (text || '').toLowerCase();
  if (area === 'tecnico') return techRuleReply(t);
  if (!area) {
    return {
      reply: 'Oi! Aqui é a DK Inteligência Artificial. Pra qual área seria o seu atendimento? Pode ser tatuagem, piercing, estética, loja, mecânico ou empresa.',
      area: null, needsArea: true, source: 'regras',
    };
  }
  if (products && products.length) {
    const lista = products.map(p => {
      const price = Number(p.price || 0);
      const d = Math.min(100, Math.max(0, Number(p.discount_percent || 0)));
      const final = +(price * (1 - d / 100)).toFixed(2);
      return d > 0
        ? `• ${p.name} — de R$ ${price.toFixed(2)} por R$ ${final.toFixed(2)}`
        : `• ${p.name} — R$ ${price.toFixed(2)}`;
    }).join('\n');
    return {
      reply: `Para ${area} eu tenho estas opções disponíveis:\n${lista}\nQuer que eu passe o valor e feche o pedido, ou só guardo o que você quer para o profissional te passar o orçamento depois?`,
      area, source: 'regras',
    };
  }
  if (t.includes('preço') || t.includes('preco') || t.includes('valor') || t.includes('quanto')) {
    return { reply: `Me fala o que você quer em ${area} — tamanho, local, modelo — que eu já te passo o valor e deixo tudo guardado para o profissional.`, area, source: 'regras' };
  }
  return {
    reply: `Entendi, é sobre ${area}. Me conta mais: o que você quer fazer, tamanho, local ou modelo? Eu já deixo tudo anotado para o profissional te responder com o orçamento, sem você precisar esperar.`,
    area, source: 'regras',
  };
}

async function aiReply({ text, area, bot, products, history = [] }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return ruleReply({ text, area, bot, products });

  const prompt = bot && bot.prompt ? bot.prompt : `Você é o bot de atendimento da DK Inteligência Artificial. Atenda com educação, em português, de forma curta. Área do cliente: ${area || 'a definir'}. Se o cliente perguntar preço, peça os detalhes e guarde as informações para o profissional passar o orçamento depois. Nunca invente preços. Catálogo disponível: ${(products || []).map(p => { const price = Number(p.price || 0); const d = Math.min(100, Math.max(0, Number(p.discount_percent || 0))); const final = +(price * (1 - d / 100)).toFixed(2); return `${p.name} (R$ ${final.toFixed(2)})`; }).join(', ') || 'nenhum'}.`;
  const system = prompt;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514', max_tokens: 500,
        system,
        messages: [...history, { role: 'user', content: text }],
      }),
    });
    const data = await res.json();
    const reply = data && data.content && data.content[0] && data.content[0].text;
    if (!reply) return ruleReply({ text, area, bot, products });
    return { reply, area, source: 'ia' };
  } catch (e) {
    return ruleReply({ text, area, bot, products });
  }
}

// Bot técnico sem chave de IA: respostas por regras para as dúvidas mais comuns.
// Para responder QUALQUER dúvida técnica livremente, ligue a IA (ANTHROPIC_API_KEY).
function techRuleReply(t) {
  if (t.includes('diluir') || t.includes('dilui')) {
    return { reply: 'Sobre diluir a tinta: o preto puro (linha) não se dilui — usa puro. Para sombreado, faça uma escala de cinzas (ex.: 3 tons: puro, 1 gota em 1/2 copo de água destilada, 1 gota em 1 copo cheio). Use sempre água destilada, nunca água da torneira. Se o traço está estourando, o problema costuma ser profundidade ou voltagem alta demais, não a diluição.', area: 'tecnico', source: 'regras' };
  }
  if (t.includes('estour')) {
    return { reply: 'Traço estourando (blowout): geralmente a agulha entrou fundo demais (além da derme) ou a voltagem/velocidade da mão está desencontrada. Ajuste: profundidade de 1 a 2 mm, pele esticada, voltagem mais baixa para linha (comece em ~6V e ajuste), mão firme e devagar. Não tem como apagar — só cobrir ou clarear depois de cicatrizado.', area: 'tecnico', source: 'regras' };
  }
  if (t.includes('sombread') || t.includes('sombra')) {
    return { reply: 'Sombreado: trabalhe com magnum (ex.: 7M1 ou 9M1), movimento de pêndulo, voltagem mais baixa que a da linha, e construa o tom em camadas — é melhor passar 2x leve do que 1x pesado. Para sombreado suave (whip shading), use agulha de 3RL com movimento rápido de chicote. Sempre dilua o preto para os tons de cinza.', area: 'tecnico', source: 'regras' };
  }
  if (t.includes('agulha')) {
    return { reply: 'Agulha: linha fina usa 3RL ou 5RL; linha grossa, 7RL a 14RL; preenchimento e sombra, magnum (M1) ou magnum curvada (RM). Agulha descartável, uso único, nunca reutilize. Confira sempre se a ponta não está torta antes de começar.', area: 'tecnico', source: 'regras' };
  }
  if (t.includes('voltagem') || t.includes('voltag')) {
    return { reply: 'Voltagem é referência, não regra: linha costuma ficar entre 6V e 8V, sombra entre 5V e 7V, dependendo da máquina. O certo é testar na pele sintética e ouvir o som da máquina: som constante e sem esforço. Se a pele está machucando muito, baixe a voltagem.', area: 'tecnico', source: 'regras' };
  }
  if (t.includes('cicatriz')) {
    return { reply: 'Cicatrização: película por 24 a 48h, depois lavar com sabonete neutro, hidratar com camada fina e não coçar nem arrancar casquinha. Evite sol, piscina e mar por ~15 dias. Se ficar vermelho, quente e com pus, procure um médico — pode ser infecção.', area: 'tecnico', source: 'regras' };
  }
  return { reply: 'Sou o bot técnico da DK. Sem a IA ligada, eu respondo as dúvidas mais comuns (diluir tinta, traço estourando, sombreado, agulha, voltagem, cicatrização). Para responder qualquer dúvida livremente, o dono precisa ligar a chave da IA no sistema. Me diga qual é a sua dúvida que eu tento ajudar com o que sei.', area: 'tecnico', source: 'regras' };
}

module.exports = { detectArea, ruleReply, aiReply, AREAS };

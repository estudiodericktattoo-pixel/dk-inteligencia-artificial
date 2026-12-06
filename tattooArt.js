// Arte com IA — DK
// O robô cria a imagem da arte que o cliente quer e manda automaticamente
// na conversa, SÓ como base para o tatuador adaptar e finalizar depois.
// Com OPENAI_API_KEY configurada, gera a imagem de verdade (DALL-E).
// Sem a chave, gera um esboço-base em SVG (traço fino, preto no branco)
// com a ideia do cliente — marcado como base, nunca como arte final.
// Nunca finge que gerou por IA quando usou o esboço.
async function generateArt({ idea, style, body_location }) {
  const key = process.env.OPENAI_API_KEY;
  if (key) {
    try {
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: `Tattoo flash design, fine line black ink on white background, tattoo stencil style: ${idea}. Style: ${style || 'traço fino'}. Body location: ${body_location || 'não informada'}. Clean, simple, no text, no watermark.`,
          n: 1, size: '1024x1024',
        }),
      });
      const data = await res.json();
      const url = data && data.data && data.data[0] && data.data[0].url;
      if (url) return { image_url: url, source: 'ia', note: 'Arte gerada por IA — base para o tatuador adaptar e finalizar.' };
    } catch (e) { console.error('geração de arte falhou, usando esboço-base:', e.message); }
  }
  // Esboço-base em SVG (sem chave de imagem): traço fino, ideia escrita,
  // para o tatuador usar como ponto de partida.
  const text = String(idea || 'arte').slice(0, 60).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#ffffff"/><circle cx="512" cy="420" r="260" fill="none" stroke="#1e1b2e" stroke-width="6"/><path d="M300 700 Q512 520 724 700" fill="none" stroke="#1e1b2e" stroke-width="6"/><text x="512" y="900" font-family="sans-serif" font-size="34" text-anchor="middle" fill="#4c1d95">${text}</text><text x="512" y="950" font-family="sans-serif" font-size="24" text-anchor="middle" fill="#888">Esboço-base — tatuador adapta e finaliza</text></svg>`;
  return {
    image_url: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
    source: 'esboco',
    note: 'Esboço-base gerado sem chave de imagem — ligue OPENAI_API_KEY para a arte gerada por IA de verdade.',
  };
}

module.exports = { generateArt };

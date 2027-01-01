// Raven.sh: o Raven vai até o lugar da vez no mapa, saindo do lugar em que a pessoa estava da última vez e passando pelos do meio.
// Toca uma vez, só quando o lugar aparece na tela; com "reduzir animações", já aparece no lugar certo.
const CHAVE = 'raven-sh-caminho'; // só para saber de onde ele vem; não é progresso e não vai para a conta
const ler = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
const guardar = id => { try { localStorage.setItem(CHAVE, id); } catch { /* sem armazenamento */ } };
const VELOCIDADE = 230; // px por segundo

/** lugares: [{ id, el }] na ordem do jogo. O bicho mora dentro do `el` da vez, e os outros servem de escala. */
export function andarNoMapa(bicho, lugares, atual, { olha = 1, aoAndar } = {}) {
  const ate = lugares.findIndex(l => l.id === atual), de = lugares.findIndex(l => l.id === ler());
  if (!bicho || ate < 0) return;
  if (de < 0 || de >= ate || document.documentElement.classList.contains('sem-movimento') || !bicho.animate || !window.IntersectionObserver) { guardar(atual); return; }
  let anims = [];
  const armar = () => {
    const fim = lugares[ate].el.getBoundingClientRect(), centro = r => [r.left + r.width / 2, r.top + r.height / 2], [fx, fy] = centro(fim);
    const pontos = lugares.slice(Math.max(de, ate - 3), ate).filter(l => l.el.offsetParent).map(l => { const [x, y] = centro(l.el.getBoundingClientRect()); return [x - fx, y - fy]; });
    if (!pontos.length) pontos.push([-200, 0]);
    pontos.push([0, 0]);
    const trechos = pontos.slice(1).map(([x, y], i) => Math.hypot(x - pontos[i][0], y - pontos[i][1])), total = trechos.reduce((a, b) => a + b, 0) || 1;
    let soma = 0; const quando = [0, ...trechos.map(t => Math.min(1, (soma += t) / total))]; quando[quando.length - 1] = 1;
    const tempo = { duration: Math.min(4200, Math.max(900, total / VELOCIDADE * 1000)), fill: 'backwards' };
    const vira = i => { const j = Math.min(i, pontos.length - 2), dx = pontos[j + 1][0] - pontos[j][0]; return dx * olha < -4 ? 'scaleX(-1)' : 'scaleX(1)'; };
    anims = [bicho.animate(pontos.map(([x, y], i) => ({ transform: `translate(${x}px, ${y}px)`, offset: quando[i], easing: 'ease-in-out' })), tempo),
      bicho.firstElementChild.animate(pontos.map((_, i) => ({ transform: vira(i), offset: quando[i], easing: 'step-end' })), tempo)];
  };
  armar(); anims.forEach(a => a.pause());
  const olho = new IntersectionObserver(vistos => {
    if (!vistos.some(v => v.isIntersecting)) return;
    olho.disconnect(); guardar(atual);
    anims.forEach(a => a.cancel()); armar(); // mede de novo: a página pode ter mudado de largura
    bicho.classList.add('andando'); aoAndar?.(anims[0].effect.getTiming().duration);
    anims[0].onfinish = () => bicho.classList.remove('andando');
  }, { rootMargin: '0px 0px -18% 0px' });
  olho.observe(lugares[ate].el);
}

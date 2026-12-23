// Raven.sh: os personagens, em retículo de fósforo (poucas cores e pontos, como nos monitores dos anos 80).
// Raven, corvo-comum, cuida dos sistemas; Patch, a pega-rabuda, traz alterações e conflitos;
// Relay, o pombo-correio, cuida das entregas. Todos piscam, seguem o ponteiro com o olho
// e reagem (feliz, pensa, fala, comemora, chega). Com "reduzir movimento", ficam parados.
// As imagens saem de ferramentas/arte/gerar_salas.py, em dois tamanhos: inteiro e metade (-p).
const PASTA = new URL('../../img/fosforo/', import.meta.url).href;

// medidas na imagem inteira: largura, altura, sobra embaixo dos pés e centro e raio do olho
const AVES = {
  raven: { w: 440, h: 300, pe: 13, olho: [342, 50, 7] },
  patch: { w: 440, h: 300, pe: 34, olho: [386.5, 62, 5.4] },
  relay: { w: 330, h: 270, pe: 13, olho: [252.5, 45, 5.6] },
};

function foto(nome, classe, d) {
  const img = document.createElement('img');
  img.className = classe; img.alt = ''; img.width = d.w; img.height = Math.trunc(d.h * (classe === 'aberta' ? 1.75 : 1)); img.decoding = 'async'; img.draggable = false;
  img.srcset = `${PASTA}${nome}-p.webp ${d.w / 2}w, ${PASTA}${nome}.webp ${d.w}w`;
  img.sizes = `${d.w / 2}px`;
  img.src = `${PASTA}${nome}.webp`;
  return img;
}

// grande: a ave no dobro do tamanho (só na entrada). direita: olha para a direita; o padrão é olhar para a esquerda,
// porque quase sempre ela pousa no canto direito do monitor e olha para o texto.
export function personagem(quem, classe = '') {
  const nome = AVES[quem] ? quem : 'raven', d = AVES[nome];
  const el = document.createElement('span');
  el.className = `personagem ${nome} ${classe}`.trim();
  el.setAttribute('aria-hidden', 'true');
  el.dataset.quem = nome;
  el.style.cssText = `--w:${d.w};--h:${d.h};--pe:${d.pe};--ox:${d.olho[0]};--oy:${d.olho[1]};--or:${d.olho[2]}`;
  const ave = document.createElement('span');
  ave.className = 'ave';
  const olho = document.createElement('span');
  olho.className = 'olho';
  olho.append(document.createElement('i'), document.createElement('b'));
  ave.append(foto(nome, 'fechada', d), foto(`${nome}-asas`, 'aberta', d), olho);
  if (/\bgrande\b/.test(classe)) ave.querySelectorAll('img').forEach(i => { i.sizes = `${d.w}px`; });
  el.append(ave);
  return el;
}

// Retrato pequeno (balões de fala, mapa, listas): o personagem dentro de uma moldura de monitor.
export function retratoVivo(quem, classe = '') {
  const s = document.createElement('span');
  s.className = `retrato retrato-${quem} ${classe}`.trim();
  s.setAttribute('aria-hidden', 'true');
  s.append(prepararPersonagem(personagem(quem)));
  return s;
}

// Reações: troca a classe por um instante (as animações ficam no CSS e somem com "reduzir movimento").
const REACOES = ['feliz', 'pensa', 'fala', 'comemora', 'chega'];
export function reagir(el, estado) {
  const alvo = el?.classList?.contains('personagem') ? el : el?.querySelector?.('.personagem');
  if (!alvo) return;
  alvo.classList.remove(...REACOES);
  void alvo.getBoundingClientRect();
  alvo.classList.add(estado);
  clearTimeout(alvo._reacao);
  alvo._reacao = setTimeout(() => alvo.classList.remove(estado), estado === 'comemora' ? 1600 : 1100);
}
export function reagirTodos(estado, raiz = document) { raiz.querySelectorAll('.personagem').forEach(p => reagir(p, estado)); }

function piscarAoAcaso(el) {
  const tique = () => {
    if (!el.isConnected) return;
    el.classList.add('piscando');
    setTimeout(() => el.classList.remove('piscando'), 160);
    el._pisca = setTimeout(tique, 2600 + Math.random() * 4200);
  };
  el._pisca = setTimeout(tique, 900 + Math.random() * 2400);
}
export function prepararPersonagem(el) { piscarAoAcaso(el); return el; }

// O olho de cada personagem acompanha o ponteiro (no máximo 1,5 px do desenho).
export function olhosSeguemPonteiro() {
  let pendente = false, ux = 0, uy = 0;
  addEventListener('pointermove', e => {
    ux = e.clientX; uy = e.clientY;
    if (pendente || document.documentElement.classList.contains('sem-movimento')) return;
    pendente = true;
    requestAnimationFrame(() => {
      pendente = false;
      document.querySelectorAll('.personagem .olho').forEach(o => {
        const r = o.getBoundingClientRect();
        if (!r.width) return;
        const dx = ux - (r.left + r.width / 2), dy = uy - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 120), lado = o.closest('.direita') ? 1 : -1; // espelhada: o x anda ao contrário
        o.style.setProperty('--dx', (dx / d) * k * lado); o.style.setProperty('--dy', (dy / d) * k);
      });
    });
  }, { passive: true });
}

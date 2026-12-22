// Raven.sh: os lugares do jogo. A sala do centro de computação (racks e luzinhas ao fundo)
// e o cabo que liga os consoles do mapa, recalculado a partir da posição real de cada console.
import { h, s } from './ui.js';

// Luzinhas dos racks sempre no mesmo lugar (sem Math.random, para a sala não mudar a cada visita)
export function leds(n = 46, semente = 11) {
  let v = semente;
  const r = () => { v = (v * 9301 + 49297) % 233280; return v / 233280; };
  const caixa = h('div', { class: 'leds', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const coluna = Math.floor(r() * 9);
    const el = h('i', { class: r() < .25 ? 'a' : '' });
    el.style.left = `${4 + coluna * 11.5 + r() * 4}%`;
    el.style.top = `${r() * 100}%`;
    el.style.animationDelay = `${(r() * 3).toFixed(2)}s`;
    el.style.animationDuration = `${(1.6 + r() * 3).toFixed(2)}s`;
    caixa.append(el);
  }
  return caixa;
}

// O cabo: passa pelo centro de cada console, na ordem, contornando por baixo entre as fileiras.
// A parte até o console atual fica acesa e com corrente correndo.
export function desenharCabo(centro) {
  const antigo = centro.querySelector(':scope > .cabo');
  antigo?.remove();
  const caixas = [...centro.querySelectorAll('.console-caixa')];
  if (caixas.length < 2) return;
  const base = centro.getBoundingClientRect();
  const pts = caixas.map(c => {
    const r = c.getBoundingClientRect();
    return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, baixo: r.bottom - base.top, vivo: c.closest('.console').matches('.feito, .atual') };
  });
  let d = `M${pts[0].x} ${pts[0].y}`, dVivo = '';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const meio = (a.y + b.y) / 2;
    const seg = Math.abs(a.y - b.y) < 8 ? ` L${b.x} ${b.y}` : ` C${a.x} ${meio} ${b.x} ${meio} ${b.x} ${b.y}`;
    d += seg;
    if (b.vivo) dVivo += (dVivo ? '' : `M${a.x} ${a.y}`) + seg;
  }
  const svg = s('svg', { class: 'cabo', 'aria-hidden': 'true', width: base.width, height: base.height, viewBox: `0 0 ${base.width} ${base.height}` },
    s('path', { class: 'fio', d }), dVivo ? s('path', { class: 'vivo', d: dVivo }) : null);
  centro.prepend(svg);
}

// Faíscas da comemoração (só enfeite; somem com "reduzir movimento")
export function confete(n = 28) {
  const c = h('div', { class: 'confete', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const el = h('i');
    const ang = (i / n) * Math.PI * 2, dist = 90 + (i * 37) % 80;
    el.style.left = '50%'; el.style.top = '45%';
    el.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
    el.style.animationDelay = `${(i % 7) * 0.05}s`;
    c.append(el);
  }
  return c;
}

// Texto digitado como num terminal. O texto inteiro já fica disponível para leitor de tela;
// a digitação é só visual. Com "reduzir movimento", aparece de uma vez.
export function digitar(alvo, linhas, { atraso = 22, aoTerminar } = {}) {
  const parado = document.documentElement.classList.contains('sem-movimento');
  alvo.replaceChildren();
  const cursor = h('span', { class: 'cursor-bloco', 'aria-hidden': 'true' });
  if (parado) {
    linhas.forEach((l, i) => { if (i) alvo.append('\n'); alvo.append(l); });
    alvo.append(' ', cursor);
    aoTerminar?.();
    return () => {};
  }
  let li = 0, ci = 0, parar = false, no = document.createTextNode('');
  alvo.append(no, cursor);
  const passo = () => {
    if (parar || !alvo.isConnected) return;
    if (li >= linhas.length) { aoTerminar?.(); return; }
    const l = linhas[li];
    if (ci < l.length) { no.data += l[ci++]; setTimeout(passo, atraso); return; }
    li++; ci = 0;
    if (li < linhas.length) { no.data += '\n'; setTimeout(passo, 380); } else passo();
  };
  setTimeout(passo, 300);
  return () => { parar = true; };
}

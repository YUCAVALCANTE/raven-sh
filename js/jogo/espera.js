// O gesto de quem espera: se a pessoa fica um bom tempo sem mexer na tela, o bicho dá um oi e volta a ficar quieto.
// Um gesto curto, sem som, com intervalo cada vez maior e no máximo três por tela. Não aparece para quem pede menos movimento,
// com a aba escondida, com uma janela aberta por cima nem enquanto a pessoa digita, clica ou rola.
import { L } from './i18n.js';

const SINAIS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'], DURA = 2600, VEZES = 3;
const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('sem-movimento');
const aVista = el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight - 60; }; // fora da tela, ninguém veria

export function gestoDeEspera(el, livre = () => true, acenar = null) {
  let feitos = 0, tempo = null, ultimo = 0;
  const base = window.ESPERA_MS || 45000; // os testes encurtam a espera
  const marcar = () => { clearTimeout(tempo); if (feitos < VEZES) tempo = setTimeout(vez, base * 2 ** feitos); else soltar(); };
  const soltar = () => { clearTimeout(tempo); SINAIS.forEach(s => removeEventListener(s, mexeu, true)); };
  const mexeu = () => { if (!el.isConnected) { soltar(); return; } if (Date.now() - ultimo < 500) return; ultimo = Date.now(); marcar(); };
  function vez() {
    if (!el.isConnected) { soltar(); return; }
    if (document.hidden || parado() || document.querySelector('dialog[open]') || !livre() || !aVista(el)) { marcar(); return; }
    feitos++;
    const oi = document.createElement('span'); oi.className = 'oi'; oi.setAttribute('aria-hidden', 'true'); oi.textContent = L('Oi!', 'Hi!');
    el.append(oi); el.classList.add('acena'); acenar?.();
    setTimeout(() => { oi.remove(); el.classList.remove('acena'); }, DURA);
    marcar();
  }
  SINAIS.forEach(s => addEventListener(s, mexeu, { passive: true, capture: true }));
  marcar();
}

// Nas telas em que o bicho muda de lugar (some no celular, troca a cada pergunta), o oi sai de quem estiver à vista.
export function oiDaTela(tela, bichos, reage) {
  const quem = () => bichos().find(b => b?.isConnected && aVista(b) && b.getBoundingClientRect().top >= 0);
  gestoDeEspera(tela, () => !!quem(), () => {
    const b = quem(), r = b.getBoundingClientRect(), oi = tela.querySelector(':scope > .oi');
    oi.style.left = `${Math.max(8, Math.min(innerWidth - 80, r.left + r.width * 0.8))}px`; oi.style.top = `${Math.max(8, r.top - (r.height < 80 ? 26 : 8))}px`;
    reage(b);
  });
}

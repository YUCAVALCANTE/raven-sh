// Raven.sh: sons curtos das ações, sintetizados com Web Audio (nenhum arquivo baixado).
// Só tocam depois do primeiro clique da pessoa e podem ser desligados nos ajustes (fica salvo).
import * as E from './estado.js';

let ctx = null, liberado = false;
const ligado = () => E.estado().ajustes.som !== false;

export function liberarSom() {
  if (liberado) return;
  liberado = true;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
}
addEventListener('pointerdown', liberarSom, { once: true, capture: true });
addEventListener('keydown', liberarSom, { once: true, capture: true });

function nota(freq, ini, dur, { tipo = 'sine', vol = 0.16, ate = null } = {}) {
  const t0 = ctx.currentTime + ini;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, t0);
  if (ate) o.frequency.exponentialRampToValueAtTime(ate, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

// Ruído curto filtrado: o "tec" de uma tecla mecânica (passa-altas) ou o chiado do tubo ligando (passa-baixas)
function ruido(ini = 0, dur = 0.03, vol = 0.12, tipo = 'highpass', freq = 2200) {
  const t0 = ctx.currentTime + ini;
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = tipo; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

// Bipes de terminal antigo: onda quadrada baixinha, como o alto-falante interno de um micro.
const SONS = {
  clique: () => nota(1320, 0, 0.035, { tipo: 'square', vol: 0.035 }),
  tecla: () => ruido(0, 0.025, 0.06),
  ok: () => { nota(880, 0, 0.07, { tipo: 'square', vol: 0.05 }); nota(1320, 0.08, 0.12, { tipo: 'square', vol: 0.05 }); },
  erro: () => { nota(196, 0, 0.12, { tipo: 'square', vol: 0.05 }); nota(147, 0.13, 0.18, { tipo: 'square', vol: 0.05 }); },
  pista: () => { nota(1046, 0, 0.06, { tipo: 'triangle', vol: 0.08 }); nota(1568, 0.07, 0.1, { tipo: 'triangle', vol: 0.06 }); },
  ligar: () => { ruido(0, 0.35, 0.05, 'lowpass', 500); nota(60, 0, 0.5, { tipo: 'sine', vol: 0.08, ate: 120 }); },
  objetivo: () => { nota(988, 0, 0.06, { tipo: 'square', vol: 0.04 }); nota(1480, 0.06, 0.09, { tipo: 'square', vol: 0.04 }); },
  fim: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => nota(f, i * 0.09, 0.16, { tipo: 'square', vol: 0.05 })); nota(1047, 0.5, 0.5, { tipo: 'triangle', vol: 0.1 }); },
  conquista: () => { [784, 988, 1319].forEach((f, i) => nota(f, i * 0.09, 0.35, { tipo: 'triangle', vol: 0.12 })); },
};

export function som(nome) {
  if (!ligado() || !liberado || !ctx) return;
  try { if (ctx.state === 'suspended') ctx.resume(); SONS[nome]?.(); } catch { /* sem áudio, sem problema */ }
}
export const somLigado = ligado;

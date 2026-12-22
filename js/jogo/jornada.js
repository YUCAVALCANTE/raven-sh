// Raven.sh: a jornada pelo centro de computação. XP total, nível de operador, sequência de dias,
// em que console (mundo) cada missão fica, que missões já abrem e qual é a próxima.
// Regra das travas (modelo Coral/Silk): as missões abrem em ordem; o teste "Já sei um pouco"
// pode ligar consoles inteiros de uma vez (E.liberado = último mundo liberado).
import { L } from './i18n.js';
import * as E from './estado.js';
import { xp } from './logica.js';

export const NIVEIS = [
  { min: 0, nome: { pt: 'Aprendiz de terminal', en: 'Terminal apprentice' } },
  { min: 80, nome: { pt: 'Operador de turno', en: 'Shift operator' } },
  { min: 200, nome: { pt: 'Guardião do histórico', en: 'Keeper of history' } },
  { min: 340, nome: { pt: 'Engenheiro de entregas', en: 'Delivery engineer' } },
  { min: 480, nome: { pt: 'Operador do centro', en: 'Centre operator' } },
];

export const xpTotal = (st = E.estado()) => Object.values(st.missoes).reduce((s, r) => s + xp(r), 0);

export function nivelJornada(total = xpTotal()) {
  let i = 0;
  while (i + 1 < NIVEIS.length && total >= NIVEIS[i + 1].min) i++;
  const atual = NIVEIS[i], prox = NIVEIS[i + 1];
  const pct = prox ? Math.round(100 * (total - atual.min) / (prox.min - atual.min)) : 100;
  return { n: i + 1, nome: L(atual.nome.pt, atual.nome.en), prox: prox ? prox.min : null, falta: prox ? prox.min - total : 0, pct };
}

// Dias seguidos com atividade, terminando hoje (ou ontem: a sequência só quebra depois de um dia inteiro parado).
export function sequencia(st = E.estado()) {
  const dias = new Set(st.dias || []);
  let d = E.hoje();
  if (!dias.has(d)) d -= 1;
  let n = 0;
  while (dias.has(d)) { n++; d--; }
  return n;
}

export const mundoDe = (C, id) => C.mundos.find(m => m.missoes.includes(id));
export const mundoFeito = (C, m) => m.missoes.length > 0 && m.missoes.every(id => E.estado().missoes[id]?.concluida);

export function desbloqueada(C, id) {
  const st = E.estado();
  const i = C.ordem.indexOf(id);
  if (i <= 0) return true;
  const r = st.missoes[id];
  if (r && (r.concluida || r.passo > 0 || Object.keys(r.etapas || {}).length)) return true;
  if (st.missoes[C.ordem[i - 1]]?.concluida) return true;
  const m = mundoDe(C, id), lib = st.liberado || 0;
  if (!m) return false;
  return m.numero <= lib || (m.numero === lib + 1 && m.missoes[0] === id && lib > 0);
}

export function proximaMissao(C) {
  const st = E.estado();
  if (st.ultima && C.missoes[st.ultima] && !st.missoes[st.ultima]?.concluida) return st.ultima;
  const abertas = C.ordem.filter(id => !st.missoes[id]?.concluida && desbloqueada(C, id));
  return abertas.find(id => mundoDe(C, id).numero > (st.liberado || 0)) || abertas[0] || null;
}

export const temProgresso = (st = E.estado()) => Object.keys(st.missoes).length > 0 || Object.keys(st.licoes || {}).length > 0;

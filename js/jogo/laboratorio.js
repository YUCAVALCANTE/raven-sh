// Raven.sh: o laboratório de cada etapa (sem tela, testado no Node em testes/conteudo.test.mjs).
import { Shell, checar } from './shell.js';

// Cenário: no conteúdo, pode ser um objeto ou o nome de um cenário em conteudo/cenarios.json.
const resolver = (C, c) => (typeof c === 'string' ? C.cenarios[c] : c) || {};
// Monta o laboratório como ele deve estar no começo da etapa i: parte do último cenário declarado
// e refaz, em silêncio, as soluções das etapas anteriores (é assim que a missão retoma de onde parou).
export function shellPara(C, def, i) {
  const etapas = def.etapas;
  if (i >= etapas.length) {
    const sh = new Shell(resolver(C, def.transferencia?.cenario ?? def.cenario));
    prepararEtapa(sh, def.transferencia || {});
    return sh;
  }
  let j = i;
  while (j >= 0 && !etapas[j].cenario) j--;
  const sh = new Shell(resolver(C, j >= 0 ? etapas[j].cenario : def.cenario));
  for (let k = Math.max(j, 0); k < i; k++) {
    const e = etapas[k];
    prepararEtapa(sh, e);
    for (const c of e.tipo === 'terminal' ? e.solucao || [] : e.tipo === 'previsao' ? [e.comando] : []) sh.rodar(c, { silencioso: true });
  }
  prepararEtapa(sh, etapas[i]);
  return sh;
}
// Uma etapa pode mudar o laboratório antes de começar (ex.: a Patch mexeu num arquivo enquanto isso).
export function prepararEtapa(sh, e) {
  if (!e.preparar?.length) return;
  const cwd = sh.cwd;
  for (const c of e.preparar) sh.rodar(c, { silencioso: true });
  sh.cwd = cwd;
}

// Os objetivos olham só para o que aconteceu nesta etapa (comandos de etapas anteriores não contam).
export function checarEtapa(sh, o, marca) {
  if (o.tipo === 'saidaTem' && sh.ultima === marca.ultima) return false;
  const u = sh.usados, hi = sh.historico;
  sh.usados = u.slice(marca.u); sh.historico = hi.slice(marca.h);
  try { return checar(sh, o); } finally { sh.usados = u; sh.historico = hi; }
}
export const marcaDe = sh => ({ u: sh.usados.length, h: sh.historico.length, ultima: sh.ultima });


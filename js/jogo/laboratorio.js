// Raven.sh: o laboratório de cada etapa (sem tela, testado no Node em testes/conteudo.test.mjs).
import { Shell as ShellDoCurso, checar } from './shell.js';

// Cenário: no conteúdo, pode ser um objeto ou o nome de um cenário em conteudo/cenarios.json.
const resolver = (C, c) => (typeof c === 'string' ? C.cenarios[c] : c) || {};
// Monta o laboratório como ele deve estar no começo da etapa i: parte do último cenário declarado
// e refaz, em silêncio, as soluções das etapas anteriores (é assim que a missão retoma de onde parou).
// def.Lab: as missões do turno da noite usam o laboratório completo (js/jogo/lab/), as do curso usam o shell.js.
export function shellPara(C, def, i) {
  const etapas = def.etapas, Shell = def.Lab || ShellDoCurso;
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
  if (sh.preparar) { // laboratório do turno: cada linha roda numa cópia do lugar e precisa dar certo
    const cwd = sh.cwd; for (const c of e.preparar) sh.preparar(c); sh.cwd = cwd; sh.vars.PWD = cwd; sh.usados = []; return;
  }
  const cwd = sh.cwd;
  for (const c of e.preparar) sh.rodar(c, { silencioso: true });
  sh.cwd = cwd;
}

// Os objetivos olham só para o que aconteceu nesta etapa (comandos de etapas anteriores não contam).
export function checarEtapa(sh, o, marca, memo) {
  if (sh.copia) return checarNoLab(sh, o, marca, memo);
  if (o.tipo === 'saidaTem' && sh.ultima === marca.ultima) return false;
  const u = sh.usados, hi = sh.historico;
  sh.usados = u.slice(marca.u); sh.historico = hi.slice(marca.h);
  try { return checar(sh, o); } finally { sh.usados = u; sh.historico = hi; }
}
export const marcaDe = sh => ({ u: sh.usados.length, h: sh.historico.length, ultima: sh.ultima });

// ---------- turno da noite: confere pelo comportamento ----------
// prova: comandos rodados numa cópia do laboratório, que precisam terminar com 0 (como: 'root' roda como administrador)
// saida: o que precisa ter aparecido na tela nesta etapa · usou: um comando que precisa ter sido usado nesta etapa
export function provar(sh, linhas, como) {
  const c = sh.copia();
  if (como) { c.usuario = como; c.casa = como === 'root' ? '/root' : `/home/${como}`; }
  return [linhas].flat().every(l => c.rodar(l, { silencioso: true }).codigo === 0);
}
const textoDe = r => (r?.linhas || []).filter(l => l.t !== 'info').map(l => l.s).join('\n');
function checarNoLab(sh, o, marca, memo = {}) {
  if (o.saida || o.usou) {
    if (sh.ultima && sh.ultima !== marca.ultima && o.saida && new RegExp(o.saida, 'm').test(textoDe(sh.ultima))) memo.visto = true;
    if (o.usou && sh.usados.slice(marca.u).some(u => new RegExp(o.usou).test(u))) memo.usado = true;
    if ((o.saida && !memo.visto) || (o.usou && !memo.usado)) return false;
  }
  return o.prova ? provar(sh, o.prova, o.como) : true;
}
// O retorno certo para o engano mais comum: o primeiro aviso cuja condição bate com o que acabou de acontecer.
export function avisoPara(sh, e, linha, res) {
  return (e.avisos || []).findIndex(a => (!a.linha || new RegExp(a.linha).test(linha)) && (!a.saida || new RegExp(a.saida, 'm').test(textoDe(res))) && (!a.prova || provar(sh, a.prova, a.como)));
}

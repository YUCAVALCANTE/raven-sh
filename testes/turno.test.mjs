// Testa os chamados do turno da noite pelo comportamento: a solução oficial cumpre todos os objetivos, o laboratório parado
// não cumpre, os enganos comuns não passam (e recebem o retorno certo), e as previsões batem com o que o terminal mostra.
// Uso: node testes/turno.test.mjs [t01 t02 …] [--ver]
import { Lab } from '../js/jogo/lab/tudo.js';
import { shellPara, checarEtapa, marcaDe, avisoPara } from '../js/jogo/laboratorio.js';
import { fontes, publicar } from '../ferramentas/gerar_turno.mjs';
import CAMINHOS from './turno_caminhos.mjs';

const so = process.argv.slice(2).filter(a => /^t\d\d$/.test(a)), ver = process.argv.includes('--ver');
let n = 0, ruins = 0; const ok = (nome, c, x) => { n++; if (!c) { ruins++; console.log('✗ ' + nome + (x === undefined ? '' : '\n    ' + String(x).replace(/\n/g, '\n    '))); } };
const lado = (o, onde) => { // PT e EN sempre juntos, sem travessão de enfeite
  if (Array.isArray(o)) return o.forEach((x, i) => lado(x, `${onde}[${i}]`)); if (!o || typeof o !== 'object') return;
  if ('pt' in o || 'en' in o) { ok(`${onde}: pt e en`, typeof o.pt === 'string' && typeof o.en === 'string' && o.pt && o.en); ok(`${onde}: sem travessão`, !/[—–]/.test(o.pt + o.en), o.pt); ok(`${onde}: crases em par`, [o.pt, o.en].every(t => (t.match(/`/g) || []).length % 2 === 0), o.pt); return; }
  for (const k in o) if (k !== 'cenario') lado(o[k], `${onde}.${k}`);
};
const texto = r => r.linhas.map(l => l.s).join('\n');

const defs = (await fontes()).filter(d => !so.length || so.includes(d.id));
if (!so.length) ok('14 chamados em ordem', defs.map(d => d.id).join() === Array.from({ length: 14 }, (_, i) => `t${String(i + 1).padStart(2, '0')}`).join());
for (const cru of defs) {
  const def = { ...publicar(cru), Lab }, C = { cenarios: {}, missoes: { [def.id]: def } }, todas = [...def.etapas, def.transferencia], cruas = [...cru.etapas, cru.transferencia];
  lado(def, def.id);
  ok(`${def.id}: 3 a 6 exercícios e o caso por conta própria`, def.etapas.length >= 3 && def.etapas.length <= 6 && def.transferencia.tipo === 'terminal');
  ok(`${def.id}: a maioria é prática`, todas.filter(e => e.tipo === 'terminal' || e.tipo === 'previsao').length > todas.length / 2);
  ok(`${def.id}: limites, trabalho, despedida e caderno`, def.limites && def.trabalho && def.despedida && def.conceitos?.length >= 3);
  for (const [i, e] of todas.entries()) {
    const nome = `${def.id}.${i === def.etapas.length ? 'T' : i}`, cr = cruas[i];
    if (e.opcoes) { ok(`${nome}: uma certa em 4`, e.opcoes.filter(o => o.ok).length === 1 && e.opcoes.length === 4); if (e.tipo === 'escolha') ok(`${nome}: retorno em toda opção`, e.opcoes.every(o => o.fb)); }
    if (e.tipo === 'previsao') { const sh = shellPara(C, def, i), r = sh.rodar(e.comando); if (ver) console.log(`--- ${nome} $ ${e.comando}\n${texto(r)}`); ok(`${nome}: a previsão bate`, cr.mostra && new RegExp(cr.mostra, 'm').test(texto(r) || '(nada)'), texto(r)); }
    if (e.tipo !== 'terminal') continue;
    const jogar = (cmds, sh = shellPara(C, def, i)) => { const marca = marcaDe(sh), objs = e.objetivos.map(o => ({ o, memo: {}, ok: false })), avisos = []; let ultimo = null; const olhar = () => objs.forEach(x => { x.ok = checarEtapa(sh, x.o, marca, x.memo); }); olhar(); const antes = objs.map(x => x.ok);
      for (const c of cmds) { ultimo = sh.rodar(c); avisos.push(avisoPara(sh, e, c, ultimo)); if (ver) console.log(`$ ${c}\n${texto(ultimo)}`); olhar(); } return { sh, antes, objs, avisos, ultimo, todos: objs.every(x => x.ok) }; };
    if (ver) console.log(`=== ${nome} ${e.titulo.pt}`);
    const s = jogar(e.solucao); ok(`${nome}: parado não passa`, s.antes.some(x => !x), s.antes); ok(`${nome}: a solução cumpre tudo`, s.todos, s.objs.filter(x => !x.ok).map(x => x.o.texto.pt).join('\n') + '\n' + texto(s.ultimo)); ok(`${nome}: a solução não recebe aviso`, s.avisos.every(a => a < 0 || e.avisos[a].caminho) /* caminho: um recado que faz parte da investigação */, s.avisos);
    ok(`${nome}: tem pista e aviso`, e.pistas?.length >= 1 && e.avisos?.length >= 1); const vistos = new Set();
    for (const [k, w] of (cr.erradas || []).entries()) { if (ver) console.log(`--- ${nome} errada ${k}`); const r = jogar(w.faz); ok(`${nome} errada ${k}: não passa`, !r.todos, w.faz.join('\n')); if (w.aviso !== undefined) { ok(`${nome} errada ${k}: recebe o aviso ${w.aviso}`, r.avisos.at(-1) === w.aviso, `${r.avisos.at(-1)}\n${texto(r.ultimo)}`); vistos.add(w.aviso); } }
    ok(`${nome}: todo aviso é testado`, (e.avisos || []).every((_, k) => vistos.has(k)), [...vistos]);
    const b = jogar(['echo oi)', 'while true; do :; done', 'xyzzy', 'cat nada']); ok(`${nome}: bobagem não passa`, !b.todos);
    // outro caminho certo também vale
    for (const [k, w] of (cr.tambem || []).entries()) { const r = jogar(w); ok(`${nome} outro caminho ${k}`, r.todos, r.objs.filter(x => !x.ok).map(x => x.o.texto.pt).join('\n') + '\n' + texto(r.ultimo)); }
  }
}
// caminhos alternativos: passam (ou não, com "!") e nunca derrubam o simulador
let andados = 0;
for (const [k, cmds] of CAMINHOS) {
  const [id, onde] = k.replace('!', '').split('.'), cru = defs.find(d => d.id === id); if (!cru) continue; andados++;
  const def = { ...publicar(cru), Lab }, i = onde === 'T' ? def.etapas.length : Number(onde), e = onde === 'T' ? def.transferencia : def.etapas[i], sh = shellPara({ cenarios: {}, missoes: { [id]: def } }, def, i), m = marcaDe(sh), objs = e.objetivos.map(o => ({ o, memo: {} })), olhar = () => objs.forEach(x => { x.ok = checarEtapa(sh, x.o, m, x.memo); });
  olhar(); let caiu = null; for (const c of cmds) { const r = sh.rodar(c); if (r.falha) caiu ??= `${c}: ${r.falha.stack || r.falha}`; olhar(); }
  ok(`${k}: ${cmds.find(c => !/^(cat|ls|cd) /.test(c))?.split('\n')[0]}: o simulador não quebra`, !caiu, caiu);
  ok(`${k}: ${cmds.join(' ; ').slice(0, 160)}: ${k[0] === '!' ? 'não passa' : 'passa'}`, objs.every(x => x.ok) === (k[0] !== '!'), objs.filter(x => !x.ok).map(x => x.o.texto.pt).join(' | '));
}

console.log(ruins ? `${ruins} de ${n} falharam` : `turno da noite: ${defs.length} chamados, ${n} verificações certas, ${andados} caminhos alternativos`); process.exit(ruins ? 1 : 0);

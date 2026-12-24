// O progresso do turno da noite mora em estado.avancado: não pode mexer no do curso, precisa sobreviver a um estado antigo
// (de antes do turno existir) e à junção com o progresso da conta. Uso: node testes/estado.test.mjs
import assert from 'node:assert/strict';

const CHAVE = 'raven-sh:v1', caixa = new Map();
globalThis.localStorage = { getItem: k => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, String(v)), removeItem: k => caixa.delete(k) };
const E = await import('../js/jogo/estado.js');
const feita = (mais = {}) => ({ etapas: { 0: 'ok' }, transf: 'ok', concluida: true, concluidaEm: 5, passo: 0, previsoes: {}, erros: [], ...mais });
const curso = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`m${String(i + 1).padStart(2, '0')}`, feita()]));
const antigo = missoes => ({ v: 1, ajustes: { idioma: 'pt' }, missoes, licoes: { m01: true }, dias: [20000], meta: { porSemana: 3 }, revisao: {}, revisoes: [], antesVisto: true, liberado: 0, comandos: 9 });
const abrir = j => { if (j) caixa.set(CHAVE, JSON.stringify(j)); else caixa.delete(CHAVE); return E.carregar(); };
const guardado = () => JSON.parse(caixa.get(CHAVE));
let n = 0; const teste = (nome, f) => { f(); n++; console.log('✓ ' + nome); };

teste('estado antigo completo: abre, ganha a gaveta do turno e não perde nada', () => {
  const st = abrir(antigo(curso)); assert.deepEqual(st.missoes, curso); assert.deepEqual(st.avancado, { missoes: {}, licoes: {} }); assert.equal(st.comandos, 9);
});
teste('jogar um chamado não encosta nas missões, nas lições nem na última missão do curso', () => {
  const st = abrir(antigo({ m01: feita(), m02: feita({ concluida: false, passo: 2 }) })), antes = structuredClone({ m: st.missoes, l: st.licoes, u: st.ultima });
  E.marcarLicao('t01'); E.missao('t01').etapas[0] = 'ok'; E.salvarPasso('t01', 1); E.concluirMissao('t01');
  const g = guardado(); assert.deepEqual(g.missoes, antes.m); assert.deepEqual(g.licoes, antes.l); assert.equal(g.ultima, antes.u);
  assert.equal(g.avancado.missoes.t01.concluida, true); assert.equal(g.avancado.licoes.t01, true); assert.ok(E.viuLicao('t01')); assert.ok(!E.viuLicao('t02'));
});
teste('no meio de um chamado: fechar e abrir de novo volta ao mesmo passo', () => {
  abrir(antigo({ m01: feita() })); E.salvarPasso('t02', 3); const st = E.carregar(); assert.equal(st.avancado.missoes.t02.passo, 3); assert.equal(st.avancado.ultima, 't02');
});
teste('juntar com a conta une os dois lados', () => {
  abrir({ ...antigo({ m01: feita() }), avancado: { missoes: { t01: feita(), t02: feita({ concluida: false, transf: null, passo: 2 }) }, licoes: { t01: true } } });
  E.juntarProgresso({ ...antigo(curso), avancado: { missoes: { t02: feita(), t05: feita() }, licoes: { t05: true } } });
  const a = E.estado().avancado; assert.deepEqual(Object.keys(a.missoes).sort(), ['t01', 't02', 't05']); assert.ok(a.missoes.t02.concluida); assert.deepEqual(a.licoes, { t05: true, t01: true }); assert.equal(Object.keys(E.estado().missoes).length, 11);
  assert.deepEqual(E.progresso().avancado, a);
});
teste('conta gravada antes do turno existir não apaga os chamados deste aparelho', () => {
  abrir({ ...antigo({}), avancado: { missoes: { t03: feita() }, licoes: {} } }); E.juntarProgresso(antigo(curso)); assert.ok(E.estado().avancado.missoes.t03.concluida);
});
teste('apagar o progresso apaga também o turno, e mantém os ajustes', () => {
  abrir({ ...antigo(curso), avancado: { missoes: { t03: feita() }, licoes: {} } }); E.limparProgresso(); assert.deepEqual(guardado().avancado, { missoes: {}, licoes: {} }); assert.equal(guardado().ajustes.idioma, 'pt');
});
teste('os 14 chamados resolvidos cabem com folga no limite de 200 kB da conta', () => {
  abrir(antigo(curso)); for (let i = 1; i < 15; i++) { const id = `t${String(i).padStart(2, '0')}`; for (let k = 0; k < 12; k++) E.registrarErro(id, 'x'.repeat(400)); E.concluirMissao(id); }
  assert.ok(JSON.stringify(E.progresso()).length < 100000);
});
teste('gravar na conta junta o que outro aparelho pôs lá, sem mexer neste', () => {
  abrir({ ...antigo({ m01: feita(), m02: feita({ concluida: false, passo: 3 }) }), avancado: { missoes: { t01: feita({ erros: ['a'] }) }, licoes: {} } });
  const antes = structuredClone(E.estado()), linha = { ...antigo({ m01: feita({ passo: 4, concluida: false }), m02: feita({ concluida: false, passo: 1 }), m03: feita() }), avancado: { missoes: { t01: feita({ erros: ['a'] }), t02: feita() }, licoes: { t02: true } } }, vai = E.progressoCom(linha);
  assert.deepEqual(E.estado(), antes); assert.deepEqual(Object.keys(vai.missoes).sort(), ['m01', 'm02', 'm03']); assert.equal(vai.missoes.m01.passo, 0); assert.equal(vai.missoes.m02.passo, 3); assert.deepEqual(Object.keys(vai.avancado.missoes).sort(), ['t01', 't02']); assert.deepEqual(vai.avancado.missoes.t01.erros, ['a']); assert.equal(vai.avancado.licoes.t02, true);
  assert.deepEqual(E.progressoCom(null), E.progresso()); const { avancado, ...velha } = linha; void avancado; assert.ok(E.progressoCom(velha).avancado.missoes.t01.concluida);
});
teste('sair e entrar de novo devolve o turno, mesmo que uma versão antiga do jogo o tenha tirado da conta', () => {
  abrir({ ...antigo(curso), avancado: { missoes: { t03: feita() }, licoes: { t03: true } } }); E.guardarTurno('ana'); E.limparProgresso(); assert.deepEqual(E.estado().avancado.missoes, {});
  E.voltarTurno('bia'); assert.deepEqual(E.estado().avancado.missoes, {}); E.juntarProgresso(antigo(curso)); E.voltarTurno('ana'); assert.ok(E.estado().avancado.missoes.t03.concluida); assert.equal(caixa.has('raven-sh:turno:ana'), false);
});
teste('concluir e juntar com a conta não volta ao meio do chamado', () => {
  abrir({ ...antigo({}), avancado: { missoes: { t03: feita() }, licoes: {} } }); E.juntarProgresso({ ...antigo({}), avancado: { missoes: { t03: feita({ concluida: false, passo: 4 }) } } }); assert.equal(E.estado().avancado.missoes.t03.passo, 0);
});
console.log(`estado ok: ${n} testes`);

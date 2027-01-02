// Raven.sh: progresso e ajustes no localStorage, com versão. Junta o progresso local com o da conta.
const CHAVE = 'raven-sh:v1';
const VERSAO = 1;

const novo = () => ({
  v: VERSAO,
  ajustes: { idioma: null, textoMaior: false, contraste: false, animacoes: null, metricas: true, som: true },
  missoes: {}, licoes: {}, dias: [], meta: { porSemana: 0 }, revisao: {}, revisoes: [], antesVisto: false, liberado: 0, comandos: 0,
  // turno da noite (nível avançado): guardado à parte, para não contar nas missões, nos selos nem no certificado do curso
  avancado: { missoes: {}, licoes: {} },
});
// a gaveta de cada missão: t01, t02… são do turno da noite
const doTurno = id => /^t\d\d$/.test(id);
const gaveta = id => (doTurno(id) ? E.avancado : E);

let E = novo(), disponivel = true, aoSalvar = () => {};
export function quandoSalvar(fn) { aoSalvar = fn; }

// ---------- o progresso não se perde por causa de outra aba, de outro aparelho ou de outra pessoa ----------
// O que vem do aparelho ou da conta pode estar estragado por dentro: cada campo volta ao tipo certo em vez de travar o jogo.
const GAVETAS = ['missoes']; // onde ficam as fichas do que a pessoa fez
const objeto = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const fichas = o => Object.fromEntries(Object.entries(objeto(o)).filter(([, f]) => f && typeof f === 'object'));
function arrumar(j) {
  const n = novo(), r = { ...n, ...j, ajustes: { ...n.ajustes, ...objeto(j.ajustes) } };
  for (const [k, p] of Object.entries(n)) {
    if (Array.isArray(p)) r[k] = Array.isArray(r[k]) ? r[k] : [];
    else if (p && typeof p === 'object') r[k] = objeto(r[k]);
    else if (typeof p === 'number') r[k] = Number(r[k]) || 0;
  }
  for (const g of [...GAVETAS, 'revisao']) r[g] = fichas(r[g]);
  r.avancado = { ...objeto(r.avancado), missoes: fichas(objeto(r.avancado).missoes), licoes: objeto(objeto(r.avancado).licoes) };
  for (const m of [...Object.values(r.missoes), ...Object.values(r.avancado.missoes)]) { m.etapas = objeto(m.etapas); m.previsoes = objeto(m.previsoes); m.erros = Array.isArray(m.erros) ? m.erros : []; }
  r.dias = r.dias.filter(Number.isFinite);
  return r;
}

// Duas abas gravam no mesmo lugar: antes de gravar, o que a outra aba escreveu é lido e juntado.
let gravado = null, aoVirDeFora = () => {};
export function quandoVierDeFora(fn) { aoVirDeFora = fn; }
function doAparelho() {
  const bruto = localStorage.getItem(CHAVE);
  if (!bruto || bruto === gravado) return null;
  gravado = bruto;
  try { const j = JSON.parse(bruto); return j && j.v === VERSAO ? arrumar(j) : null; } catch { return null; }
}
function juntarAparelho(ajustes) {
  const d = doAparelho();
  if (!d) return false;
  if ((d.limpo || 0) > (E.limpo || 0)) { const aj = E.ajustes; E = d; if (!ajustes) E.ajustes = aj; return true; } // a outra aba apagou tudo
  if ((d.limpo || 0) < (E.limpo || 0)) return false; // quem apagou foi esta aba
  juntar(d);
  E.zero = Math.max(E.zero || 0, d.zero || 0);
  for (const k of Object.keys(d)) E[k] ??= d[k];
  if (ajustes) E.ajustes = d.ajustes;
  return true;
}

export function carregar() {
  try { const d = doAparelho(); if (d) E = d; } catch { disponivel = false; }
  globalThis.addEventListener?.('storage', ev => { if (ev.key !== CHAVE || !ev.newValue) return; try { if (juntarAparelho(true)) aoVirDeFora(); } catch { /* sem armazenamento */ } });
  return E;
}

function gravar() {
  try { juntarAparelho(); const x = JSON.stringify(E); localStorage.setItem(CHAVE, x); gravado = x; disponivel = true; } catch { disponivel = false; globalThis.dispatchEvent?.(new Event('sem-guardar')); }
}
export function salvar() { gravar(); aoSalvar(); }
export const armazenamentoOk = () => disponivel;
export const estado = () => E;

// Dia local (número de dias desde 1970 no fuso da pessoa)
export const hoje = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);

// Só o que vai para a nuvem (ajustes ficam no aparelho)
export function progresso() {
  const { missoes, licoes, dias, meta, revisao, revisoes, antesVisto, liberado, comandos, avancado, zero } = E;
  return { v: VERSAO, missoes, licoes, dias, meta, revisao, revisoes, antesVisto, liberado, comandos, avancado, ...(zero ? { zero } : {}) };
}

function juntarMissoes(aqui, la) {
  for (const [id, m] of Object.entries(la || {})) {
    const l = aqui[id];
    if (!l) { aqui[id] = m; continue; }
    l.etapas = { ...m.etapas, ...l.etapas };
    l.transf = l.transf || m.transf || null;
    // vale o passo mais recente; sem a hora (progresso antigo), a missão concluída não volta ao meio
    if (l.passoEm || m.passoEm || !l.concluida === !m.concluida) juntarPasso(l, m); else if (m.concluida) l.passo = m.passo || 0;
    l.concluida = l.concluida || m.concluida;
    l.concluidaEm = Math.min(l.concluidaEm || Infinity, m.concluidaEm || Infinity);
    if (!isFinite(l.concluidaEm)) delete l.concluidaEm;
    l.previsoes = { ...m.previsoes, ...l.previsoes };
    l.erros = [...new Set([...(m.erros || []), ...(l.erros || [])])].slice(-10);
  }
}
function juntar(nuvem) {
  juntarMissoes(E.missoes, nuvem.missoes);
  juntarMissoes(E.avancado.missoes, nuvem.avancado?.missoes);
  E.avancado.licoes = { ...nuvem.avancado?.licoes, ...E.avancado.licoes };
  E.licoes = { ...nuvem.licoes, ...E.licoes };
  E.dias = [...new Set([...(nuvem.dias || []), ...E.dias])].sort((a, b) => a - b).slice(-400);
  if ((nuvem.meta?.em || 0) > (E.meta?.em || 0) || (!E.meta?.em && !E.meta?.porSemana && nuvem.meta?.porSemana)) E.meta = nuvem.meta;
  for (const [id, r] of Object.entries(nuvem.revisao || {})) {
    const l = E.revisao[id];
    if (!l || r.t > l.t) E.revisao[id] = r;
  }
  E.revisoes = [...new Set([...(nuvem.revisoes || []), ...(E.revisoes || [])])].sort((a, b) => a - b).slice(-400);
  E.antesVisto = E.antesVisto || nuvem.antesVisto;
  E.liberado = Math.max(E.liberado || 0, nuvem.liberado || 0);
  E.comandos = Math.max(E.comandos || 0, nuvem.comandos || 0);
}

// Junta o progresso da conta com o deste aparelho sem perder nada dos dois lados. Só um "apagar" pedido na própria conta,
// mais novo que o outro lado, vale por cima. Grava no aparelho sem pedir outro envio.
export function juntarProgresso(nuvem, dono) {
  if (dono && E.dono && E.dono !== dono) trocarDeDono();
  if (nuvem && nuvem.v === VERSAO) {
    const n = arrumar(nuvem), mesma = !!dono && E.dono === dono, zn = n.zero || 0, zl = E.zero || 0;
    if (mesma && zn > zl) { const { ajustes, limpo } = E, depois = feitasDepois(zn); E = { ...n, ajustes, limpo }; juntar(depois); }
    else juntar(mesma && zl > zn ? feitasDepois(zl, n) : n); // apagado aqui: da conta, só vale o que veio depois
    E.zero = mesma ? Math.max(zn, zl) : zn;
  }
  if (dono) { E.dono = dono; retomarGuardado(dono); }
  gravar();
}
// Aparelho dividido: quem saiu sem conseguir subir deixou o progresso aqui. Se entra outra pessoa, ele não se mistura com o dela:
// fica guardado à parte e volta quando o dono entrar de novo.
const lugarDe = dono => `${CHAVE}:guardado:${dono}`;
function trocarDeDono() {
  try { localStorage.setItem(lugarDe(E.dono), JSON.stringify(progresso())); } catch { /* sem espaço */ }
  E = { ...novo(), ajustes: { ...E.ajustes, nome: '' }, limpo: Math.max(Date.now(), (E.limpo || 0) + 1) };
}
function retomarGuardado(dono) {
  try {
    const g = JSON.parse(localStorage.getItem(lugarDe(dono)) || 'null');
    if (!g) return;
    const n = arrumar(g), z = E.zero || 0;
    juntar(z > (n.zero || 0) ? feitasDepois(z, n) : n); localStorage.removeItem(lugarDe(dono));
  } catch { /* estragado ou sem armazenamento */ }
}
// O progresso foi apagado em outro aparelho. O que é de antes some junto; o que foi feito depois fica.
function feitasDepois(t, de = E) {
  const r = novo();
  for (const [vai, vem] of [[r.missoes, de.missoes], [r.avancado.missoes, de.avancado.missoes]]) for (const [id, m] of Object.entries(vem)) {
    if (m.concluida && (m.concluidaEm || m.em || 0) > t) { vai[id] = m; continue; }
    const etapas = Object.fromEntries(Object.entries(objeto(m.etapas)).filter(([, e]) => (e?.em || 0) > t));
    if (Object.keys(etapas).length || (m.passoEm || 0) > t) vai[id] = { ...m, ...(m.etapas ? { etapas } : {}), concluida: false, concluidaEm: undefined, nota: undefined };
  }
  return r;
}
// O passo em que a pessoa parou: vale o mais recente, para uma missão terminada não voltar ao meio.
function juntarPasso(l, m) {
  const tl = l.passoEm || 0, tm = m.passoEm || 0;
  if (tm > tl) { l.passo = m.passo || 0; l.passoEm = tm; return true; }
  if (tm === tl && (m.passo || 0) > (l.passo || 0)) { l.passo = m.passo; return true; }
  return false;
}

// Cópia do turno guardada neste aparelho quando a pessoa sai da conta: uma versão antiga do jogo aberta em outro aparelho
// grava a linha da conta sem o turno. Volta (e some daqui) quando a mesma pessoa entra de novo.
const chaveTurno = quem => `raven-sh:turno:${quem}`;
export function guardarTurno(quem) { try { if (Object.keys(E.avancado.missoes).length) localStorage.setItem(chaveTurno(quem), JSON.stringify(E.avancado)); } catch { /* sem armazenamento */ } }
export function voltarTurno(quem) {
  try {
    const a = JSON.parse(localStorage.getItem(chaveTurno(quem))), n = arrumar({ v: VERSAO, avancado: a || {} }), z = E.zero || 0;
    if (a) { juntar(z ? feitasDepois(z, n) : n); gravar(); }
  } catch { /* cópia ilegível */ }
  esquecerTurno(quem);
}
export function esquecerTurno(quem) { try { if (quem) localStorage.removeItem(chaveTurno(quem)); else for (const k of Object.keys(localStorage)) if (k.startsWith(chaveTurno(''))) localStorage.removeItem(k); } catch { /* sem armazenamento */ } }

// Esvazia o aparelho. Com dono (quem está na conta), marca também a conta, e o vazio vale por cima do que está lá.
export function limparProgresso(dono) {
  const aj = E.ajustes, agora = Math.max(Date.now(), (E.limpo || 0) + 1);
  E = { ...novo(), ajustes: aj, limpo: agora };
  if (dono) { E.zero = agora; E.dono = dono; }
  salvar();
}

export function missao(id) {
  const g = gaveta(id).missoes;
  return g[id] || (g[id] = { etapas: {}, transf: null, concluida: false, passo: 0, previsoes: {}, erros: [] });
}

export function registrarAtividade() {
  const d = hoje();
  if (E.dias[E.dias.length - 1] !== d) E.dias.push(d);
}

// Registra uma etapa resolvida. A primeira resolução vale; jogar de novo só melhora (tira a marca de exemplo).
export function registrarEtapa(id, indice, { pista = 0, demo = false, transf = false } = {}) {
  const m = missao(id);
  const novoReg = { pista, demo, em: Date.now() };
  if (transf) m.transf = !m.transf || (m.transf.demo && !demo) ? novoReg : m.transf;
  else { const a = m.etapas[indice]; m.etapas[indice] = !a || (a.demo && !demo) ? novoReg : a; }
  registrarAtividade();
  salvar();
}

export function registrarPrevisao(id, indice, n) { missao(id).previsoes[indice] = n; salvar(); }
export function registrarErro(id, texto) {
  const m = missao(id);
  m.erros = [...(m.erros || []), String(texto).slice(0, 200)].slice(-10);
  salvar();
}
export function salvarPasso(id, passo) { const f = missao(id); f.passo = passo; f.passoEm = Date.now(); gaveta(id).ultima = id; salvar(); }
export function concluirMissao(id) {
  const m = missao(id);
  if (!m.concluida) { m.concluida = true; m.concluidaEm = Date.now(); }
  m.passo = 0; m.passoEm = Date.now();
  salvar();
}
export function marcarLicao(id) { gaveta(id).licoes[id] = true; salvar(); }
export const viuLicao = id => !!(gaveta(id).licoes[id] || gaveta(id).missoes[id]);
export function marcarAntes() { E.antesVisto = true; salvar(); }
// Teste "Já sei um pouco": libera as câmaras até n (nunca diminui).
export function liberar(n) { E.liberado = Math.max(E.liberado || 0, n); E.antesVisto = true; salvar(); }
// Comandos digitados no terminal (só a contagem, para a conquista; o texto nunca é guardado)
export function contarComando() { E.comandos = (E.comandos || 0) + 1; salvar(); }
export function ajustar(chave, valor) { E.ajustes[chave] = valor; salvar(); }

// ---------- revisão espaçada e meta semanal ----------
// Caixas de Leitner: acertar de primeira empurra a pergunta para a próxima caixa; errar volta para a primeira.
export function responderRevisao(item, acertou) {
  const r = E.revisao[item];
  const b = acertou ? Math.min((r?.b ?? 0) + 1, 5) : 0;
  E.revisao[item] = { b, t: hoje() };
  salvar();
}
export function concluirRevisao() {
  const d = hoje();
  if (!E.revisoes) E.revisoes = [];
  if (!E.revisoes.includes(d)) E.revisoes.push(d);
  registrarAtividade();
  salvar();
}
export function definirMeta(n) { E.meta = { ...(E.meta || {}), porSemana: n, em: Date.now() }; salvar(); }
// Dias com atividade na semana atual (de segunda a domingo). O dia 0 (1/1/1970) foi uma quinta-feira.
export function inicioDaSemana(d = hoje()) { return d - ((d + 3) % 7); }
export function diasNaSemana(d = hoje()) {
  const ini = inicioDaSemana(d);
  return E.dias.filter(x => x >= ini && x <= d).length;
}

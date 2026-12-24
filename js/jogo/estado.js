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

export function carregar() {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (bruto) {
      const j = JSON.parse(bruto);
      if (j && j.v === VERSAO) E = { ...novo(), ...j, ajustes: { ...novo().ajustes, ...j.ajustes }, avancado: { ...novo().avancado, ...j.avancado } };
    }
  } catch { disponivel = false; }
  return E;
}

export function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch { disponivel = false; }
  aoSalvar();
}
export const armazenamentoOk = () => disponivel;
export const estado = () => E;

// Dia local (número de dias desde 1970 no fuso da pessoa)
export const hoje = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);

// Só o que vai para a nuvem (ajustes ficam no aparelho)
export function progresso() {
  const { missoes, licoes, dias, meta, revisao, revisoes, antesVisto, liberado, comandos, avancado } = E;
  return { v: VERSAO, missoes, licoes, dias, meta, revisao, revisoes, antesVisto, liberado, comandos, avancado };
}

// Junta o progresso da conta com o deste aparelho sem perder nada dos dois lados.
function juntarMissoes(aqui, la) {
  for (const [id, m] of Object.entries(la || {})) {
    const l = aqui[id];
    if (!l) { aqui[id] = m; continue; }
    l.etapas = { ...m.etapas, ...l.etapas };
    l.transf = l.transf || m.transf || null;
    // concluída volta ao começo; quem está jogando de novo aqui fica onde está
    l.passo = l.concluida ? l.passo || 0 : m.concluida ? m.passo || 0 : Math.max(l.passo || 0, m.passo || 0);
    l.concluida = l.concluida || m.concluida;
    l.concluidaEm = Math.min(l.concluidaEm || Infinity, m.concluidaEm || Infinity);
    if (!isFinite(l.concluidaEm)) delete l.concluidaEm;
    l.previsoes = { ...m.previsoes, ...l.previsoes };
    l.erros = [...(m.erros || []), ...(l.erros || [])].slice(-10);
  }
}
export function juntarProgresso(nuvem) {
  if (!nuvem || nuvem.v !== VERSAO) return;
  juntarMissoes(E.missoes, nuvem.missoes);
  juntarMissoes(E.avancado.missoes, nuvem.avancado?.missoes);
  E.avancado.licoes = { ...nuvem.avancado?.licoes, ...E.avancado.licoes };
  E.licoes = { ...nuvem.licoes, ...E.licoes };
  E.dias = [...new Set([...(nuvem.dias || []), ...E.dias])].sort((a, b) => a - b).slice(-400);
  if (!E.meta?.porSemana && nuvem.meta?.porSemana) E.meta = nuvem.meta;
  for (const [id, r] of Object.entries(nuvem.revisao || {})) {
    const l = E.revisao[id];
    if (!l || r.t > l.t) E.revisao[id] = r;
  }
  E.revisoes = [...new Set([...(nuvem.revisoes || []), ...(E.revisoes || [])])].sort((a, b) => a - b).slice(-400);
  E.antesVisto = E.antesVisto || nuvem.antesVisto;
  E.liberado = Math.max(E.liberado || 0, nuvem.liberado || 0);
  E.comandos = Math.max(E.comandos || 0, nuvem.comandos || 0);
  salvar();
}

// O que vai para a nuvem, com o que só ela tem. A gravação troca a linha inteira, e outro aparelho pode ter gravado depois
// da última leitura (ou ter uma versão antiga do jogo aberta, que não conhece o turno). O estado deste aparelho não muda.
export function progressoCom(nuvem) {
  const meu = structuredClone(progresso()); if (!nuvem || nuvem.v !== VERSAO) return meu;
  const uniao = (a, b) => [...new Set([...(a || []), ...(b || [])])].sort((x, y) => x - y).slice(-400);
  // a nuvem costuma ter os mesmos erros daqui: não junta duas vezes
  const juntar = (aqui, la) => juntarMissoes(aqui, Object.fromEntries(Object.entries(la || {}).map(([id, m]) => [id, aqui[id]?.erros?.length ? { ...m, erros: [] } : m])));
  juntar(meu.missoes, nuvem.missoes); juntar(meu.avancado.missoes, nuvem.avancado?.missoes);
  meu.licoes = { ...nuvem.licoes, ...meu.licoes }; meu.avancado.licoes = { ...nuvem.avancado?.licoes, ...meu.avancado.licoes };
  meu.dias = uniao(nuvem.dias, meu.dias); meu.revisoes = uniao(nuvem.revisoes, meu.revisoes);
  for (const [id, x] of Object.entries(nuvem.revisao || {})) if (!meu.revisao[id] || x.t > meu.revisao[id].t) meu.revisao[id] = x;
  meu.antesVisto = meu.antesVisto || nuvem.antesVisto; meu.liberado = Math.max(meu.liberado || 0, nuvem.liberado || 0); meu.comandos = Math.max(meu.comandos || 0, nuvem.comandos || 0);
  return meu;
}

// Cópia do turno guardada neste aparelho quando a pessoa sai da conta: uma versão antiga do jogo aberta em outro aparelho
// grava a linha da conta sem o turno. Volta (e some daqui) quando a mesma pessoa entra de novo.
const chaveTurno = quem => `raven-sh:turno:${quem}`;
export function guardarTurno(quem) { try { if (Object.keys(E.avancado.missoes).length) localStorage.setItem(chaveTurno(quem), JSON.stringify(E.avancado)); } catch { /* sem armazenamento */ } }
export function voltarTurno(quem) { try { const a = JSON.parse(localStorage.getItem(chaveTurno(quem))); if (a) juntarProgresso({ v: VERSAO, avancado: a }); } catch { /* cópia ilegível */ } esquecerTurno(quem); }
export function esquecerTurno(quem) { try { if (quem) localStorage.removeItem(chaveTurno(quem)); else for (const k of Object.keys(localStorage)) if (k.startsWith(chaveTurno(''))) localStorage.removeItem(k); } catch { /* sem armazenamento */ } }

let apagou = false; // "Apagar progresso" vale para a conta também: a próxima gravação não traz nada de volta
export const apagouAgora = (fica = false) => { const v = apagou; apagou = fica; return v; };
export function limparProgresso() { const aj = E.ajustes; E = novo(); E.ajustes = aj; apagou = true; salvar(); }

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
export function salvarPasso(id, passo) { missao(id).passo = passo; gaveta(id).ultima = id; salvar(); }
export function concluirMissao(id) {
  const m = missao(id);
  if (!m.concluida) { m.concluida = true; m.concluidaEm = Date.now(); }
  m.passo = 0;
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
export function definirMeta(n) { E.meta = { ...(E.meta || {}), porSemana: n }; salvar(); }
// Dias com atividade na semana atual (de segunda a domingo). O dia 0 (1/1/1970) foi uma quinta-feira.
export function inicioDaSemana(d = hoje()) { return d - ((d + 3) % 7); }
export function diasNaSemana(d = hoje()) {
  const ini = inicioDaSemana(d);
  return E.dias.filter(x => x >= ini && x <= d).length;
}

// Raven.sh: o laboratório do turno da noite. Junta o núcleo (bash + sistema de arquivos) com os comandos e guarda o estado
// das máquinas. Tem a mesma porta de entrada do shell.js: rodar(linha) devolve { linhas, codigo, editor }.
import { Nucleo, INTERNOS, HOME, Limite, Servindo, Saida, normalizar, pai, ErroExpansao, linhasDe } from './nucleo.js';
import { TEXTOS } from './textos.js';
import { ARQUIVOS } from './arquivos.js';
import { sed } from './sed.js';
import { awk } from './awk.js';
import { Leitor, ErroSintaxe } from './bash.js';

const COMANDOS = { ...ARQUIVOS, ...TEXTOS, sed, awk, mawk: awk, ...INTERNOS };
const MODULOS = []; // cada módulo: { comandos, iniciar(sh, cenario), campos }
export function registrar(m) { MODULOS.push(m); Object.assign(COMANDOS, m.comandos); }

// o que muda quando se entra em outra máquina por ssh (e o que uma cópia do laboratório precisa levar)
const DA_MAQUINA = ['fs', 'host', 'usuario', 'casa', 'cwd', 'vars', 'exportadas', 'funcoes', 'opc', 'contas', 'gids', 'discos', 'fantasmas', 'repos', 'sis', 'semSudo'];

export class Lab extends Nucleo {
  constructor(cenario = {}) { super(); this.cenario = cenario; this.reiniciar(); }
  get comandos() { return COMANDOS; }

  reiniciar() {
    const c = this.cenario;
    this.historico = []; this.usados = []; this.ultima = null; this.sessoes = []; this.relogio = 0;
    this.maquinas = {}; this.mundo = {}; // mundo: o que não mora em máquina nenhuma (repositórios remotos, cluster, internet)
    for (const [n, m] of Object.entries(c.maquinas || {})) { this.montar({ agora: c.agora, usuario: 'raven', ...m, host: m.host || n }); this.maquinas[n] = Object.fromEntries(DA_MAQUINA.map(k => [k, this[k]])); this.maquinas[n].nomes = m.nomes || [n]; }
    this.montar(c);
    this.mudo = true;
    for (const m of MODULOS) m.mundo?.(this, c);
    for (const cmd of c.preparar || []) this.preparar(cmd);
    this.mudo = false;
    this.cwd = c.cwd ? this.caminho(c.cwd) : this.casa; this.vars.PWD = this.cwd; delete this.vars.OLDPWD;
    this.historico = []; this.usados = []; this.vars['?'] = '0';
  }
  montar(c) {
    this.iniciarNucleo(c);
    this.repos = new Map(); this.sis = { procs: [], unidades: {}, portas: {} };
    this.semSudo = !!c.semSudo;
    const acha = p => normalizar(p.startsWith('~') ? this.casa + p.slice(1) : p, this.casa);
    const dono = p => p.startsWith(this.casa) ? this.usuario : 'root';
    for (const d of c.dirs || []) this.mkdirp(acha(d), dono(acha(d)));
    for (const [p, t] of Object.entries(c.arquivos || {})) { const abs = acha(p); this.mkdirp(pai(abs), dono(abs)); this.fs.set(abs, this.novoNo('f', { conteudo: [t].flat().join('\n') + (Array.isArray(t) ? '\n' : ''), dono: dono(abs) })); }
    // atributos: { "/srv/x": "dono:grupo 750 2026-01-02 40M" }
    for (const [p, t] of Object.entries(c.atributos || {})) {
      const n = this.fs.get(acha(p)); if (!n) throw new Error(`cenário: ${p} não existe`);
      for (const x of t.split(' ')) {
        let m;
        if ((m = /^(\w+):(\w+)$/.exec(x))) { n.dono = m[1]; n.grupo = m[2]; } else if (/^[0-7]{3,4}$/.test(x)) n.modo = parseInt(x, 8);
        else if (/^\d{4}-/.test(x)) n.mtime = x.length > 10 ? Date.parse(x + 'Z') : Math.min(Date.parse(x + 'T12:00:00Z'), this.agora - 6e5); // sem hora: meio-dia, ou há pouco, se o dia é hoje
        else if ((m = /^([\d.]+)([KMG])$/.exec(x))) n.tam = Math.round(m[1] * { K: 1024, M: 2 ** 20, G: 2 ** 30 }[m[2]]); else throw new Error(`cenário: atributo ${x}`);
      }
    }
    for (const m of MODULOS) m.iniciar?.(this, c);
  }
  preparar(cmd) { const r = this.rodar(cmd, { silencioso: true }); if (r.codigo && !/\|\| true$/.test(cmd)) throw new Error(`preparar falhou: ${cmd}\n${r.linhas.map(l => l.s).join('\n')}`); }

  // cópia independente do laboratório: as provas rodam nela, para não mexer no trabalho de quem joga
  copia() {
    const n = Object.create(Lab.prototype), fundo = x => x instanceof Map ? new Map([...x].map(([k, v]) => [k, fundo(v)])) : x instanceof Set ? new Set(x) : Array.isArray(x) ? x.map(fundo) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fundo(v)])) : x;
    for (const k of Object.keys(this)) if (!['cenario', 'pedacos', 'fds', 'funcoes', 'ultima', 'pergunta'].includes(k)) n[k] = fundo(this[k]);
    n.cenario = this.cenario; n.pedacos = []; n.funcoes = { ...this.funcoes }; n.ultima = this.ultima;
    while (n.sessoes.length) n.sairDaMaquina(); // a prova olha sempre da máquina de casa
    return n;
  }

  // ---------- outra máquina ----------
  guardar() { return Object.fromEntries(DA_MAQUINA.map(k => [k, this[k]])); }
  naMaquina(nome, usuario, f) { // roda f com o estado da outra máquina
    const aqui = this.guardar(), m = this.maquinas[nome];
    Object.assign(this, m); this.usuario = usuario; this.casa = usuario === 'root' ? '/root' : '/home/' + usuario; this.cwd = this.fs.has(this.casa) ? this.casa : '/';
    this.vars = { HOME: this.casa, USER: usuario, PATH: '/usr/local/bin:/usr/bin:/bin', PWD: this.cwd, SHELL: '/bin/bash', '?': '0' }; this.exportadas = new Set(['HOME', 'USER', 'PATH', 'PWD', 'SHELL']); this.funcoes = {}; this.opc = {};
    try { return f(); } finally { for (const k of ['fs', 'repos', 'sis', 'discos', 'fantasmas']) m[k] = this[k]; Object.assign(this, aqui); }
  }
  entrar(nome, usuario) { // ssh sem comando: o terminal passa a ser o da outra máquina até o exit
    this.sessoes.push({ volta: this.guardar(), nome });
    Object.assign(this, this.maquinas[nome]); this.usuario = usuario; this.casa = usuario === 'root' ? '/root' : '/home/' + usuario; this.cwd = this.fs.has(this.casa) ? this.casa : '/';
    this.vars = { HOME: this.casa, USER: usuario, PATH: '/usr/local/bin:/usr/bin:/bin', PWD: this.cwd, SHELL: '/bin/bash', '?': '0' }; this.funcoes = {}; this.opc = {};
  }
  sairDaMaquina() { const s = this.sessoes.pop(); if (s.caixa) { this.sairDaCaixa(s); return null; } const m = this.maquinas[s.nome]; for (const k of ['fs', 'repos', 'sis', 'discos', 'fantasmas']) m[k] = this[k]; Object.assign(this, s.volta); return s.nome; }

  // ---------- a linha digitada ----------
  rodar(linha, { silencioso = false } = {}) {
    const texto = String(linha ?? '').replace(/\r/g, '').trim();
    if (!texto && !this.pergunta) return { linhas: [], codigo: 0 };
    if (this.pergunta) { const f = this.pergunta; this.pergunta = null; this.pedacos = []; this.passos = 0; const m = this.mudo; this.mudo = false; let codigo; try { codigo = f(texto) || 0; } finally { this.mudo = m; } this.vars['?'] = String(codigo); const linhas = this.linhasDaTela(); this.ultima = { texto, codigo, linhas }; return { linhas, codigo }; }
    if (!silencioso) { this.historico.push(texto); this.agora += this.ritmo ?? 4000; }
    this.pedacos = []; this.passos = 0; this.pilha = 0; this.semE = 0; this.script = null; this.locais = null; this.args = []; this.nome0 = 'bash'; this.editorPedido = null;
    const antes = this.mudo; if (silencioso) this.mudo = true; this.registrar_ = !silencioso;
    const fds = this.telas(); let codigo;
    try { codigo = this.rodarTexto(texto + '\n', fds); } catch (e) {
      if (e instanceof Saida) { codigo = e.codigo; { if (this.sessoes.length) { const m = this.sairDaMaquina(); if (m) this.pedacos.push({ fd: 3, t: `logout\nConnection to ${m} closed.\n` }); } else this.nota('(exit would close this terminal. The lab stays open.)'); } } else if (e instanceof Limite) { fds[2].w(`lab: ${e.message}. Is there an endless loop?\n`); codigo = 124; } else if (e instanceof Servindo) { this.nota(e.info.aviso || '(the program stayed in the foreground; the lab stopped it, like Ctrl+C)'); codigo = 130; } else if (e instanceof ErroExpansao) { fds[2].w(`bash: ${e.message}\n`); codigo = 1; } else if (e?.tipo === 'break' || e?.tipo === 'continue') { fds[2].w(`bash: ${e.tipo}: only meaningful in a \`for', \`while', or \`until' loop\n`); codigo = 0; } else if (e?.constructor?.name === 'Retorno') { fds[2].w("bash: return: can only `return' from a function or sourced script\n"); codigo = 2; } else throw e;
    } finally { this.mudo = antes; this.registrar_ = false; }
    this.vars['?'] = String(codigo); this.vars.PWD = this.cwd; this.relogio++;
    const linhas = this.linhasDaTela();
    this.ultima = { texto, codigo, linhas };
    const editor = this.editorPedido; this.editorPedido = null;
    return { linhas, codigo, editor };
  }
  // a linha ainda não acabou (aspas, for sem done, <<FIM sem FIM): o terminal espera o resto, como o bash com o sinal >
  incompleto(texto) {
    if (/(^|[^\\])(\\\\)*\\$/.test(texto)) return true;
    for (const m of texto.matchAll(/(?<!<)<<(-?)\s*(['"]?)([A-Za-z_]\w*)\2(?!<)/g)) if (!texto.slice(m.index).split('\n').slice(1).some(l => (m[1] ? l.replace(/^\t+/, '') : l) === m[3])) return true;
    const l = new Leitor(texto + '\n'); try { while (l.linhaCompleta()); return false; } catch (e) { return e instanceof ErroSintaxe && /unexpected (EOF|end of file)/.test(e.message); }
  }
  linhasDaTela() { // junta os pedaços escritos na tela em linhas com tipo e cor
    const out = []; let cur = null;
    for (const p of this.pedacos) {
      if (p.limpar) { out.push({ t: 'limpar', s: '' }); cur = null; continue; }
      const t = p.fd === 2 && p.cls !== 'prog' ? 'err' : p.fd === 3 ? 'info' : p.cls === 'ok' ? 'ok' : 'out', ls = p.t.split('\n');
      ls.forEach((x, i) => {
        if (i === ls.length - 1 && x === '') { return; }
        if (cur && (cur.t === t || !x)) { cur.s += x; } else { cur = { t, s: x, ...(p.cls ? { cls: p.cls } : {}) }; out.push(cur); }
        if (i < ls.length - 1) cur = null;
      });
      if (p.t.endsWith('\n')) cur = null;
    }
    return out.map(l => ({ ...l, s: l.s.replace(/\t/g, '        ').replace(/[\0\x1f\x8b]/g, '·') }));
  }
  chamar(palavras, fds) {
    if (this.registrar_) this.usados.push(palavras[0] === 'sudo' ? palavras.slice(0, 5).join(' ') : palavras.join(' '));
    return super.chamar(palavras, fds);
  }

  // ---------- para o painel ----------
  repoDe(dir = this.cwd) { for (let d = dir; ; d = pai(d)) { if (this.repos.has(d)) return d; if (d === '/') return null; } }
  instantaneo() { const o = { cwd: this.cwd, raiz: null, repo: null, procs: [], servico: null, lab: true }; for (const m of MODULOS) m.painel?.(this, o); return o; }
}

COMANDOS.nano = COMANDOS.vim = COMANDOS.vi = COMANDOS.editar = function (a, io) {
  const f = a.find(x => x[0] !== '-'); if (!f) return io.erro('nano: which file? e.g. nano notes.txt');
  const { abs, no, erro } = this.achar(f);
  if (no?.tipo === 'd') return io.erro(`nano: ${f}: Is a directory`);
  if (erro && (erro !== 'No such file or directory' || !this.fs.has(pai(abs)))) return io.erro(`nano: ${f}: ${erro}`);
  if (no && !this.pode(no, 'r')) return io.erro(`nano: ${f}: Permission denied`);
  this.nota(`opening ${f} in the editor…`); this.editorPedido = abs;
};
COMANDOS['reset-lab'] = function () { this.reiniciar(); this.nota('lab reset: everything is back to the start of this step.'); };
COMANDOS.which = function (a, io) { let c = 0; for (const n of a) { const p = this.noPath(n); if (p) io.sai(p); else if (COMANDOS[n] && !['cd', 'export', 'read', 'set', 'exit'].includes(n)) io.sai('/usr/bin/' + n); else c = 1; } return c; };
export { COMANDOS, HOME, linhasDe };

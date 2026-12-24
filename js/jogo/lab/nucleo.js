// Raven.sh: o núcleo do laboratório. Guarda o sistema de arquivos simulado (com dono, grupo, permissão, data e disco)
// e executa a árvore que o bash.js leu: expansão de palavras, redireções, pipes, funções, scripts e set -euo pipefail.
// Tudo é dado em memória: nada aqui toca a máquina de quem joga.
import { Leitor, ErroSintaxe, conta, padraoRegex, escapes } from './bash.js';

export const HOME = '/home/raven';
const LIMITE = 40000;        // passos por linha digitada: um laço infinito para aqui
const LIMITE_TEXTO = 4e6;

export class Saida { constructor(codigo) { this.codigo = codigo; } }       // exit
class Retorno { constructor(codigo) { this.codigo = codigo; } }             // return
class Laco { constructor(tipo, n) { this.tipo = tipo; this.n = n; } }       // break e continue
class ErroExpansao extends Error {}                                         // aborta a linha (ou o script)
export class Limite extends Error {}
export class Servindo { constructor(info) { this.info = info; } }           // o programa ficou no ar (servidor)

// ---------- caminhos ----------
export function normalizar(caminho, cwd = HOME) {
  let p = String(caminho || '');
  if (p === '~' || p.startsWith('~/')) p = HOME + p.slice(1);
  if (!p.startsWith('/')) p = (cwd === '/' ? '' : cwd) + '/' + p;
  const partes = [];
  for (const s of p.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') partes.pop(); else partes.push(s);
  }
  return '/' + partes.join('/');
}
export const pai = p => p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/';
export const nome = p => p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1);
export const rel = (p, base) => p === base ? '.' : p.startsWith(base === '/' ? '/' : base + '/') ? p.slice(base === '/' ? 1 : base.length + 1) : p;
export const porByte = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export const bytes = s => { let n = 0; for (const c of s) { const k = c.codePointAt(0); n += k < 128 ? 1 : k < 2048 ? 2 : k < 65536 ? 3 : 4; } return n; };
export const linhasDe = t => t === '' ? [] : (t.endsWith('\n') ? t.slice(0, -1) : t).split('\n');

// rwxr-xr-x <-> 755 (com setgid e sticky, que aparecem nas pastas compartilhadas)
export function modoTexto(m) {
  const t = [6, 3, 0].map(s => ((m >> s) & 4 ? 'r' : '-') + ((m >> s) & 2 ? 'w' : '-') + ((m >> s) & 1 ? 'x' : '-')).join('').split('');
  if (m & 0o2000) t[5] = t[5] === 'x' ? 's' : 'S';
  if (m & 0o1000) t[8] = t[8] === 'x' ? 't' : 'T';
  return t.join('');
}

// ---------- entrada e saída ----------
export class Texto { // de onde se lê
  constructor(t) { this.t = t; this.p = 0; }
  resto() { const r = this.t.slice(this.p); this.p = this.t.length; return r; }
  linha() { if (this.p >= this.t.length) return null; const f = this.t.indexOf('\n', this.p), fim = f < 0 ? this.t.length : f; const l = this.t.slice(this.p, fim); this.p = Math.min(this.t.length, fim + 1); return { l, inteira: f >= 0 }; }
}
export class Balde { // onde se escreve, quando alguém vai ler depois
  constructor() { this.t = ''; }
  w(x) { this.t += x; if (this.t.length > LIMITE_TEXTO) throw new Limite('too much output'); }
}
const NADA = { w() {} };
class Tela { // a tela do terminal: guarda pedaços com a cor
  constructor(fd, pedacos) { this.fd = fd; this.pedacos = pedacos; this.tela = true; }
  w(t, cls) { if (t !== '') this.pedacos.push({ fd: this.fd, t, cls }); }
}

export class Nucleo {
  iniciarNucleo(c) {
    this.fs = new Map();
    this.usuario = c.usuario || 'raven';
    this.contas = { root: { uid: 0, grupo: 'root', grupos: [] }, raven: { uid: 1000, grupo: 'equipe', grupos: [] }, patch: { uid: 1001, grupo: 'equipe', grupos: [] }, relay: { uid: 1002, grupo: 'equipe', grupos: [] }, visitante: { uid: 1100, grupo: 'visitantes', grupos: [] }, ...(c.contas || {}) };
    this.gids = { root: 0, equipe: 1000, visitantes: 1100, ...(c.gids || {}) };
    this.host = c.host || 'centro';
    this.casa = c.casa || HOME;
    this.cwd = this.casa;
    this.agora = Date.parse((c.agora || '2026-03-10T02:14:00') + 'Z'); // relógio do laboratório (hora local, -03)
    this.vars = { HOME: this.casa, USER: this.usuario, PATH: '/usr/local/bin:/usr/bin:/bin', PWD: this.casa, SHELL: '/bin/bash', '?': '0', PIPESTATUS: ['0'] };
    this.exportadas = new Set(['HOME', 'USER', 'PATH', 'PWD', 'SHELL']);
    this.funcoes = {};
    this.opc = {};
    this.args = []; this.nome0 = 'bash';
    this.script = null; // nome do script em execução, para as mensagens de erro
    this.linha = 0; this.semE = 0; this.fundo = 0; this.passos = 0; this.pilha = 0;
    this.pedacos = [];
    this.discos = (c.discos || [{ fonte: '/dev/sda1', ponto: '/', total: 20 * 2 ** 30, base: 7.3 * 2 ** 30 }]).map(d => ({ ...d }));
    this.fantasmas = []; // arquivos apagados que um processo ainda segura
    for (const d of ['/', '/home', '/tmp', '/srv', '/etc', '/var', '/var/log', '/usr', '/usr/bin', '/usr/local', '/usr/local/bin', '/opt']) this.fs.set(d, this.novoNo('d', { modo: d === '/tmp' ? 0o1777 : 0o755, dono: 'root', grupo: 'root' }));
    this.mkdirp(this.casa, 'raven');
  }
  novoNo(tipo, extra = {}) {
    const dono = extra.dono || this.usuario;
    return { tipo, ...(tipo === 'f' ? { conteudo: '' } : {}), modo: tipo === 'd' ? 0o755 : 0o644, dono, grupo: extra.grupo || this.contas[dono]?.grupo || dono, mtime: this.agora, ...extra };
  }
  mkdirp(p, dono = this.usuario) {
    let atual = '';
    for (const s of p.split('/').filter(Boolean)) {
      atual += '/' + s;
      if (!this.fs.has(atual)) this.fs.set(atual, this.novoNo('d', { dono }));
    }
  }
  filhos(dir, ocultos = false) {
    const pref = dir === '/' ? '/' : dir + '/';
    const out = [];
    for (const p of this.fs.keys()) if (p !== dir && p.startsWith(pref) && !p.includes('/', pref.length) && (ocultos || p[pref.length] !== '.')) out.push(p);
    return out.sort((a, b) => porByte(nome(a), nome(b)));
  }
  caminho(p) { return normalizar(p === '~' || String(p).startsWith('~/') ? this.casa + String(p).slice(1) : p, this.cwd); }
  gruposDe(u) { const c = this.contas[u]; return c ? [c.grupo, ...(c.grupos || [])] : []; }
  // dono, grupo, outros: vale só o primeiro trio que se aplica. O root passa por tudo.
  pode(no, acao, usuario = this.usuario) {
    if (!no) return true;
    const bit = acao === 'r' ? 4 : acao === 'w' ? 2 : 1;
    if (usuario === 'root') return acao !== 'x' || no.tipo === 'd' || !!(no.modo & 0o111);
    if (no.dono === usuario) return !!((no.modo >> 6) & bit);
    if (this.gruposDe(usuario).includes(no.grupo)) return !!((no.modo >> 3) & bit);
    return !!(no.modo & bit);
  }
  // para chegar a um caminho é preciso o x em todas as pastas do meio
  alcanca(p, usuario = this.usuario) {
    if (usuario === 'root') return true;
    for (let d = pai(p); ; d = pai(d)) { const n = this.fs.get(d); if (n && !this.pode(n, 'x', usuario)) return false; if (d === '/') return true; }
  }
  // o nó de um caminho, ou a mensagem do erro do sistema
  achar(p) {
    const abs = this.caminho(p);
    if (!this.alcanca(abs)) return { abs, erro: 'Permission denied' };
    const no = this.fs.get(abs);
    if (!no) { const d = this.fs.get(pai(abs)); return { abs, erro: d && d.tipo !== 'd' ? 'Not a directory' : 'No such file or directory' }; }
    if (/.\/$/.test(p) && no.tipo !== 'd') return { abs, erro: 'Not a directory' };
    return { abs, no };
  }
  podeCriarEm(abs) { // apagar, criar ou mover mexe na PASTA
    const d = this.fs.get(pai(abs));
    if (!d) return 'No such file or directory';
    if (d.tipo !== 'd') return 'Not a directory';
    if (!this.alcanca(abs) || !this.pode(d, 'w')) return 'Permission denied';
    const no = this.fs.get(abs);
    if (no && (d.modo & 0o1000) && this.usuario !== 'root' && no.dono !== this.usuario && d.dono !== this.usuario) return 'Operation not permitted';
    return null;
  }
  ler(p) { const n = this.fs.get(this.caminho(p)); return n && n.tipo === 'f' ? n.conteudo : null; }
  escrever(p, conteudo) { // sem olhar permissão: usado pelo editor e pelo próprio laboratório
    const abs = this.caminho(p);
    this.mkdirp(pai(abs));
    const n = this.fs.get(abs);
    if (n && n.tipo === 'f') { n.conteudo = conteudo; n.mtime = this.agora; delete n.tam; } else this.fs.set(abs, this.novoNo('f', { conteudo }));
  }
  existe(p) { return this.fs.has(this.caminho(p)); }

  // ---------- disco ----------
  tamanho(no) { return no.tipo === 'd' ? 4096 : no.tam ?? bytes(no.conteudo); }
  blocosDu(no) { return no.tipo === 'f' && !this.tamanho(no) ? 0 : this.blocos(no); }
  blocos(no) { return no.tipo === 'd' ? 4096 : Math.ceil(this.tamanho(no) / 4096) * 4096; }
  discoDe(p) { return this.discos.filter(d => p === d.ponto || p.startsWith(d.ponto === '/' ? '/' : d.ponto + '/')).sort((a, b) => b.ponto.length - a.ponto.length)[0]; }
  usado(d) {
    let n = d.base || 0;
    for (const [p, no] of this.fs) if ((no.tam || no.conteudo?.length > 1e5) && this.discoDe(p) === d) n += this.blocos(no);
    for (const f of this.fantasmas) if (this.discoDe(f.caminho) === d) n += f.tam;
    return n;
  }
  cheio(p) { const d = this.discoDe(p); return d.total - this.usado(d) <= 0; }

  // abre um arquivo para escrita; devolve o destino ou a mensagem de erro
  abrir(p, somar) {
    if (p === '/dev/null') return { w: NADA };
    if (p === '/dev/stderr' || p === '/dev/stdout') return { fd: p.endsWith('err') ? 2 : 1 };
    const abs = this.caminho(p), no = this.fs.get(abs);
    if (no?.tipo === 'd') return { erro: 'Is a directory' };
    if (no) { if (!this.alcanca(abs) || !this.pode(no, 'w')) return { erro: 'Permission denied' }; } else { const e = p.endsWith('/') ? 'Is a directory' : this.podeCriarEm(abs); if (e) return { erro: e }; }
    if (!no) this.fs.set(abs, this.novoNo('f', { grupo: this.grupoNovo(abs) }));
    else if (!somar) { no.conteudo = ''; delete no.tam; }
    const alvo = this.fs.get(abs), sh = this;
    alvo.mtime = this.agora;
    return { w: { arq: abs, w(t) { if (!t) return; if (sh.cheio(abs)) { this.falhou = 'No space left on device'; return; } alvo.conteudo += t; if (alvo.tam) alvo.tam += bytes(t); if (alvo.conteudo.length > LIMITE_TEXTO) throw new Limite('file too big'); } } };
  }
  grupoNovo(abs) { const d = this.fs.get(pai(abs)); return d && (d.modo & 0o2000) ? d.grupo : this.contas[this.usuario]?.grupo || this.usuario; } // setgid na pasta

  // ---------- variáveis ----------
  valorDe(n) {
    if (/^\d+$/.test(n)) return n === '0' ? this.nome0 : this.args[n - 1];
    switch (n) {
      case '#': return String(this.args.length);
      case '@': case '*': return this.args.join(' ');
      case '$': return '4021'; case '!': return this.ultimoFundo || ''; case '-': return Object.keys(this.opc).filter(k => k.length === 1 && this.opc[k]).join('');
      case 'RANDOM': this.sorte = ((this.sorte || 4021) * 1103515245 + 12345) & 0x7fffffff; return String(this.sorte % 32768);
      case 'BASH_SOURCE': return this.script ? this.nome0 : undefined;
      case 'LINENO': return String(this.linha);
      case 'HOSTNAME': return this.host;
      case 'UID': case 'EUID': return String(this.contas[this.usuario]?.uid ?? 1000);
    }
    const v = Object.hasOwn(this.vars, n) ? this.vars[n] : undefined;
    return Array.isArray(v) ? v[0] : v;
  }
  gravar(n, v) {
    if (this.somenteLeitura?.has(n)) throw new ErroExpansao(`${n}: readonly variable`);
    if (this.inteiras?.has(n) && typeof v === 'string') v = String(this.conta(v)); // declare -i
    this.vars[n] = v; if (this.opc.a) this.exportadas.add(n); // set -a: o que for definido vai para os programas chamados
  }
  // valor de uma parte { v, op, arg... }: texto, ou lista para "$@" e "${a[@]}"
  variavel(p) {
    if (p.v === 'BASH_SOURCE' && p.idx) p = { ...p, idx: null };
    const lista = () => p.v === '@' || p.v === '*' ? this.args.slice() : [this.vars[p.v]].flat().filter(x => x !== undefined);
    const idx = p.idx ? this.texto(p.idx) : null;
    const todos = p.v === '@' || p.v === '*' || idx === '@' || idx === '*';
    if (p.tam) return todos ? String(lista().length) : String([...(idx != null ? this.indice(p.v, idx) : this.valorDe(p.v)) ?? ''].length);
    let v = todos ? lista() : idx != null ? this.indice(p.v, idx) : this.valorDe(p.v);
    const op = p.op;
    if (v === undefined && this.opc.u && !(op && /^:?[-+=?]$/.test(op)) && p.v !== '!') throw new ErroExpansao(`${p.v}: unbound variable`);
    if (!op) return todos && (p.v === '*' || idx === '*') && p.q ? v.join(this.vars.IFS?.[0] ?? ' ') : v ?? '';
    const vazio = todos ? !v.length : v === undefined || (op[0] === ':' && v === '');
    switch (op) {
      case ':-': case '-': return vazio ? this.texto(p.arg) : v;
      case ':+': case '+': return vazio ? '' : this.texto(p.arg);
      case ':=': case '=': if (vazio) { v = this.texto(p.arg); this.gravar(p.v, v); } return v;
      case ':?': case '?': if (vazio) throw new ErroExpansao(`${p.v}: ${this.texto(p.arg) || 'parameter null or not set'}`); return v;
    }
    const um = x => {
      x = x ?? '';
      if (op === ':') {
        const m = this.texto(p.arg).match(/^\s*([^:]*)(?::(.*))?$/);
        let i = this.conta(m[1] || '0'); const cs = [...x];
        if (i < 0) i = Math.max(0, cs.length + i);
        const n = m[2] == null ? cs.length : this.conta(m[2]);
        return cs.slice(i, n < 0 ? cs.length + n : i + n).join('');
      }
      const pad = padraoRegex(this.pedacos_(p.arg), { ponto: '[\\s\\S]' });
      if (op === '^^') return x.toUpperCase(); if (op === ',,') return x.toLowerCase();
      if (op === '^') return x.charAt(0).toUpperCase() + x.slice(1); if (op === ',') return x.charAt(0).toLowerCase() + x.slice(1);
      if (op === '#') { for (let k = 0; k <= x.length; k++) if (new RegExp(`^(?:${pad})$`).test(x.slice(0, k))) return x.slice(k); return x; }
      if (op === '##') { for (let k = x.length; k >= 0; k--) if (new RegExp(`^(?:${pad})$`).test(x.slice(0, k))) return x.slice(k); return x; }
      if (op === '%') { for (let k = x.length; k >= 0; k--) if (new RegExp(`^(?:${pad})$`).test(x.slice(k))) return x.slice(0, k); return x; }
      if (op === '%%') { for (let k = 0; k <= x.length; k++) if (new RegExp(`^(?:${pad})$`).test(x.slice(k))) return x.slice(0, k); return x; }
      if (!pad) return x;
      const por = p.arg2 ? this.texto(p.arg2) : '';
      return x.replace(new RegExp((op === '/#' ? '^' : '') + `(?:${pad})` + (op === '/%' ? '$' : ''), op === '//' ? 'g' : ''), () => por);
    };
    if (todos && op === ':') { const m = this.texto(p.arg).match(/^\s*([^:]*)(?::(.*))?$/), L = p.v === '@' || p.v === '*' ? [this.nome0, ...v] : v; let i = this.conta(m[1] || '0'); if (i < 0) i = Math.max(0, L.length + i); return L.slice(i, m[2] == null ? undefined : i + this.conta(m[2])); }
    return Array.isArray(v) ? v.map(um) : um(v);
  }
  conta(t) { try { return conta(t, n => this.valorDe(n), (n, v) => this.gravar(n, String(v))); } catch (e) { if (e instanceof ErroExpansao) throw e; throw new ErroExpansao(e.message); } }
  substituir(arv) { // $( ... )
    const so = arv.itens?.length === 1 && arv.itens[0], rd = so?.tipo === 'simples' && !so.palavras.length && !so.atrib.length && so.redir.length === 1 && so.redir[0];
    if (rd && rd.op === '<') { const f = this.redirecionar(so.redir, this.fds); if (!f) { this.ultimaSub = 1; return ''; } this.ultimaSub = 0; return f[0].resto().replace(/\n+$/, ''); } // $(< arquivo): o conteúdo dele
    const b = new Balde();
    this.nivel = (this.nivel || 0) + 1; try { this.ultimaSub = this.subshell(() => this.exec(arv, { ...this.fds, 1: b })); } finally { this.nivel--; }
    return b.t.replace(/\n+$/, '');
  }
  valor(p) {
    if ('v' in p) return this.variavel(p);
    if ('c' in p) return this.substituir(p.c);
    if ('p' in p) { const b = new Balde(); this.subshell(() => this.exec(p.p, { ...this.fds, 1: b })); const f = `/dev/fd/${63 - (this.fdSub = ((this.fdSub ?? -1) + 1) % 40)}`; this.fs.set(f, this.novoNo('f', { conteudo: b.t })); this.fdsAbertos?.push(f); return f; }
    return String(this.conta(this.texto(p.a)));
  }
  til(l) { return l === '~' || l.startsWith('~/') ? this.casa + l.slice(1) : l.replace(/^~(\w+)(?=\/|$)/, (m, u) => u === 'root' ? '/root' : this.contas[u] ? '/home/' + u : m); }
  pedacos_(partes = []) { return partes.map((p, i) => 'l' in p ? { l: i === 0 && !p.q ? this.til(p.l) : p.l, q: p.q } : { l: [this.valor(p)].flat().join(' '), q: p.q }); }
  texto(partes = []) { return this.pedacos_(partes).map(p => p.l).join(''); } // sem partir em palavras
  // { } de listas e sequências: a{1,2} e {1..5}, antes das outras expansões
  chaves(partes) {
    if (!partes.some(p => !p.q && p.l?.includes('{'))) return [partes];
    const at = partes.flatMap(p => 'l' in p && !p.q ? [...p.l].map(c => ({ l: c, q: false })) : [p]);
    const eh = (k, c) => at[k].q === false && at[k].l === c;
    for (let i = 0; i < at.length; i++) {
      if (!eh(i, '{') ) continue;
      let prof = 0, f = -1; const virg = [];
      for (let k = i; k < at.length; k++) { if (eh(k, '{')) prof++; else if (eh(k, '}') && --prof === 0) { f = k; break; } else if (prof === 1 && eh(k, ',')) virg.push(k); }
      if (f < 0) continue;
      let opcoes = null;
      if (virg.length) { const c = [i, ...virg, f]; opcoes = c.slice(1).map((k, j) => at.slice(c[j] + 1, k)); } else {
        const m = at.slice(i + 1, f).map(p => p.q === false && p.l != null ? p.l : '\0').join('').match(/^(-?\d+|[a-zA-Z])\.\.(-?\d+|[a-zA-Z])(?:\.\.(-?\d+))?$/);
        if (m) {
          const letra = /[a-zA-Z]/.test(m[1]), a = letra ? m[1].charCodeAt(0) : Number(m[1]), b = letra ? m[2].charCodeAt(0) : Number(m[2]), passo = Math.abs(Number(m[3] || 1)) || 1, larg = /^-?0\d/.test(m[1]) || /^-?0\d/.test(m[2]) ? Math.max(m[1].length, m[2].length) : 0;
          opcoes = [];
          for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? passo : -passo) { opcoes.push([{ l: letra ? String.fromCharCode(x) : String(x).padStart(larg, '0'), q: false }]); if (opcoes.length > 5000) throw new Limite('sequence too long'); }
        }
      }
      if (opcoes) return opcoes.flatMap(o => this.chaves([...at.slice(0, i), ...o, ...at.slice(f + 1)]));
    }
    return [partes];
  }
  // uma palavra vira zero, uma ou várias: parte nos espaços e abre os * ? [ ]
  palavras(partes) { return this.chaves(partes).flatMap(p => this.campos(p)); }
  campos(partes) {
    const out = []; let cur = [], tem = false, arroba = false;
    const fecha = () => { if (tem) out.push(cur); cur = []; tem = false; };
    const ifs = this.vars.IFS ?? ' \t\n';
    const solto = v => {
      const branco = [...ifs].filter(c => /\s/.test(c)).join(''), outros = [...ifs].filter(c => !/\s/.test(c)).join('');
      if (!ifs) { if (v) { cur.push({ l: v, q: false }); tem = true; } return; }
      let i = 0;
      while (i < v.length) {
        const c = v[i];
        if (branco.includes(c)) { fecha(); i++; } else if (outros.includes(c)) { if (!tem) { tem = true; cur.push({ l: '', q: true }); } fecha(); i++; while (branco.includes(v[i]) && i < v.length) i++; } else { let k = i; while (k < v.length && !ifs.includes(v[k])) k++; cur.push({ l: v.slice(i, k), q: false }); tem = true; i = k; }
      }
    };
    partes.forEach((p, n) => {
      if ('l' in p) { if (p.q || p.l) { cur.push({ l: n === 0 && !p.q ? this.til(p.l) : p.l, q: p.q }); tem = true; } return; }
      const v = this.valor(p);
      if (Array.isArray(v)) {
        if (p.q) { if (!v.length) arroba = true; v.forEach((x, k) => { if (k) fecha(); cur.push({ l: x, q: true }); tem = true; }); } else v.forEach((x, k) => { if (k) fecha(); solto(x); });
      } else if (p.q) { cur.push({ l: v, q: true }); tem = true; } else solto(v);
    });
    if (arroba && cur.every(x => x.l === '')) { cur = []; tem = false; }
    fecha();
    return out.flatMap(c => this.abrirPadrao(c));
  }
  abrirPadrao(ps) {
    const puro = ps.map(p => p.l).join('');
    if (!ps.some(p => !p.q && /[*?[]/.test(p.l))) return [puro];
    const segs = [[]];
    for (const p of ps) p.l.split('/').forEach((x, i) => { if (i) segs.push([]); if (x) segs[segs.length - 1].push({ l: x, q: p.q }); });
    let achados = [''];
    segs.forEach((seg, i) => {
      const t = seg.map(p => p.l).join(''), magico = seg.some(p => !p.q && /[*?[]/.test(p.l)), fim = i === segs.length - 1;
      achados = achados.flatMap(base => {
        if (!magico) { const q = base + t + (fim ? '' : '/'); return !t || this.existe(q) ? [q] : []; }
        const dir = this.caminho(base || '.'), no = this.fs.get(dir);
        if (no?.tipo !== 'd' || !this.pode(no, 'r')) return [];
        const re = new RegExp('^' + padraoRegex(seg) + '$');
        return this.filhos(dir, t[0] === '.').map(nome).filter(n => re.test(n) && (fim || this.fs.get(normalizar(n, dir)).tipo === 'd')).map(n => base + n + (fim ? '' : '/'));
      });
    });
    return achados.length ? achados.sort(porByte) : [puro];
  }

  // ---------- execução ----------
  prefixo() { return this.script ? `${this.script}: line ${this.linha}: ` : 'bash: '; }
  reclamar(fds, msg) { fds[2].w(this.prefixo() + msg + '\n'); }
  passo() { if (++this.passos > LIMITE) throw new Limite(`stopped after ${LIMITE} steps`); }

  subshell(f) { // muda variáveis e pasta sem afetar quem chamou
    const s = { vars: this.vars, exportadas: this.exportadas, cwd: this.cwd, funcoes: this.funcoes, opc: this.opc, args: this.args, usuario: this.usuario };
    this.vars = { ...this.vars }; this.exportadas = new Set(this.exportadas); this.funcoes = { ...this.funcoes }; this.opc = { ...this.opc };
    if (++this.pilha > 60) { this.pilha = 0; throw new Limite('too many nested calls'); }
    try { return f(); } catch (e) { if (e instanceof Saida) return e.codigo; if (e instanceof ErroExpansao) { this.reclamar(this.fds, e.message); return 1; } throw e; } finally { Object.assign(this, s); this.pilha--; }
  }
  sair(codigo) { this.vars['?'] = String(codigo); if (codigo && this.opc.e && !this.semE) throw new Saida(codigo); return codigo; }
  semErrexit(f) { this.semE++; try { return f(); } finally { this.semE--; } }

  exec(no, fds) {
    this.passo();
    const antes = this.fds; this.fds = fds;
    try {
      switch (no.tipo) {
        case 'lista': { let c = 0; for (const x of no.itens) { c = this.exec(x, fds); this.vars['?'] = String(c); } return c; }
        case 'e': case 'ou': {
          const c = this.semErrexit(() => this.exec(no.esq, fds));
          this.vars['?'] = String(c);
          return (c === 0) === (no.tipo === 'e') ? this.exec(no.dir, fds) : c;
        }
        case 'fundo': { this.ultimoFundo = String(5000 + ++this.fundo); try { this.subshell(() => this.exec(no.cmd, { ...fds, 0: new Texto('') })); } catch (e) { if (!(e instanceof Servindo) || !this.aoServir) throw e; this.aoServir(e.info); } if (!this.script) this.nota(`[${this.fundo}] ${this.ultimoFundo}`); return 0; }
        case 'pipe': return this.pipe(no, fds);
        case 'simples': return this.simples(no, fds);
        case 'funcao': this.funcoes[no.nome] = no.corpo; return 0;
      }
      this.linha = no.ln;
      const f = this.redirecionar(no.redir, fds);
      if (!f) return this.sair(1);
      this.fds = f;
      if (no.tipo === 'grupo') return this.exec(no.corpo, f);
      if (no.tipo === 'sub') return this.sair(this.subshell(() => this.exec(no.corpo, f)));
      if (no.tipo === 'conta') { try { return this.sair(this.conta(this.texto(no.a)) ? 0 : 1); } catch (e) { if (!(e instanceof ErroExpansao)) throw e; this.reclamar(f, `((: ${e.message}`); return this.sair(1); } }
      if (no.tipo === 'cond') return this.sair(this.condicao(no.cond) ? 0 : 1);
      if (no.tipo === 'se') {
        for (const r of no.ramos) if (this.semErrexit(() => this.exec(r.cond, f)) === 0) return this.exec(r.corpo, f);
        return no.senao ? this.exec(no.senao, f) : 0;
      }
      if (no.tipo === 'caso') {
        const alvo = this.texto(no.alvo);
        for (const k of no.casos) if (k.padroes.some(p => new RegExp('^(?:' + padraoRegex(this.pedacos_(p), { ponto: '[\\s\\S]' }) + ')$').test(alvo))) return this.exec(k.corpo, f);
        return 0;
      }
      // laços
      const itens = no.tipo === 'para' ? (no.itens ? no.itens.flatMap(p => this.palavras(p)) : this.args.slice()) : null;
      let c = 0, k = 0;
      const contas = no.tipo === 'paraC' ? no.p.map(x => () => this.conta(this.texto(x) || '1')) : null;
      if (contas) contas[0]();
      for (;;) {
        this.passo();
        if (contas) { if (k++) contas[2](); if (!contas[1]()) break; } else if (itens) { if (k >= itens.length) break; this.gravar(no.nome, itens[k++]); } else if ((this.semErrexit(() => this.exec(no.cond, f)) === 0) === no.ate) break;
        try { c = this.exec(no.corpo, f); } catch (e) {
          if (!(e instanceof Laco)) throw e;
          if (e.n > 1) { e.n--; throw e; }
          c = 0;
          if (e.tipo === 'break') break;
        }
      }
      return c;
    } finally { this.fds = antes; }
  }
  pipe(no, fds) {
    let entrada = fds[0]; const codigos = [];
    no.cmds.forEach((c, i) => {
      const ultimo = i === no.cmds.length - 1, b = ultimo ? null : new Balde();
      const f = { ...fds, 0: entrada, ...(b ? { 1: b } : {}) };
      const nega = no.nega ? g => this.semErrexit(g) : g => g();
      codigos.push(no.cmds.length === 1 ? nega(() => this.exec(c, f)) : this.semErrexit(() => this.subshell(() => { this.fds = f; return this.exec(c, f); })));
      if (b) entrada = new Texto(b.t);
    });
    this.vars.PIPESTATUS = codigos.map(String);
    let c = codigos[codigos.length - 1];
    if (this.opc.pipefail) c = codigos.reduce((a, x) => x || a, 0);
    if (no.nega) { c = c ? 0 : 1; this.vars['?'] = String(c); return c; }
    return no.cmds.length > 1 ? this.sair(c) : c;
  }
  redirecionar(redir, fds) {
    if (!redir?.length) return fds;
    const f = { ...fds };
    for (const r of redir) {
      const alvos = r.op === '<<' || r.op === '<<<' ? [this.texto(r.palavra)] : this.palavras(r.palavra);
      if (alvos.length !== 1) { this.reclamar(fds, `${r.palavra.map(p => p.v ? '$' + p.v : p.l ?? '').join('')}: ambiguous redirect`); return null; }
      const alvo = alvos[0], fd = r.fd ?? (r.op[0] === '<' ? 0 : 1);
      if (r.op === '<<') f[fd] = new Texto(alvo);
      else if (r.op === '<<<') f[fd] = new Texto(alvo + '\n');
      else if (r.op === '<') {
        if (alvo === '/dev/null') { f[fd] = new Texto(''); continue; }
        const { no, erro } = this.achar(alvo);
        const e = erro || (no.tipo === 'd' ? 'Is a directory' : !this.pode(no, 'r') ? 'Permission denied' : null);
        if (e) { this.reclamar(fds, `${alvo}: ${e}`); return null; }
        f[fd] = new Texto(no.conteudo);
      } else if (r.op === '>&' || r.op === '<&') {
        if (alvo === '-') f[fd] = NADA;
        else if (/^\d$/.test(alvo)) { if (!f[alvo]) { this.reclamar(fds, `${alvo}: Bad file descriptor`); return null; } f[fd] = f[alvo]; } else { const a = this.abrir(alvo, false); if (a.erro) { this.reclamar(fds, `${alvo}: ${a.erro}`); return null; } f[1] = f[2] = a.w; }
      } else {
        const a = this.abrir(alvo, r.op.includes('>>'));
        if (a.erro) { this.reclamar(fds, `${this.caixa ? "can't create " : ''}${alvo}: ${a.erro}`); return null; }
        const w = a.w || f[a.fd];
        if (r.op[0] === '&') f[1] = f[2] = w; else f[fd] = w;
      }
    }
    return f;
  }
  indice(n, i) { const a = [this.vars[n]].flat(); const k = this.conta(i); return a[k < 0 ? a.length + k : k]; }
  rastro(L, fds) { fds[2].w(`${'+'.repeat(1 + (this.nivel || 0))} ${L.map(p => citado(p)).join(' ')}\n`); } // bash -x: um + por nível de $( )
  simples(no, fds) {
    this.linha = no.ln;
    this.ultimaSub = 0;
    let palavras; const abertos = this.fdsAbertos; this.fdsAbertos = [];
    try {
      palavras = no.palavras.flatMap(p => this.palavras(p));
      if (this.opc.x && palavras.length) this.rastro(palavras, fds);
      const f = this.redirecionar(no.redir, fds);
      if (!f) return this.sair(1);
      if (!palavras.length) {
        for (const a of no.atrib) { this.atribuir(a); if (this.opc.x && !a.lista && a.idx == null && !a.soma) fds[2].w(`${'+'.repeat(1 + (this.nivel || 0))} ${a.nome}=${citado(this.valorDe(a.nome) ?? '', true)}\n`); }
        return this.sair(this.ultimaSub);
      }
      let volta = null;
      if (no.atrib.length) { volta = { vars: { ...this.vars }, exportadas: new Set(this.exportadas) }; for (const a of no.atrib) { this.atribuir(a); this.exportadas.add(a.nome); } }
      try { const c = this.chamar(palavras, f); this.vars.PIPESTATUS = [String(c)]; return this.sair(c); } catch (e) {
        if (e instanceof Servindo) e.info.proc = { ...e.info.proc, abertos: [...new Set([...(e.info.proc?.abertos || []), f[1]?.arq, f[2]?.arq].filter(Boolean))] }; // o programa que ficou no ar segura o log aberto
        throw e;
      } finally {
        if (volta) for (const { nome: n } of no.atrib) { if (volta.vars[n] === undefined) delete this.vars[n]; else this.vars[n] = volta.vars[n]; if (!volta.exportadas.has(n)) this.exportadas.delete(n); }
      }
    } catch (e) {
      if (!(e instanceof ErroExpansao)) throw e;
      this.reclamar(fds, e.message);
      this.vars['?'] = '1';
      if (this.script || /unbound|: /.test(e.message)) throw new Saida(this.caixa ? 2 : this.script || !/unbound variable$/.test(e.message) ? 1 : 127);
      return 1;
    } finally { for (const x of this.fdsAbertos) this.fs.delete(x); this.fdsAbertos = abertos; }
  }
  atribuir(a) {
    const t = () => { const v = a.valor.filter(p => !('l' in p) || p.l || p.q); return this.texto(v); };
    if (a.lista) { const v = a.lista.flatMap(p => this.palavras(p)); this.gravar(a.nome, a.soma ? [...[this.vars[a.nome] ?? []].flat(), ...v] : v); return; }
    if (a.idx != null) { const arr = [this.vars[a.nome] ?? []].flat(); arr[this.conta(a.idx)] = t(); this.gravar(a.nome, arr); return; }
    this.gravar(a.nome, a.soma ? (this.valorDe(a.nome) ?? '') + t() : t());
  }
  condicao(c) {
    if (c.ou) return this.condicao(c.ou[0]) || this.condicao(c.ou[1]);
    if (c.e) return this.condicao(c.e[0]) && this.condicao(c.e[1]);
    if (c.nao) return !this.condicao(c.nao);
    const p = c.p, op = p.length === 3 ? this.texto(p[1]) : null;
    if (op === '=~') { const m = new RegExp(p[2].map(x => { const v = 'l' in x ? x.l : String(this.valor(x)); return x.q && 'l' in x ? v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : v; }).join('')).exec(this.texto(p[0])); this.vars.BASH_REMATCH = m ? [...m].map(x => x ?? '') : []; return !!m; }
    if (op === '==' || op === '=' || op === '!=') return new RegExp('^(?:' + padraoRegex(this.pedacos_(p[2]), { ponto: '[\\s\\S]' }) + ')$').test(this.texto(p[0])) === (op !== '!=');
    if (op === '<' || op === '>') { const [a, b] = [this.texto(p[0]), this.texto(p[2])]; return op === '<' ? a < b : a > b; }
    if (op && /^-(eq|ne|lt|le|gt|ge)$/.test(op)) { const [a, b] = [this.conta(this.texto(p[0])), this.conta(this.texto(p[2]))]; return this.compara(a, op, b); }
    return this.testar(p.map(x => this.texto(x)));
  }
  compara(a, op, b) { return { '-eq': a === b, '-ne': a !== b, '-lt': a < b, '-le': a <= b, '-gt': a > b, '-ge': a >= b }[op]; }
  // test e [ ]
  testar(a) {
    if (!a.length) return false;
    const ou = a.indexOf('-o'); if (ou > 0) return this.testar(a.slice(0, ou)) || this.testar(a.slice(ou + 1));
    const e = a.indexOf('-a'); if (e > 0) return this.testar(a.slice(0, e)) && this.testar(a.slice(e + 1));
    if (a.length === 1) return a[0] !== '';
    if (a[0] === '!') return !this.testar(a.slice(1));
    if (a.length === 2) {
      const [op, x] = a, { no } = this.achar(x || ' ');
      switch (op) {
        case '-n': return x !== ''; case '-z': return x === '';
        case '-e': return !!no; case '-f': return no?.tipo === 'f'; case '-d': return no?.tipo === 'd'; case '-s': return !!no && this.tamanho(no) > 0;
        case '-r': case '-w': case '-x': return !!no && this.pode(no, op[1]);
        case '-g': return !!no && !!(no.modo & 0o2000); case '-k': return !!no && !!(no.modo & 0o1000); case '-u': return !!no && !!(no.modo & 0o4000); case '-L': case '-h': return false; case '-v': return this.valorDe(x) !== undefined;
      }
      throw new ErroExpansao(`[: ${op}: unary operator expected`);
    }
    if (a.length === 3) {
      const [x, op, y] = a;
      if (op === '=' || op === '==') return x === y; if (op === '!=') return x !== y;
      if (/^-(eq|ne|lt|le|gt|ge)$/.test(op)) { for (const n of [x, y]) if (!/^\s*[-+]?\d+\s*$/.test(n)) throw new ErroExpansao(`[: ${n}: integer expression expected`); return this.compara(Number(x), op, Number(y)); }
      if (op === '<' || op === '>') return op === '<' ? x < y : x > y;
      if (op === '-nt' || op === '-ot') { const m = [x, y].map(p => this.achar(p).no?.mtime ?? -1); return op === '-nt' ? m[0] > m[1] : m[0] < m[1]; }
      throw new ErroExpansao(`[: ${op}: binary operator expected`);
    }
    throw new ErroExpansao('[: too many arguments');
  }

  // ---------- comandos ----------
  chamar(palavras, fds) {
    const [cmd, ...a] = palavras;
    if (this.funcoes[cmd]) return this.funcao(cmd, a, fds);
    if (/^\/(usr\/)?bin\/\w/.test(cmd) && !this.fs.has(cmd) && this.comandos[nome(cmd)]) return this.externo(cmd, this.comandos[nome(cmd)], a, fds);
    if (cmd.includes('/')) return this.rodarArquivo(cmd, a, fds, true);
    const f = this.comandos[cmd];
    const noPath = this.noPath(cmd);
    if (noPath) return this.rodarArquivo(noPath, a, fds, true);
    if (!f && this.apelidos?.[cmd] && !this.script) return this.chamar([...this.apelidos[cmd], ...a], fds); // alias só vale na linha digitada
    if (!f) { this.reclamar(fds, `${cmd}: ${EXISTEM.has(cmd) && !this.caixa ? 'this command is not available in the lab' : 'command not found'}`); return 127; }
    return this.externo(cmd, f, a, fds);
  }
  noPath(cmd) { for (const d of (this.vars.PATH || '').split(':')) { const p = (d || '.') + '/' + cmd, no = this.fs.get(this.caminho(p)); if (no?.tipo === 'f' && this.pode(no, 'x')) return p; } return null; }
  externo(cmd, f, a, fds) {
    const sh = this;
    const io = {
      fds, cmd,
      get tty() { return !!fds[1].tela; },
      sai(t, cls) { fds[1].w(t + '\n', cls); }, cru(t) { fds[1].w(t); },
      erro(t, c = 1, cls) { fds[2].w(t + '\n', cls); return c; }, // cls 'prog': andamento, sai pela saída de erro mas não é erro
      nota(t) { sh.nota(t); },
      // tudo o que chega pela entrada; sem arquivo nem pipe, o comando ficaria esperando o teclado
      entrada() { if (!fds[0]) { sh.nota(`(${cmd} is waiting for the keyboard: give it a file, a pipe or <<<. The lab stopped it for you, like Ctrl+C.)`); throw new Saida(130); } return fds[0].resto(); },
    };
    let c;
    try { c = f.call(this, a, io); } catch (e) {
      if (e instanceof SemOpcao || e.constructor === Error) return io.erro(`${nome(cmd)}: ${e.message}`, 2); // o que o laboratório não tem vira recado, nunca tela travada
      if (e instanceof ErroExpansao && /^\[/.test(e.message)) { this.reclamar(fds, e.message); return 2; }
      throw e;
    }
    if (c && typeof c === 'object') c = this.antigo(c, io);
    if (fds[1].falhou) { io.erro(`${cmd}: write error: ${fds[1].falhou}`); fds[1].falhou = null; return 1; }
    return c || 0;
  }
  // comandos do laboratório que devolvem { linhas, codigo }
  antigo(r, io) {
    for (const l of r.linhas) { if (l.t === 'err') io.fds[2].w(l.s + '\n', l.cls); else if (l.t === 'info') this.nota(l.s); else if (l.t === 'limpar') this.pedacos.push({ limpar: true }); else io.fds[1].w(l.s + '\n', l.t === 'ok' ? 'ok' : l.cls); }
    if (r.editor) this.editorPedido = r.editor;
    return r.codigo;
  }
  nota(t) { if (!this.mudo) this.pedacos.push({ fd: 3, t: t + '\n' }); }
  funcao(nomeF, a, fds) {
    const args = this.args, locais = this.locais;
    this.args = a; this.locais = new Map();
    if (++this.pilha > 60) { this.pilha = 0; throw new Limite('too many nested calls'); }
    try { return this.exec(this.funcoes[nomeF], fds); } catch (e) { if (e instanceof Retorno) return e.codigo; throw e; } finally {
      for (const [k, v] of this.locais) if (v === undefined) delete this.vars[k]; else this.vars[k] = v;
      this.args = args; this.locais = locais; this.pilha--;
    }
  }
  ambiente() { return Object.fromEntries([...this.exportadas].filter(k => this.vars[k] !== undefined).map(k => [k, [this.vars[k]].flat()[0]])); }
  // ./script ou bash script: um processo novo, que só enxerga o que foi exportado
  rodarArquivo(p, a, fds, direto, opc = {}) {
    const { no, erro } = this.achar(p);
    if (erro) { this.reclamar(fds, `${p}: ${this.caixa && direto && /^No such/.test(erro) ? 'not found' : erro}`); return erro === 'Permission denied' ? 126 : 127; }
    if (no.tipo === 'd') { this.reclamar(fds, `${p}: Is a directory`); return 126; }
    if (direto && !this.pode(no, 'x')) { this.reclamar(fds, `${p}: Permission denied`); return 126; }
    if (!this.pode(no, 'r')) { fds[2].w(`bash: ${p}: Permission denied\n`); return 126; }
    const cab = /^#!\s*(\S+)(?:[ \t]+(\S+))?/.exec(no.conteudo);
    if (direto && cab) {
      if (/^#![^\n]*\r\n/.test(no.conteudo)) { this.reclamar(fds, `${p}: cannot execute: required file not found`); return 127; }
      if (!/^(\/usr)?\/bin\/(ba|da)?sh$/.test(cab[1]) && !(/\/env$/.test(cab[1]) && /^(ba)?sh$/.test(cab[2]))) { this.reclamar(fds, `${p}: ${cab[1]}: bad interpreter: No such file or directory`); return 126; }
      if (this.caixa && /bash$/.test(cab[2] && /env$/.test(cab[1]) ? cab[2] : cab[1])) { this.reclamar(fds, `${p}: not found`); return 127; } // nas imagens pequenas não há bash
      if (/^-\w+$/.test(cab[2] || '')) for (const c of cab[2].slice(1)) opc[c] = true;
    }
    return this.processo(() => this.rodarTexto(no.conteudo, fds), { nome: p, args: a, opc, fds });
  }
  processo(f, { nome: n = this.nome0, args = [], opc = {}, fds, env = {}, script = n } = {}) {
    const s = { script: this.script, nome0: this.nome0, semE: this.semE, linha: this.linha, locais: this.locais, fds: this.fds };
    if (fds) this.fds = fds;
    return this.subshell(() => {
      this.vars = { ...this.ambiente(), ...env, '?': '0' }; for (const k of Object.keys(env)) this.exportadas.add(k);
      this.funcoes = {}; this.opc = { ...opc }; this.args = args; this.script = script; this.nome0 = n; this.semE = 0; this.locais = null;
      let c;
      try { c = f(); } catch (e) { if (e instanceof Saida) c = e.codigo; else throw e; } finally {
        const arm = this.armadilha; this.armadilha = null;
        if (arm) try { this.opc.e = false; this.rodarTexto(arm, this.fds); } catch (e) { if (!(e instanceof Saida)) throw e; }
        Object.assign(this, s);
      }
      return c;
    });
  }
  // lê e executa um texto, um comando completo por vez
  rodarTexto(texto, fds) {
    const l = new Leitor(texto);
    let c = 0;
    for (;;) {
      let arv;
      try { arv = l.linhaCompleta(); } catch (e) {
        if (!(e instanceof ErroSintaxe)) throw e;
        this.linha = Math.min(l.ln, linhasDe(texto).length + 1);
        const alvo = /near unexpected token/.test(e.message);
        if (alvo && l.tok?.op === '\n') this.linha = l.tok.ln;
        this.reclamar(fds, e.message);
        if (alvo && this.script) this.reclamar(fds, `\`${linhasDe(texto)[this.linha - 1] ?? ''}'`);
        return 2;
      }
      if (!arv) return c;
      c = this.exec(arv, fds);
      this.vars['?'] = String(c);
    }
  }
  // para o laboratório: roda e devolve o que saiu
  capturar(texto, { entrada = null, usuario } = {}) {
    const o = new Balde(), e = new Balde(), u = this.usuario, mudo = this.mudo;
    if (usuario) this.usuario = usuario;
    this.mudo = true;
    let codigo;
    try { codigo = this.subshell(() => this.rodarTexto(texto, { 0: entrada == null ? null : new Texto(entrada), 1: o, 2: e })); } catch (x) { if (!(x instanceof Limite || x instanceof Servindo)) throw x; codigo = x instanceof Limite ? 124 : 0; if (x instanceof Limite) e.w('lab: ' + x.message + '\n'); } finally { this.usuario = u; this.mudo = mudo; }
    return { saida: o.t, erro: e.t, codigo };
  }
  telas() { return { 0: null, 1: new Tela(1, this.pedacos), 2: new Tela(2, this.pedacos) }; }
}

// ---------- opções de linha de comando ----------
const citado = (p, vazio) => /^[\w@%+=:,./-]+$/.test(p) || (!p && vazio) ? p : `'${p.replace(/'/g, "'\\''")}'`;
export class SemOpcao extends Error { constructor(op) { super(`option '${op}' is not available in the lab`); } }
// letras: 'lah' são opções simples; 'n:' pede um valor. longas: { 'numeric-sort': 'n' }. Devolve { o: {l: true, n: '5'}, r: [restantes] }
export function opcoes(a, letras, longas = {}, { ate = false, extra = '' } = {}) { // extra: letras com valor que só existem na forma longa (--name)
  const com = new Set(), sem = new Set();
  for (let i = 0; i < letras.length; i++) { if (letras[i + 1] === ':') { com.add(letras[i]); i++; } else sem.add(letras[i]); }
  const so = new Set(extra); for (const l of extra) com.add(l);
  const o = {}, r = [];
  const por = (k, v) => { if (com.has(k)) { o[k] = v; (o['*'] ??= []).push([k, v]); } else o[k] = true; };
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '--') { r.push(...a.slice(i + 1)); break; }
    if (x.startsWith('--')) {
      const [k, ...v] = x.slice(2).split('='), c = longas[k];
      if (!c) throw new SemOpcao(x);
      if (com.has(c)) por(c, v.length ? v.join('=') : a[++i]); else por(c);
    } else if (/^-./.test(x)) {
      for (let k = 1; k < x.length; k++) {
        if (com.has(x[k]) && !so.has(x[k])) { por(x[k], k + 1 < x.length ? x.slice(k + 1) : a[++i]); break; }
        if (!sem.has(x[k])) throw new SemOpcao('-' + x[k]);
        por(x[k]);
      }
    } else { r.push(x); if (ate) { r.push(...a.slice(i + 1)); break; } }
  }
  return { o, r };
}

// ---------- comandos internos do shell ----------
// comandos que existem num Linux de verdade e o laboratório não tem: melhor dizer isso do que "não existe"
export const EXISTEM = new Set('ln md5sum install split join column jq python python3 perl ruby node npm make gcc shuf factor bc yes fold expand unexpand od xxd strings zgrep csplit numfmt pushd popd dirs ulimit hash fc bind coproc disown fg bg jobs complete compgen shopt select rsync scp sftp telnet nc ncat netstat ifconfig ip ping traceroute dig nslookup host tcpdump strace ltrace vmstat iostat sar free lsblk blkid mount umount fdisk mkfs fsck lvs parted screen tmux apt apt-get dpkg snap yum dnf pip pip3 useradd usermod userdel groupadd groupdel passwd visudo setfacl getfacl chattr lsattr update-rc.d at batch anacron timedatectl hostnamectl loginctl resolvectl networkctl ufw iptables nft openssl gpg git-lfs helm k9s podman terraform ansible ansible-playbook aws gcloud az emacs dd sync shutdown reboot poweroff fuser patch zcat bzip2 xz zip unzip less more'.split(' '));
export const INTERNOS = {
  cd(a, io) {
    if (a[0] === '--') a = a.slice(1);
    const x = a[0] === '-' ? this.vars.OLDPWD || '.' : a[0] ?? '~';
    const { abs, no, erro } = this.achar(x === '~' ? this.casa : x);
    if (a.length > 1) { this.reclamar(io.fds, 'cd: too many arguments'); return 1; }
    const e = erro || (no.tipo !== 'd' ? 'Not a directory' : !this.pode(no, 'x') ? 'Permission denied' : null);
    if (e) { this.reclamar(io.fds, this.caixa ? `cd: line 0: can't cd to ${x}: ${e}` : `cd: ${x}: ${e}`); return this.caixa ? 2 : 1; }
    this.vars.OLDPWD = this.cwd; this.cwd = abs; this.vars.PWD = abs;
    if (a[0] === '-') io.sai(abs);
  },
  pwd(a, io) { io.sai(this.cwd); },
  echo(a, io) {
    let n = false, e = false;
    while (/^-[neE]+$/.test(a[0] || '')) { if (a[0].includes('n')) n = true; if (a[0].includes('e')) e = true; a = a.slice(1); }
    const t = a.join(' ');
    io.cru((e ? escapes(t) : t) + (n ? '' : '\n'));
  },
  printf(a, io) {
    let v = null;
    if (a[0] === '-v') { v = a[1]; a = a.slice(2); }
    if (a[0] === '--') a = a.slice(1);
    const [f, ...args] = a;
    if (f == null) { this.reclamar(io.fds, 'printf: usage: printf [-v var] format [arguments]'); return 2; }
    let c = 0;
    const t = formatar(escapes(f), args, m => { this.reclamar(io.fds, 'printf: ' + m); c = 1; }, true);
    if (v) this.gravar(v, t); else io.cru(t);
    return c;
  },
  ':'() {}, true() {}, false() { return 1; },
  test(a) { return this.testar(a) ? 0 : 1; },
  '['(a, io) { if (a[a.length - 1] !== ']') { this.reclamar(io.fds, "[: missing `]'"); return 2; } return this.testar(a.slice(0, -1)) ? 0 : 1; },
  exit(a) { throw new Saida(a[0] != null ? Number(a[0]) & 255 : Number(this.vars['?'] || 0)); },
  return(a) { throw new Retorno(a[0] != null ? Number(a[0]) & 255 : Number(this.vars['?'] || 0)); },
  break(a) { throw new Laco('break', Number(a[0] || 1)); }, continue(a) { throw new Laco('continue', Number(a[0] || 1)); },
  shift(a) { const n = Number(a[0] ?? 1); if (n > this.args.length) return 1; this.args = this.args.slice(n); },
  set(a, io) {
    if (!a.length) { for (const k of Object.keys(this.vars).filter(k => /^[A-Za-z_]/.test(k)).sort()) io.sai(`${k}=${[this.vars[k]].flat().join(' ')}`); return; }
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '--') { this.args = a.slice(i + 1); return; }
      if (!/^[-+]\w+$/.test(x)) { this.args = a.slice(i); return; }
      for (const c of x.slice(1)) {
        const on = x[0] === '-';
        if (c === 'o') { const n = a[++i]; if (!['pipefail', 'errexit', 'nounset', 'xtrace', 'allexport'].includes(n)) throw new SemOpcao(`-o ${n}`); this.opc[{ errexit: 'e', nounset: 'u', xtrace: 'x', allexport: 'a' }[n] || n] = on; } else if ('aeuxf'.includes(c)) this.opc[c] = on; else throw new SemOpcao('-' + c);
      }
    }
  },
  export(a, io) {
    if (!a.length || a[0] === '-p') { for (const [k, v] of Object.entries(this.ambiente()).sort()) io.sai(`declare -x ${k}="${v}"`); return; }
    for (const x of a) { const i = x.indexOf('='), n = i < 0 ? x : x.slice(0, i); if (i >= 0) this.gravar(n, x.slice(i + 1)); this.exportadas.add(n); }
  },
  readonly(a) { this.somenteLeitura ??= new Set(); for (const x of a) { const i = x.indexOf('='); if (i >= 0) this.vars[x.slice(0, i)] = x.slice(i + 1); this.somenteLeitura.add(i < 0 ? x : x.slice(0, i)); } },
  unset(a) { for (const x of a.filter(x => x[0] !== '-')) { delete this.vars[x]; this.exportadas.delete(x); if (a[0] === '-f') delete this.funcoes[x]; } },
  local(a, io) {
    if (!this.locais) { this.reclamar(io.fds, 'local: can only be used in a function'); return 1; }
    for (const x of a.filter(x => x[0] !== '-')) { const i = x.indexOf('='), n = i < 0 ? x : x.slice(0, i); if (!this.locais.has(n)) this.locais.set(n, this.vars[n]); this.vars[n] = i < 0 ? '' : x.slice(i + 1); }
  },
  mapfile(a, io) { // também se chama readarray: cada linha da entrada vira um item da lista
    const { o, r } = opcoes(a, 'td:n:s:'); if (o.d) throw new SemOpcao('-d'); if (!io.fds[0]) io.entrada(); let L = []; for (let x; (x = io.fds[0].linha());) L.push(x.l + (o.t || !x.inteira ? '' : '\n'));
    if (o.s) L = L.slice(Number(o.s)); if (Number(o.n)) L = L.slice(0, Number(o.n)); this.gravar(r[0] || 'MAPFILE', L);
  },
  readarray(a, io) { return INTERNOS.mapfile.call(this, a, io); },
  read(a, io) {
    const { o, r } = opcoes(a, 'rp:a:d:sn:t:');
    if (!io.fds[0]) { io.entrada(); }
    const nomes = r.length ? r : ['REPLY'];
    const x = io.fds[0].linha();
    let l = x ? x.l : '';
    if (!o.r) l = l.replace(/\\(.)/g, '$1');
    const ifs = this.vars.IFS ?? ' \t\n';
    const br = [...ifs].filter(c => /\s/.test(c)).join('').replace(/[\]\\^-]/g, '\\$&');
    if (o.a) { this.vars[o.a] = l.split(new RegExp(`[${ifs}]+`)).filter(Boolean); return x ? 0 : 1; }
    if (br) l = l.replace(new RegExp(`^[${br}]+|[${br}]+$`, 'g'), '');
    nomes.forEach((n, k) => {
      if (k === nomes.length - 1 || !ifs) { this.vars[n] = l; l = ''; return; }
      const sep = new RegExp(`[${br || '\\0'}]*[${ifs.replace(/[\]\\^-]/g, '\\$&')}][${br || '\\0'}]*`), m = sep.exec(l);
      this.vars[n] = m ? l.slice(0, m.index) : l; l = m ? l.slice(m.index + m[0].length) : '';
    });
    return x && x.inteira ? 0 : 1;
  },
  source(a, io) { const { no, erro } = this.achar(a[0] ?? ''); if (erro) { this.reclamar(io.fds, `${a[0]}: ${erro}`); return 1; } return this.rodarTexto(no.conteudo, io.fds); },
  '.'(a, io) { return INTERNOS.source.call(this, a, io); },
  eval(a, io) { return this.rodarTexto(a.join(' '), io.fds); },
  exec(a, io) { if (!a.length) return 0; throw new Saida(this.chamar(a, io.fds)); },
  trap(a) { if (a.length > 1 && /^(EXIT|0)$/.test(a[a.length - 1])) this.armadilha = a[0] === '-' ? null : a[0]; else if (a.length > 1) this.nota(`(the lab only runs trap for EXIT; ${a.slice(1).join(' ')} was ignored)`); },
  wait() {}, umask(a, io) { if (a.length) throw new SemOpcao(a[0]); io.sai('0022'); },
  bash(a, io) {
    const opc = {};
    while (/^-[a-z]+$/.test(a[0] || '')) {
      const l = a[0].slice(1); a = a.slice(1);
      for (const c of l) { if (c === 'c') { const [t, n = this.caixa ? io.cmd : 'bash', ...r] = a; return this.processo(() => this.rodarTexto(t, io.fds), { nome: n, args: r, opc, fds: io.fds, script: n }); } if (c === 'o') { opc[a[0]] = true; a = a.slice(1); } else if ('nexu'.includes(c)) opc[c] = true; else throw new SemOpcao('-' + c); }
    }
    if (!a.length) { const t = io.entrada(); return this.processo(() => this.rodarTexto(t, io.fds), { nome: 'bash', opc, fds: io.fds }); }
    const { no, erro } = this.achar(a[0]);
    if (erro || no.tipo === 'd') return io.erro(`bash: ${a[0]}: ${erro || 'Is a directory'}`, erro ? 127 : 126);
    if (opc.n) { // só confere a sintaxe
      const l = new Leitor(no.conteudo);
      try { while (l.linhaCompleta()); return 0; } catch (e) { if (!(e instanceof ErroSintaxe)) throw e; const ln = l.tok?.op === '\n' ? l.tok.ln : Math.min(l.ln, linhasDe(no.conteudo).length + 1); io.erro(`${a[0]}: line ${ln}: ${e.message}`); if (/near unexpected/.test(e.message)) io.erro(`${a[0]}: line ${ln}: \`${linhasDe(no.conteudo)[ln - 1] ?? ''}'`); return 2; }
    }
    return this.rodarArquivo(a[0], a.slice(1), io.fds, false, opc);
  },
  sh(a, io) { return INTERNOS.bash.call(this, a, io); },
  command(a, io) { if (a[0] === '-v') { const n = a[1]; if (this.funcoes[n] || INTERNOS[n]) { io.sai(n); return 0; } const p = this.noPath(n); if (p) { io.sai(p); return 0; } if (this.comandos[n]) { io.sai('/usr/bin/' + n); return 0; } return 1; } return this.chamar(a, io.fds); },
  type(a, io) { for (const n of a) { const p = this.noPath(n); if (this.funcoes[n]) io.sai(`${n} is a function`); else if (INTERNOS[n] && n !== 'bash' && n !== 'sh') io.sai(`${n} is a shell builtin`); else if (p || this.comandos[n]) io.sai(`${n} is ${p || '/usr/bin/' + n}`); else { this.reclamar(io.fds, `type: ${n}: not found`); return 1; } } },
  history(a, io) { this.historico.forEach((h, i) => io.sai(`${String(i + 1).padStart(5)}  ${h}`)); },
};

// printf (do shell e do awk): %s %d %i %f %x %c %b %q? e %%, com largura, precisão e sinal
export function formatar(f, args, avisar = () => {}, repetir = false) {
  let i = 0, out = '';
  const uma = () => f.replace(/%(?:%|([-+ 0#]*)(\*|\d+)?(?:\.(\d+))?([sdixXofeEgGcbqu]))/g, (m, fl, larg, prec, t) => {
    if (m === '%%') return '%';
    if (larg === '*') larg = args[i++];
    const x = args[i++];
    let s;
    if (t === 's') s = String(x ?? ''); else if (t === 'b') s = escapes(String(x ?? '')); else if (t === 'c') s = String(x ?? '').slice(0, 1);
    else if (t === 'q') s = /^[\w@%+=:,./-]+$/.test(x) ? x : `'${x}'`;
    else {
      let n = x == null || x === '' ? 0 : Number(x);
      if (Number.isNaN(n)) { avisar(`${x}: invalid number`); n = parseFloat(x) || 0; }
      if ('dixXou'.includes(t)) { n = Math.trunc(n); s = t === 'x' ? n.toString(16) : t === 'X' ? n.toString(16).toUpperCase() : t === 'o' ? n.toString(8) : String(n); if (prec) s = s.replace(/\d+/, d => d.padStart(prec, '0')); } else if (t === 'f') s = n.toFixed(prec ?? 6); else if (/e/i.test(t)) { s = n.toExponential(prec ?? 6).replace(/e([-+])(\d)$/, 'e$10$2'); } else s = String(Number(n.toPrecision(prec || 6)));
      if (fl.includes('+') && n >= 0) s = '+' + s; else if (fl.includes(' ') && n >= 0) s = ' ' + s;
      if (fl.includes('0') && !fl.includes('-') && larg) { const neg = /^[-+ ]/.test(s) ? s[0] : ''; return neg + s.slice(neg.length).padStart(larg - neg.length, '0'); }
    }
    if (prec != null && 'sbc'.includes(t)) s = s.slice(0, prec);
    const falta = ' '.repeat(Math.max(0, (larg || 0) - bytes(s))); // o printf conta bytes: "é" vale 2
    return fl.includes('-') ? s + falta : falta + s;
  });
  do { const antes = i; out += uma(); if (i === antes) break; } while (repetir && i < args.length);
  return out;
}
export { ErroExpansao };

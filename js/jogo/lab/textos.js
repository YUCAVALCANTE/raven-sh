// Raven.sh: os comandos que leem e transformam texto (cat, head, tail, wc, grep, sort, uniq, cut, tr, tee, xargs, diff...).
// Comportamento do GNU coreutils e do GNU grep; o que falta responde "not available in the lab" em vez de fingir.
import { classesPosix } from './bash.js';
import { opcoes, SemOpcao, linhasDe, bytes, porByte, Texto, Balde, pai } from './nucleo.js';

// lê um arquivo do jeito que o comando real reclama
export function abrirTexto(sh, cmd, p, io) {
  if (p === '-') return io.entrada();
  if (p === '/dev/null') return '';
  const { no, erro } = sh.achar(p);
  const e = erro || (no.tipo === 'd' ? 'Is a directory' : !sh.pode(no, 'r') ? 'Permission denied' : null);
  if (e) { io.erro(`${cmd}: ${e === 'Is a directory' && (cmd === 'head' || cmd === 'tail') ? `error reading '${p}'` : cmd === 'head' || cmd === 'tail' ? `cannot open '${p}' for reading` : cmd === 'sort' ? (e === 'Is a directory' ? `read failed: ${p}` : `cannot read: ${p}`) : cmd === 'cut' || cmd === 'cat' || cmd === 'wc' || cmd === 'uniq' ? p : p}: ${e}`); return null; }
  return no.conteudo;
}

// Expressão regular POSIX (básica, ou estendida com ext) traduzida para a do JavaScript.
export function regexPosix(p, { ext = false, i = false, g = false, inteira = false, palavra = false } = {}) {
  let out = '';
  for (let k = 0; k < p.length; k++) {
    const c = p[k], n = p[k + 1];
    if (c === '[') {
      let f = k + 1;
      if (p[f] === '^') f++;
      if (p[f] === ']') f++;
      while (f < p.length && p[f] !== ']') f += p.startsWith('[:', f) && p.indexOf(':]', f) > 0 ? p.indexOf(':]', f) + 2 - f : 1;
      if (f >= p.length) throw new Error(p === '[' ? 'Invalid regular expression' : 'Unmatched [, [^, [:, [., or [=');
      let d = p.slice(k + 1, f), neg = '';
      if (d[0] === '^') { neg = '^'; d = d.slice(1); }
      out += `[${neg}${classesPosix(d.replace(/\\/g, '\\\\').replace(/\](?!$)|^\]/g, '\\]').replace(/\[(?!:)/g, '\\['))}]`;
      k = f;
    } else if (c === '\\') {
      if (n == null) throw new Error('Trailing backslash');
      k++;
      if (!ext && '+?|(){}'.includes(n)) out += n;
      else if (n === '<') out += '\\b(?=\\w)'; else if (n === '>') out += '\\b(?<=\\w)';
      else if (/[1-9wWbBsS.*^$[\]/\\+?|(){}]/.test(n)) out += '\\' + n; else if (n === 'n') out += '\\n'; else if (n === 't') out += '\\t'; else out += n.replace(/[^\w]/, '\\$&');
    } else if (!ext && '+?|(){}'.includes(c)) out += '\\' + c;
    else if (!ext && c === '*' && (!out || /(^|[^\\])[(|^]$/.test(out))) out += '\\*';
    else if (!ext && c === '^' && k > 0 && !/\\[(|]$/.test(p.slice(0, k))) out += '\\^';
    else if (!ext && c === '$' && k < p.length - 1 && !/^\\[)|]/.test(p.slice(k + 1))) out += '\\$';
    else if (ext && c === '{' && !/^\{\d+(,\d*)?\}|^\{,\d+\}/.test(p.slice(k))) out += '\\{';
    else out += c;
  }
  if (palavra) out = `(?<!\\w)(?:${out})(?!\\w)`;
  if (inteira) out = `^(?:${out})$`;
  try { return new RegExp(out, (i ? 'i' : '') + (g ? 'g' : '')); } catch (e) { throw new Error(/parenthes|group/i.test(e.message) ? 'Unmatched ( or \\(' : /repeat/i.test(e.message) ? 'Invalid preceding regular expression' : 'Invalid regular expression'); }
}
const literal = p => p.replace(/[.*[\]^$\\]/g, '\\$&');

function pontas(cmd, a, io, fim) {
  const curto = a.flatMap((x, i) => /^-\d+$/.test(x) && !/^-[nc]$/.test(a[i - 1] || '') ? ['-n', x.slice(1)] : [x]);
  const { o, r } = opcoes(curto, 'n:c:qvfF', { lines: 'n', bytes: 'c', quiet: 'q', follow: 'f' });
  let n = o.n ?? (o.c ?? '10');
  if (!/^[-+]?\d+$/.test(n)) return io.erro(`${cmd}: invalid number of ${o.c ? 'bytes' : 'lines'}: ‘${n}’`);
  if (o.f || o.F) this.nota('(tail -f keeps the terminal busy until Ctrl+C. The lab shows what is there now and stops.)');
  const arqs = r.length ? r : ['-']; let c = 0, primeiro = true;
  for (const f of arqs) {
    const t = abrirTexto(this, cmd, f, io);
    if (t == null) { c = 1; continue; }
    if ((arqs.length > 1 && !o.q) || o.v) { io.cru(`${primeiro ? '' : '\n'}==> ${f === '-' ? 'standard input' : f} <==\n`); }
    primeiro = false;
    if (o.c != null) { const k = Math.abs(Number(n)); io.cru(fim ? (n[0] === '+' ? t.slice(k - 1) : k ? t.slice(-k) : '') : (n[0] === '-' ? t.slice(0, -k || undefined) : t.slice(0, k))); continue; }
    const ls = t.match(/[^\n]*\n|[^\n]+$/g) || [], k = Math.abs(Number(n));
    io.cru((fim ? (n[0] === '+' ? ls.slice(Math.max(0, k - 1)) : k ? ls.slice(-k) : []) : (n[0] === '-' ? ls.slice(0, Math.max(0, ls.length - k)) : ls.slice(0, k))).join(''));
  }
  return c;
}

// listas do cut: 1,3-5,7-
function faixas(txt) {
  const fs = txt.split(',').map(x => { const m = /^(\d*)(-?)(\d*)$/.exec(x); if (!m || (!m[1] && !m[3])) return null; return m[2] ? [Number(m[1] || 1), m[3] ? Number(m[3]) : Infinity] : [Number(m[1]), Number(m[1])]; });
  return fs.some(x => !x || x[0] < 1) ? null : n => fs.some(([a, b]) => n >= a && n <= b);
}

const ESCALA = { K: 1, M: 2, G: 3, T: 4, P: 5 };
const numero = s => { const m = /^\s*(-?\d*\.?\d+|-?\d+)/.exec(s); return m ? Number(m[1]) : 0; };
const humano = s => { const m = /^\s*(-?\d*\.?\d*)([KMGTP]?)/i.exec(s); return [ESCALA[m[2].toUpperCase()] || 0, Number(m[1]) || 0]; };

// Diferença mínima entre duas listas de linhas (algoritmo de Myers, o do diff e do git)
export function diferenca(x, y) {
  const n = x.length, m = y.length;
  let ini = 0; while (ini < n && ini < m && x[ini] === y[ini]) ini++;
  let fx = n, fy = m; while (fx > ini && fy > ini && x[fx - 1] === y[fy - 1]) { fx--; fy--; }
  const a = x.slice(ini, fx), b = y.slice(ini, fy), N = a.length, M = b.length, max = N + M, V = { 1: 0 }, passos = [];
  busca: for (let d = 0; d <= max; d++) {
    passos.push({ ...V });
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && V[k - 1] < V[k + 1]) ? V[k + 1] : V[k - 1] + 1, j = i - k;
      while (i < N && j < M && a[i] === b[j]) { i++; j++; }
      V[k] = i;
      if (i >= N && j >= M) break busca;
    }
  }
  const meio = [];
  let i = N, j = M;
  for (let d = passos.length - 1; d >= 0 && (i > 0 || j > 0); d--) {
    const v = passos[d], k = i - j, pk = k === -d || (k !== d && v[k - 1] < v[k + 1]) ? k + 1 : k - 1, pi = v[pk], pj = pi - pk;
    while (i > pi && j > pj && i > 0 && j > 0) { meio.push([' ', a[i - 1]]); i--; j--; }
    if (d > 0) { if (i === pi) { meio.push(['+', b[j - 1]]); j--; } else { meio.push(['-', a[i - 1]]); i--; } }
  }
  // Como o git: num bloco só de entrada (ou só de saída) que poderia escorregar, fica na posição mais baixa.
  const out = [...x.slice(0, ini).map(l => [' ', l]), ...meio.reverse(), ...x.slice(fx).map(l => [' ', l])];
  for (let p = 0; p < out.length; p++) {
    const s = out[p][0];
    if (s === ' ' || (p > 0 && out[p - 1][0] !== ' ')) continue;
    let f = p; while (f < out.length && out[f][0] === s) f++;
    if (f < out.length && out[f][0] !== ' ') { while (f < out.length && out[f][0] !== ' ') f++; p = f; continue; }
    let q = p;
    while (f < out.length && out[f][0] === ' ' && out[f][1] === out[q][1]) { out[q][0] = ' '; out[f][0] = s; q++; f++; }
    p = f;
  }
  // dentro de cada bloco, o que sai vem antes do que entra
  const arr = [];
  for (let p = 0; p < out.length;) { if (out[p][0] === ' ') { arr.push(out[p++]); continue; } let f = p; while (f < out.length && out[f][0] !== ' ') f++; const b1 = out.slice(p, f); arr.push(...b1.filter(z => z[0] === '-'), ...b1.filter(z => z[0] === '+')); p = f; }
  return arr;
}
// trechos (hunks) no formato unificado, com 3 linhas de contexto. a e b são textos inteiros.
export function unificado(a, b, ctx = 3, comFuncao = false) {
  const A = linhasDe(a), B = linhasDe(b), semA = a !== '' && !a.endsWith('\n'), semB = b !== '' && !b.endsWith('\n');
  const X = A.slice(), Y = B.slice();
  if (semA) X[X.length - 1] += '\0'; if (semB) Y[Y.length - 1] += '\0';
  const d = diferenca(X, Y), out = [];
  const pos = []; let i = 0, j = 0;
  d.forEach(([s]) => { pos.push([i, j]); if (s !== '+') i++; if (s !== '-') j++; });
  let k = 0;
  while (k < d.length) {
    if (d[k][0] === ' ') { k++; continue; }
    const ini = Math.max(0, k - ctx);
    let fim = k, ult = k;
    while (fim < d.length && fim - ult <= 2 * ctx) { if (d[fim][0] !== ' ') ult = fim; fim++; }
    fim = Math.min(d.length, ult + ctx + 1);
    const h = d.slice(ini, fim), na = h.filter(z => z[0] !== '+').length, nb = h.filter(z => z[0] !== '-').length;
    const f = (n0, n) => `${n ? n0 + 1 : n0}${n === 1 ? '' : ',' + n}`;
    let func = '';
    if (comFuncao) for (let q = pos[ini][0] - 1; q >= 0; q--) if (/^[A-Za-z_$]/.test(A[q])) { func = ' ' + A[q].slice(0, 80).trimEnd(); break; }
    out.push({ s: '@', t: `@@ -${f(pos[ini][0], na)} +${f(pos[ini][1], nb)} @@${func}` });
    for (const [s, l] of h) { if (l.endsWith('\0')) out.push({ s, t: s + l.slice(0, -1) }, { s: '\\', t: '\\ No newline at end of file' }); else out.push({ s, t: s + l }); }
    k = fim;
  }
  return out;
}

export const TEXTOS = {
  cat(a, io) {
    const { o, r } = opcoes(a, 'nbA', { number: 'n' });
    let c = 0, n = 0;
    for (const f of r.length ? r : ['-']) {
      const t = abrirTexto(this, 'cat', f, io);
      if (t == null) { c = 1; continue; }
      if (!o.n && !o.b && !o.A) { io.cru(t); continue; }
      for (const l of t.match(/[^\n]*\n|[^\n]+$/g) || []) io.cru((o.n || (o.b && l !== '\n') ? String(++n).padStart(6) + '\t' : '') + (o.A ? l.replace(/\t/g, '^I').replace(/\r/g, '^M').replace(/\n$/, '$\n') : l));
    }
    return c;
  },
  head(a, io) { return pontas.call(this, 'head', a, io, false); },
  tail(a, io) { return pontas.call(this, 'tail', a, io, true); },
  wc(a, io) {
    const { o, r } = opcoes(a, 'lwcm', { lines: 'l', words: 'w', bytes: 'c', chars: 'm' });
    const quais = ['l', 'w', 'm', 'c'].filter(k => o[k]); if (!quais.length) quais.push('l', 'w', 'c');
    const medir = t => ({ l: t.split('\n').length - 1, w: t.split(/\s+/).filter(Boolean).length, m: [...t].length, c: bytes(t) });
    const itens = [], tot = { l: 0, w: 0, m: 0, c: 0 }; let c = 0;
    for (const f of r.length ? r : ['-']) {
      const { no } = f === '-' ? {} : this.achar(f);
      if (no?.tipo === 'd') { io.erro(`wc: ${f}: Is a directory`); itens.push([{ l: 0, w: 0, m: 0, c: 0 }, f]); c = 1; continue; }
      const t = abrirTexto(this, 'wc', f, io);
      if (t == null) { c = 1; continue; }
      const m = medir(t); for (const k in tot) tot[k] += m[k];
      itens.push([m, r.length ? f : '']);
    }
    if (r.length > 1) itens.push([tot, 'total']);
    const larg = quais.length === 1 && r.length <= 1 ? 1 : r.length ? String(Math.max(tot.c, r.reduce((s, f) => s + (this.achar(f).no ? this.tamanho(this.achar(f).no) : 0), 0))).length : 7;
    for (const [m, n] of itens) io.sai(quais.map(k => String(m[k]).padStart(r.some(f => this.achar(f).no?.tipo === 'd') ? 7 : larg)).join(' ') + (n ? ' ' + n : ''));
    return c;
  },
  grep(a, io) {
    const { o, r } = opcoes(a.map(x => x.replace(/^--colou?r(=.*)?$/, '--color')), 'invcEFlLqhHorRwxse:f:A:B:C:m:', { color: 's', count: 'c', 'line-number': 'n', 'ignore-case': 'i', 'invert-match': 'v', recursive: 'r', 'only-matching': 'o', 'files-with-matches': 'l', include: 'I', regexp: 'e', file: 'f', quiet: 'q', word: 'w', 'word-regexp': 'w', 'extended-regexp': 'E', 'fixed-strings': 'F' });
    const pads = (o['*'] || []).filter(x => x[0] === 'e').map(x => x[1]);
    for (const x of (o['*'] || []).filter(x => x[0] === 'f')) { const t = x[1] === '-' ? io.entrada() : abrirTexto(this, 'grep', x[1], io); if (t == null) return 2; pads.push(...t.replace(/\n$/, '').split('\n')); }
    if (!pads.length) { if (!r.length) { io.erro('Usage: grep [OPTION]... PATTERNS [FILE]...'); return io.erro("Try 'grep --help' for more information.", 2); } pads.push(...r.shift().split('\n')); }
    let res;
    try { res = pads.map(p => regexPosix(o.F ? literal(p) : p, { ext: !!o.E, i: !!o.i, g: true, inteira: !!o.x, palavra: !!o.w })); } catch (e) { return io.erro(`grep: ${e.message}`, 2); }
    const rec = o.r || o.R;
    let arqs = r.length ? r : rec ? [''] : ['-'], c = false, erro = false;
    if (rec) arqs = arqs.flatMap(f => { const { abs, no } = this.achar(f || '.'); if (no?.tipo !== 'd') return [f]; return [...this.fs.keys()].filter(p => p.startsWith(abs === '/' ? '/' : abs + '/') && this.fs.get(p).tipo === 'f').sort(porByte).map(p => (f ? f.replace(/\/$/, '') + '/' : '') + p.slice(abs === '/' ? 1 : abs.length + 1)); });
    const rot = (arqs.length > 1 || rec || o.H) && !o.h, antes = Number(o.B ?? o.C ?? 0), depois = Number(o.A ?? o.C ?? 0), max = o.m != null ? Number(o.m) : Infinity;
    for (const f of arqs) {
      const { no } = f === '-' ? {} : this.achar(f);
      if (no?.tipo === 'd') { io.erro(`grep: ${f}: Is a directory`); erro = true; continue; }
      const io2 = o.s ? { ...io, erro() {}, entrada: io.entrada } : io;
      const t = f === '-' ? io.entrada() : abrirTexto(this, 'grep', f, io2);
      if (t == null) { erro = true; continue; }
      const nomeF = f === '-' ? '(standard input)' : f, ls = linhasDe(t);
      const casa = l => res.some(re => { re.lastIndex = 0; return re.test(l); }) !== !!o.v;
      const idx = []; for (let i = 0; i < ls.length && idx.length < max; i++) if (casa(ls[i])) idx.push(i);
      if (idx.length) c = true;
      if (o.q) { if (c) return 0; continue; }
      if (o.l || o.L) { if (!!idx.length === !!o.l) io.sai(nomeF); continue; }
      if (o.c) { io.sai((rot ? nomeF + ':' : '') + idx.length); continue; }
      const pre = (i, s) => (rot ? nomeF + s : '') + (o.n ? `${i + 1}${s}` : '');
      if (o.o) { for (const re of res) re.lastIndex = 0; if (!o.v) for (const i of idx) for (const m of ls[i].matchAll(res.length === 1 ? res[0] : new RegExp(res.map(x => x.source).join('|'), res[0].flags))) if (m[0]) io.sai(pre(i, ':') + m[0]); continue; }
      let ult = -1; const marcados = new Set(idx);
      for (const i of idx) for (let k = Math.max(ult + 1, i - antes); k <= Math.min(ls.length - 1, i + depois); k++) {
        if ((antes || depois) && ult >= 0 && k > ult + 1) io.sai('--');
        if (k > ult) { io.sai(pre(k, marcados.has(k) ? ':' : '-') + ls[k]); ult = k; }
      }
    }
    return erro ? 2 : c ? 0 : 1;
  },
  egrep(a, io) { return TEXTOS.grep.call(this, ['-E', ...a], io); }, fgrep(a, io) { return TEXTOS.grep.call(this, ['-F', ...a], io); },
  sort(a, io) {
    const { o, r } = opcoes(a, 'nruhfbVcsk:t:o:', { 'numeric-sort': 'n', reverse: 'r', unique: 'u', key: 'k', 'field-separator': 't', output: 'o', 'human-numeric-sort': 'h' });
    if (o.t && [...o.t].length !== 1) return io.erro(`sort: multi-character tab ‘${o.t}’`, 2);
    const ls = [];
    for (const f of r.length ? r : ['-']) { const t = abrirTexto(this, 'sort', f, io); if (t == null) return 2; ls.push(...linhasDe(t)); }
    const chaves = (o['*'] || []).filter(x => x[0] === 'k').map(([, k]) => { const m = /^(\d+)(?:\.(\d+))?([a-zA-Z]*)(?:,(\d+)(?:\.(\d+))?([a-zA-Z]*))?$/.exec(k); if (!m) throw new SemOpcao('-k ' + k); return { de: +m[1], cde: +(m[2] || 1), ate: m[4] ? +m[4] : null, cate: +(m[5] || 0), op: (m[3] + (m[6] || '')) }; });
    const pega = (l, k) => {
      const cs = []; // onde começa cada campo
      if (o.t) { let p = 0; for (const x of l.split(o.t)) { cs.push([p, p + x.length]); p += x.length + 1; } } else { let p = 0; for (const m of l.matchAll(/\s*\S+/g)) { cs.push([p, m.index + m[0].length]); p = m.index + m[0].length; } }
      if (k.de > cs.length) return '';
      let i = cs[k.de - 1][0]; const fimC = k.ate == null ? l.length : cs[Math.min(k.ate, cs.length) - 1][1];
      if (k.op.includes('b') || o.b || k.op.includes('n')) while (/\s/.test(l[i] || '')) i++;
      return l.slice(i + k.cde - 1, k.ate != null && k.cate && k.ate <= cs.length ? cs[k.ate - 1][0] + k.cate : fimC);
    };
    const cmp = (x, y, op) => {
      if (op.includes('n')) return numero(x) - numero(y);
      if (op.includes('h')) { const [a1, b1] = humano(x), [a2, b2] = humano(y); return a1 - a2 || b1 - b2; }
      if (op.includes('V')) return x.localeCompare(y, 'en', { numeric: true });
      if (op.includes('f')) return porByte(x.toUpperCase(), y.toUpperCase());
      return porByte(x, y);
    };
    const glob = ['n', 'h', 'V', 'f'].filter(k => o[k]).join('');
    const porChave = (x, y) => {
      for (const k of chaves.length ? chaves : [null]) { const op = k?.op.replace(/b/g, '') || ''; const d = cmp(k ? pega(x, k) : x, k ? pega(y, k) : y, op.replace('r', '') || (op === 'r' ? '' : glob)); if (d) return (k && op ? op.includes('r') : o.r) ? -d : d; }
      return 0;
    };
    const cmpT = (x, y) => porChave(x, y) || (o.u || o.s ? 0 : o.r ? -porByte(x, y) : porByte(x, y));
    if (o.c) { for (let i = 1; i < ls.length; i++) if (cmpT(ls[i - 1], ls[i]) > 0) return io.erro(`sort: ${r[0] || '-'}:${i + 1}: disorder: ${ls[i]}`); return 0; }
    let s = ls.map((l, i) => [l, i]).sort((x, y) => cmpT(x[0], y[0]) || x[1] - y[1]).map(x => x[0]);
    if (o.u) s = s.filter((l, i) => !i || porChave(s[i - 1], l) !== 0);
    const t = s.map(l => l + '\n').join('');
    if (o.o) { const w = this.abrir(o.o, false); if (w.erro) return io.erro(`sort: open failed: ${o.o}: ${w.erro}`, 2); w.w.w(t); } else io.cru(t);
  },
  uniq(a, io) {
    const { o, r } = opcoes(a, 'cdui', { count: 'c', repeated: 'd', unique: 'u' });
    const t = abrirTexto(this, 'uniq', r[0] ?? '-', io); if (t == null) return 1;
    const g = [];
    for (const l of linhasDe(t)) { const u = g[g.length - 1]; if (u && (o.i ? u[0].toLowerCase() === l.toLowerCase() : u[0] === l)) u[1]++; else g.push([l, 1]); }
    for (const [l, n] of g) if ((!o.d || n > 1) && (!o.u || n === 1)) io.sai((o.c ? String(n).padStart(7) + ' ' : '') + l);
  },
  cut(a, io) {
    const { o, r } = opcoes(a, 'd:f:c:b:s', { delimiter: 'd', fields: 'f', characters: 'c', complement: 'X' });
    const lista = o.f ?? o.c ?? o.b;
    if (lista == null) { io.erro('cut: you must specify a list of bytes, characters, or fields'); return io.erro("Try 'cut --help' for more information."); }
    if (o.d != null && [...o.d].length !== 1) { io.erro('cut: the delimiter must be a single character'); return io.erro("Try 'cut --help' for more information."); }
    const quer = faixas(lista), d = o.d ?? '\t'; let c = 0;
    if (!quer) { io.erro(`cut: invalid ${o.f ? 'field' : 'byte/character'} ${/^0|,0/.test(lista) ? 'number 0' : `value ‘${lista}’`}`); return 1; }
    for (const f of r.length ? r : ['-']) {
      const t = abrirTexto(this, 'cut', f, io); if (t == null) { c = 1; continue; }
      for (const l of linhasDe(t)) {
        if (o.f == null) { io.sai([...l].filter((_, i) => quer(i + 1)).join('')); continue; }
        if (!l.includes(d)) { if (!o.s) io.sai(l); continue; }
        io.sai(l.split(d).filter((_, i) => quer(i + 1)).join(d));
      }
    }
    return c;
  },
  tr(a, io) {
    const { o, r } = opcoes(a, 'dscC', { delete: 'd', 'squeeze-repeats': 's', complement: 'c' }, { ate: false });
    const abre = s => { let t = s.replace(/\\([ntr0\\])/g, (_, c) => ({ n: '\n', t: '\t', r: '\r', 0: '\0', '\\': '\\' })[c]).replace(/\[:(\w+):\]/g, (_, k) => { const re = new RegExp('[' + classesPosix(`[:${k}:]`) + ']'); let x = ''; for (let i = 1; i < 127; i++) if (re.test(String.fromCharCode(i))) x += String.fromCharCode(i); return x; }); return [...t.replace(/([\s\S])-([\s\S])/g, (m, p, q) => { let x = ''; for (let i = p.charCodeAt(0); i <= q.charCodeAt(0); i++) x += String.fromCharCode(i); return x || m; })]; };
    if (!r.length) { io.erro('tr: missing operand'); return io.erro("Try 'tr --help' for more information."); }
    if (r.length === 1 && !o.d && !o.s) { io.erro(`tr: missing operand after ‘${r[0]}’`); io.erro('Two strings must be given when translating.'); return io.erro("Try 'tr --help' for more information."); }
    const c = o.c || o.C, A = abre(r[0]), B = r[1] != null ? abre(r[1]) : [], sA = new Set(A), em = x => sA.has(x) !== !!c;
    let t = [...io.entrada()];
    if (o.d) t = t.filter(x => !em(x)); else if (r[1] != null) t = t.map(x => !em(x) ? x : c ? B[B.length - 1] : B[Math.min(A.lastIndexOf(x), B.length - 1)]);
    if (o.s) { const sq = r[1] != null ? new Set(B) : null; t = t.filter((x, i) => !(i && x === t[i - 1] && (sq ? sq.has(x) : em(x)))); }
    io.cru(t.join(''));
  },
  tee(a, io) {
    const { o, r } = opcoes(a, 'a', { append: 'a' });
    const t = io.entrada(); let c = 0;
    io.cru(t);
    for (const f of r) { const w = this.abrir(f, !!o.a); if (w.erro) { c = io.erro(`tee: ${f}: ${w.erro}`); continue; } w.w?.w(t); }
    return c;
  },
  xargs(a, io) {
    const { o, r } = opcoes(a, '0rn:I:L:tP:d:', { 'no-run-if-empty': 'r', null: '0' }, { ate: true });
    const t = io.entrada();
    const itens = o[0] ? t.split('\0').filter(Boolean) : o.d ? t.replace(/\n$/, '').split(o.d) : o.I ? linhasDe(t).map(x => x.trim()).filter(Boolean) : (t.match(/(?:"[^"\n]*"|'[^'\n]*'|\\.|[^\s"'\\])+/g) || []).map(x => x.replace(/"([^"]*)"|'([^']*)'|\\(.)/g, (_, p, q, s) => p ?? q ?? s));
    const cmd = r.length ? r : ['echo'];
    if (!itens.length && (o.r || o.I)) return 0;
    const lotes = o.I ? itens.map(x => cmd.map(c => c.split(o.I).join(x))) : o.n || o.L ? Array.from({ length: Math.ceil(itens.length / Number(o.n || o.L)) || 1 }, (_, i) => [...cmd, ...itens.slice(i * Number(o.n || o.L), (i + 1) * Number(o.n || o.L))]) : [[...cmd, ...itens]];
    let c = 0;
    for (const l of lotes) { this.passo(); if (o.t) io.erro(l.join(' ')); const x = this.semErrexit(() => this.chamar(l, { ...io.fds, 0: new Texto('') })); if (x === 127) return 127; if (x) c = 123; }
    return c;
  },
  nl(a, io) { const { r } = opcoes(a, 'b:'); const t = abrirTexto(this, 'nl', r[0] ?? '-', io); if (t == null) return 1; let n = 0; for (const l of linhasDe(t)) io.sai(l ? `${String(++n).padStart(6)}\t${l}` : '       '); },
  rev(a, io) { const t = abrirTexto(this, 'rev', a[0] ?? '-', io); if (t == null) return 1; for (const l of linhasDe(t)) io.sai([...l].reverse().join('')); },
  tac(a, io) { const t = abrirTexto(this, 'tac', a[0] ?? '-', io); if (t == null) return 1; for (const l of linhasDe(t).reverse()) io.sai(l); },
  paste(a, io) { const { o, r } = opcoes(a, 'd:s'); const cs = (r.length ? r : ['-']).map(f => linhasDe(abrirTexto(this, 'paste', f, io) ?? '')), d = o.d ?? '\t'; if (o.s) for (const c of cs) io.sai(c.join(d)); else for (let i = 0; i < Math.max(...cs.map(c => c.length)); i++) io.sai(cs.map(c => c[i] ?? '').join(d)); },
  comm(a, io) {
    const { o, r } = opcoes(a, '123'); const A = linhasDe(abrirTexto(this, 'comm', r[0], io) ?? ''), B = linhasDe(abrirTexto(this, 'comm', r[1], io) ?? '');
    let i = 0, j = 0; const p = (n, l) => { if (!o[n]) io.sai('\t'.repeat([1, 2].filter(k => k < n && !o[k]).length) + l); };
    while (i < A.length || j < B.length) { if (j >= B.length || (i < A.length && A[i] < B[j])) p(1, A[i++]); else if (i >= A.length || B[j] < A[i]) p(2, B[j++]); else { p(3, A[i++]); j++; } }
  },
  diff(a, io) {
    const { o, r } = opcoes(a, 'uqrNU:', { unified: 'u', brief: 'q', recursive: 'r' });
    if (r.length < 2) return io.erro(`diff: missing operand after '${r[0] ?? 'diff'}'`, 2);
    const vindo = r.includes('-') ? { no: { tipo: 'f', conteudo: io.entrada(), mtime: this.agora, modo: 0o600, dono: this.usuario, grupo: this.usuario } } : null, abre = f => f === '-' && vindo ? vindo.no.conteudo : abrirTexto(this, 'diff', f, io);
    const um = (f, g) => {
      const x = f === '-' && vindo ? vindo : this.achar(f), y = g === '-' && vindo ? vindo : this.achar(g);
      if (!x.no || !y.no) { for (const [q, z] of [[f, x], [g, y]]) if (!z.no) io.erro(`diff: ${q}: ${z.erro}`); return 2; }
      if (x.no.tipo === 'd' && y.no.tipo === 'd') {
        let c = 0;
        for (const n of [...new Set([...this.filhos(x.abs, true), ...this.filhos(y.abs, true)].map(p => p.slice(p.lastIndexOf('/') + 1)))].sort(porByte)) {
          const e = this.fs.has(x.abs + '/' + n), d = this.fs.has(y.abs + '/' + n);
          if (!e || !d) { io.sai(`Only in ${e ? f : g}: ${n}`); c = 1; continue; }
          if (this.fs.get(x.abs + '/' + n).tipo === 'd' && !o.r) { io.sai(`Common subdirectories: ${f}/${n} and ${g}/${n}`); continue; }
          if (this.fs.get(x.abs + '/' + n).tipo !== 'd' && this.fs.get(x.abs + '/' + n).conteudo !== this.fs.get(y.abs + '/' + n).conteudo && !o.q) io.sai(`diff${o.r ? ' -r' : ''}${o.u ? 'u' : ''} ${f}/${n} ${g}/${n}`);
          c = Math.max(c, um(`${f}/${n}`, `${g}/${n}`));
        }
        return c;
      }
      const A = abre(f), B = abre(g);
      if (A == null || B == null) return 2;
      if (A === B) return 0;
      if (o.q) { io.sai(`Files ${f} and ${g} differ`); return 1; }
      if (o.u || o.U) {
        const dt = n => new Date(n.mtime).toISOString().replace('T', ' ').replace('Z', '000000') + ' -0300';
        io.sai(`--- ${f}\t${dt(x.no)}`, 'sai'); io.sai(`+++ ${g}\t${dt(y.no)}`, 'entra');
        for (const l of unificado(A, B, o.U ? Number(o.U) : 3)) io.sai(l.t, { '-': 'sai', '+': 'entra', '@': 'git' }[l.s]);
        return 1;
      }
      const nA = linhasDe(A).length, nB = linhasDe(B).length, d = diferenca(linhasDe(A), linhasDe(B)); let i = 0, j = 0;
      for (let k = 0; k < d.length;) {
        if (d[k][0] === ' ') { i++; j++; k++; continue; }
        const s = [], e = []; while (k < d.length && d[k][0] !== ' ') { (d[k][0] === '-' ? s : e).push(d[k][1]); k++; }
        const fx = (n, q) => q > 1 ? `${n + 1},${n + q}` : `${n + 1}`;
        io.sai(s.length && e.length ? `${fx(i, s.length)}c${fx(j, e.length)}` : s.length ? `${fx(i, s.length)}d${j}` : `${i}a${fx(j, e.length)}`);
        s.forEach(l => io.sai('< ' + l, 'sai')); i += s.length; if (s.length && i === nA && !A.endsWith('\n')) io.sai('\\ No newline at end of file'); if (s.length && e.length) io.sai('---'); e.forEach(l => io.sai('> ' + l, 'entra'));
        j += e.length; if (e.length && j === nB && !B.endsWith('\n')) io.sai('\\ No newline at end of file');
      }
      return 1;
    };
    return um(r[0], r[1]);
  },
  cmp(a, io) { const { o, r } = opcoes(a, 's'); const A = abrirTexto(this, 'cmp', r[0], io), B = abrirTexto(this, 'cmp', r[1], io); if (A == null || B == null) return 2; if (A === B) return 0; if (!o.s) { let i = 0; while (A[i] === B[i]) i++; io.sai(`${r[0]} ${r[1]} differ: byte ${i + 1}, line ${A.slice(0, i).split('\n').length}`); } return 1; },
  less(a, io) { this.nota('(less opens a page you leave with q. Here the lab prints everything.)'); return TEXTOS.cat.call(this, a, io); },
  more(a, io) { return TEXTOS.less.call(this, a, io); },
  seq(a, io) {
    const { o, r } = opcoes(a.map(x => /^-\d/.test(x) ? '\0' + x : x), 'ws:', { 'equal-width': 'w' }); const v = r.map(x => x.replace('\0', ''));
    for (const x of v) if (!/^-?\d+(\.\d+)?$/.test(x)) return io.erro(`seq: invalid floating point argument: ‘${x}’`);
    const [ini, passo, fim] = v.length === 1 ? ['1', '1', v[0]] : v.length === 2 ? [v[0], '1', v[1]] : v;
    const dec = Math.max(...[ini, passo].map(x => (x.split('.')[1] || '').length)), n = [], P = Number(passo);
    for (let i = 0; P > 0 ? Number(ini) + i * P <= Number(fim) + 1e-9 : P < 0 && Number(ini) + i * P >= Number(fim) - 1e-9; i++) { n.push((Number(ini) + i * P).toFixed(dec)); if (n.length > 20000) return io.erro('lab: sequence too long'); }
    const l = o.w ? Math.max(...n.map(x => x.length)) : 0;
    if (n.length) io.sai(n.map(x => x.padStart(l, '0')).join(o.s ?? '\n'));
  },
  basename(a, io) { const { o, r } = opcoes(a, 'as:', { multiple: 'a', suffix: 's' }); if (!r.length) { io.erro('basename: missing operand'); return io.erro("Try 'basename --help' for more information."); } if (o.a || o.s) { for (const y of r) TEXTOS.basename.call(this, ['--', y, ...(o.s ? [o.s] : [])], io); return 0; } a = r; const x = a[0].replace(/(.)\/+$/, '$1'), b = x.slice(x.lastIndexOf('/') + 1) || '/'; io.sai(a[1] && b !== a[1] && b.endsWith(a[1]) ? b.slice(0, -a[1].length) : b); },
  dirname(a, io) { a = a.filter(x => x !== '--'); for (const x of a) { const y = x.replace(/(.)\/+$/, '$1'); io.sai(y.includes('/') ? pai(y) : '.'); } },
};
export { Balde };

// Raven.sh: awk em miniatura. BEGIN/END, padrões e faixas, campos ($1, $NF), variáveis, listas, if/while/for, printf e
// as funções de texto mais usadas. Sem getline, sem funções próprias e sem escrever em arquivo de dentro do programa.
import { opcoes, linhasDe } from './nucleo.js';
import { formatar } from './nucleo.js';
import { regexPosix, abrirTexto } from './textos.js';
import { escapes } from './bash.js';

const PAL = new Set(['BEGIN', 'END', 'if', 'else', 'while', 'for', 'do', 'in', 'print', 'printf', 'next', 'exit', 'delete', 'break', 'continue', 'getline', 'function']);
const FUN = new Set(['length', 'substr', 'index', 'split', 'sub', 'gsub', 'match', 'toupper', 'tolower', 'sprintf', 'int', 'sqrt']);
function lexico(s) {
  const t = []; let i = 0, ln = 1;
  while (i < s.length) {
    const c = s[i], u = t[t.length - 1];
    if (c === '\n') { t.push({ k: '\n', ln }); ln++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '\\' && s[i + 1] === '\n') { i += 2; continue; }
    if (c === '#') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '"') { let k = i + 1, x = ''; while (k < s.length && s[k] !== '"') { if (s[k] === '\\') x += s[k++]; x += s[k++]; } if (k >= s.length) throw new Error(`line ${ln}: runaway string constant "${x} ...`); t.push({ k: 'str', v: escapes(x), ln }); i = k + 1; continue; }
    if (c === '/' && (!u || !/^(num|str|nome|\)|\]|\$|func)$/.test(u.k))) { let k = i + 1, x = ''; while (k < s.length && s[k] !== '/') { if (s[k] === '\\') { if (s[k + 1] === '/') k++; else x += s[k++]; } x += s[k++]; } t.push({ k: 're', v: regexPosix(x, { ext: true }), ln }); i = k + 1; continue; }
    let m = /^(\d+\.?\d*([eE][-+]?\d+)?|\.\d+)/.exec(s.slice(i, i + 40));
    if (m) { t.push({ k: 'num', v: Number(m[0]), ln }); i += m[0].length; continue; }
    m = /^[A-Za-z_]\w*/.exec(s.slice(i, i + 60));
    if (m) { t.push({ k: PAL.has(m[0]) ? m[0] : FUN.has(m[0]) ? 'func' : 'nome', v: m[0], ln }); i += m[0].length; continue; }
    m = ['&&', '||', '==', '!=', '<=', '>=', '!~', '++', '--', '+=', '-=', '*=', '/=', '%=', '^=', '>>'].find(o => s.startsWith(o, i)) || c;
    t.push({ k: m, ln }); i += m.length;
  }
  t.push({ k: 'fim', ln });
  return t;
}
function analisar(src) {
  const t = lexico(src); let i = 0;
  const v = () => t[i], eh = k => t[i].k === k, come = k => eh(k) ? t[i++] : null;
  const quer = k => come(k) || falha();
  const falha = () => { throw new Error(`line ${v().ln}: syntax error at or near ${v().k === 'fim' ? 'end of file' : v().k === '\n' ? 'end of line' : v().v instanceof RegExp ? '/' : v().v ?? v().k}`); };
  const pula = () => { while (eh('\n') || eh(';')) i++; }, nl = () => { while (eh('\n')) i++; };
  const expr = semIn => atrib(semIn);
  const atrib = si => {
    const a = tern(si);
    const m = /^([-+*/%^]?)=$/.exec(v().k);
    if (m && ['nome', 'campo', 'item'].includes(a.t)) { i++; return { t: '=', a, op: m[1], b: atrib(si) }; }
    return a;
  };
  const tern = si => { const a = ou(si); if (come('?')) { nl(); const s = tern(si); nl(); quer(':'); nl(); return { t: '?', a, s, n: tern(si) }; } return a; };
  const ou = si => { let a = e(si); while (come('||')) { nl(); a = { t: '||', a, b: e(si) }; } return a; };
  const e = si => { let a = em(si); while (come('&&')) { nl(); a = { t: '&&', a, b: em(si) }; } return a; };
  const em = si => { let a = casa(si); while (!si && eh('in')) { i++; a = { t: 'in', a: [a], arr: quer('nome').v }; } return a; };
  const casa = si => { let a = rel(si); while (eh('~') || eh('!~')) { const op = t[i++].k; a = { t: op, a, b: rel(si) }; } return a; };
  const rel = si => { const a = conc(); if (['<', '<=', '==', '!=', '>=', '>'].includes(v().k) && !(si === 'print' && v().k === '>')) { const op = t[i++].k; return { t: 'cmp', op, a, b: conc() }; } return a; };
  const conc = () => { let a = soma(); while (['num', 'str', 'nome', 'func', '$', '!', '(', '-', '+', '++', '--'].includes(v().k) && !((eh('-') || eh('+')) )) a = { t: 'cat', a, b: soma() }; return a; };
  const soma = () => { let a = prod(); while (eh('+') || eh('-')) { const op = t[i++].k; a = { t: 'ar', op, a, b: prod() }; } return a; };
  const prod = () => { let a = un(); while (eh('*') || eh('/') || eh('%')) { const op = t[i++].k; a = { t: 'ar', op, a, b: un() }; } return a; };
  const un = () => { if (come('!')) return { t: '!', a: un() }; if (come('-')) return { t: 'neg', a: un() }; if (come('+')) return un(); return pot(); };
  const pot = () => { const a = pos(); if (come('^')) return { t: 'ar', op: '^', a, b: un() }; return a; };
  const pos = () => { if (eh('++') || eh('--')) { const op = t[i++].k; return { t: 'pre', op, a: prim() }; } const a = prim(); if ((eh('++') || eh('--')) && ['nome', 'campo', 'item'].includes(a.t)) return { t: 'pos', op: t[i++].k, a }; return a; };
  const lista = (fim, si) => { const l = []; nl(); while (!eh(fim)) { l.push(expr(si)); nl(); if (!come(',')) break; nl(); } return l; };
  const prim = () => {
    const x = t[i++];
    if (x.k === 'num' || x.k === 'str') return { t: 'lit', v: x.v };
    if (x.k === 're') return { t: 're', v: x.v };
    if (x.k === '$') { if (eh('++') || eh('--')) return { t: 'campo', a: pos() }; return { t: 'campo', a: prim() }; }
    if (x.k === '(') { const l = lista(')'); quer(')'); if (l.length > 1 && come('in')) return { t: 'in', a: l, arr: quer('nome').v }; if (l.length !== 1) falha(); return { t: 'par', a: l[0] }; }
    if (x.k === 'func') { let args = []; if (come('(')) { args = lista(')'); quer(')'); } else if (x.v !== 'length') falha(); return { t: 'func', n: x.v, args }; }
    if (x.k === 'nome') { if (come('[')) { const l = lista(']'); quer(']'); return { t: 'item', n: x.v, i: l }; } if (eh('(') && t[i - 1].k === 'nome') throw new Error(`line ${x.ln}: function ${x.v} never defined`); return { t: 'nome', n: x.v }; }
    if (x.k === '-') return { t: 'neg', a: prim() };
    i--; return falha();
  };
  const simples = () => {
    if (eh('print') || eh('printf')) {
      const k = t[i++].k; let l = [];
      if (!['\n', ';', '}', 'fim', '>', '|'].includes(v().k)) { const ini = i; if (eh('(')) { i++; l = lista(')'); quer(')'); if (!['\n', ';', '}', 'fim', '>', '|'].includes(v().k)) { i = ini; l = []; } } if (!l.length) for (;;) { l.push(expr('print')); if (!come(',')) break; nl(); } }
      if (eh('>') || eh('>>') || eh('|')) throw new Error('writing to files or commands from inside awk is not available in the lab: use > after the awk command');
      return { t: k, l };
    }
    if (come('delete')) { const n = quer('nome').v; if (come('[')) { const l = lista(']'); quer(']'); return { t: 'delete', n, i: l }; } return { t: 'delete', n }; }
    return { t: 'expr', a: expr() };
  };
  const fimCmd = () => { if (!come(';') && !come('\n') && !eh('}') && !eh('fim')) falha(); nl(); };
  const cmd = () => {
    nl();
    if (eh('{')) return bloco();
    if (come(';')) return { t: 'bloco', l: [] };
    if (come('if')) { quer('('); const c = expr(); quer(')'); const s = cmd(); const p = i; pula(); if (come('else')) return { t: 'if', c, s, n: cmd() }; i = p; return { t: 'if', c, s }; }
    if (come('while')) { quer('('); const c = expr(); quer(')'); return { t: 'while', c, s: cmd() }; }
    if (come('for')) {
      quer('(');
      if (eh('nome') && t[i + 1].k === 'in' && t[i + 3].k === ')') { const n = t[i].v, arr = t[i + 2].v; i += 4; return { t: 'forin', n, arr, s: cmd() }; }
      const a = eh(';') ? null : simples(); quer(';'); const c = eh(';') ? null : expr(); quer(';'); const p = eh(')') ? null : simples(); quer(')'); return { t: 'for', a, c, p, s: cmd() };
    }
    if (eh('next') || eh('exit') || eh('break') || eh('continue')) { const k = t[i++].k; const a = k === 'exit' && !['\n', ';', '}', 'fim'].includes(v().k) ? expr() : null; fimCmd(); return { t: k, a }; }
    const s = simples(); fimCmd(); return s;
  };
  const bloco = () => { quer('{'); const l = []; pula(); while (!eh('}')) { if (eh('fim')) throw new Error(`line ${v().ln}: missing } near end of file`); l.push(cmd()); pula(); } i++; return { t: 'bloco', l }; };
  const regras = [];
  pula();
  while (!eh('fim')) {
    const r = {};
    if (eh('BEGIN') || eh('END')) r.quando = t[i++].k; else if (eh('function')) throw new Error('functions are not available in the lab\'s awk'); else if (!eh('{')) { r.p = expr(); if (come(',')) { nl(); r.p2 = expr(); } }
    if (eh('{')) r.b = bloco(); else if (r.quando) falha();
    regras.push(r); pula();
  }
  return regras;
}

export function awk(a, io) {
  const { o, r } = opcoes(a, 'F:v:f:', { 'field-separator': 'F', assign: 'v' }, { ate: true });
  const src = o.f ? abrirTexto(this, 'awk', o.f, io) : r.shift();
  if (src == null) return io.erro("usage: awk [-F fs][-v var=value][prog | -f progfile][file ...]", 2);
  let regras; try { regras = analisar(src); } catch (e) { return io.erro(`awk: ${e.message}`, 2); }
  const V = { FS: ' ', OFS: ' ', ORS: '\n', NR: 0, NF: 0, FNR: 0, FILENAME: '', SUBSEP: '\x1c', RSTART: 0, RLENGTH: -1 }, L = {}; let F = [''];
  const deVar = s => ({ s: escapes(s), num: ehNum(s) }); // texto vindo de fora: compara como número se parecer um
  const ehNum = s => /^\s*[-+]?(\d+\.?\d*([eE][-+]?\d+)?|\.\d+([eE][-+]?\d+)?)\s*$/.test(s);
  if (o.F != null) V.FS = o.F === 't' ? '\t' : escapes(o.F);
  for (const [k, x] of o['*'] || []) if (k === 'v') { const i = x.indexOf('='); V[x.slice(0, i)] = deVar(x.slice(i + 1)); }
  const N = x => typeof x === 'number' ? x : parseFloat(typeof x === 'object' && x ? x.s : x) || 0;
  const S = x => typeof x === 'number' ? (Number.isInteger(x) ? String(x) : String(Number(x.toPrecision(6)))) : x == null ? '' : typeof x === 'object' ? x.s : x;
  const B = x => typeof x === 'object' && x ? (x.num ? N(x) !== 0 : x.s !== '') : typeof x === 'number' ? x !== 0 : !!x;
  const partir = (s, fs) => { if (fs === ' ') return s.trim() ? s.trim().split(/\s+/) : []; if (s === '') return []; return fs.length === 1 ? s.split(fs) : s.split(regexPosix(fs, { ext: true })); };
  const registro = l => { F = [l, ...partir(l, S(V.FS))]; V.NF = F.length - 1; };
  const juntar = () => { F[0] = F.slice(1).map(x => x ?? '').join(S(V.OFS)); };
  const chave = is => is.map(x => S(ev(x))).join(S(V.SUBSEP));
  const lerC = n => { if (n < 0) throw new Error(`trying to access out of range field ${n}`); return n in F ? { s: F[n], num: ehNum(F[n]) } : ''; };
  const pega = x => x.t === 'nome' ? (x.n in V ? V[x.n] : '') : x.t === 'campo' ? lerC(N(ev(x.a))) : (L[x.n] ??= new Map(), L[x.n].has(chave(x.i)) || L[x.n].set(chave(x.i), ''), L[x.n].get(chave(x.i)));
  const poe = (x, v) => {
    if (x.t === 'nome') { V[x.n] = v; if (x.n === 'NF') { F = F.slice(0, N(v) + 1); while (F.length <= N(v)) F.push(''); juntar(); } } else if (x.t === 'campo') { const n = N(ev(x.a)); if (n === 0) registro(S(v)); else { while (F.length <= n) F.push(''); F[n] = S(v); V.NF = F.length - 1; juntar(); } } else (L[x.n] ??= new Map()).set(chave(x.i), v);
    return v;
  };
  const conta = (op, a, b) => { switch (op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '^': return a ** b; default: if (b === 0) throw new Error(`division by zero${op === '%' ? ' in %' : ''}`); return op === '/' ? a / b : a % b; } };
  const RE = x => x.t === 're' ? x.v : regexPosix(S(ev(x)), { ext: true });
  const ev = x => {
    switch (x.t) {
      case 'lit': return x.v; case 'par': return ev(x.a); case 'nome': case 'campo': case 'item': return pega(x);
      case 're': return +x.v.test(F[0]);
      case '=': { const b = ev(x.b); return poe(x.a, x.op ? conta(x.op, N(pega(x.a)), N(b)) : b); }
      case '?': return B(ev(x.a)) ? ev(x.s) : ev(x.n); case '||': return +(B(ev(x.a)) || B(ev(x.b))); case '&&': return +(B(ev(x.a)) && B(ev(x.b))); case '!': return +!B(ev(x.a));
      case 'neg': return -N(ev(x.a)); case 'ar': return conta(x.op, N(ev(x.a)), N(ev(x.b))); case 'cat': return S(ev(x.a)) + S(ev(x.b));
      case 'in': return +!!L[x.arr]?.has(chave(x.a)); case '~': return +RE(x.b).test(S(ev(x.a))); case '!~': return +!RE(x.b).test(S(ev(x.a)));
      case 'pre': case 'pos': { const v = N(pega(x.a)), n = v + (x.op === '++' ? 1 : -1); poe(x.a, n); return x.t === 'pre' ? n : v; }
      case 'cmp': {
        const a1 = ev(x.a), b1 = ev(x.b), nu = z => typeof z === 'number' || (typeof z === 'object' && z.num) || z === '' && false;
        const semValor = z => z === '';
        const [p, q] = (nu(a1) || semValor(a1)) && (nu(b1) || semValor(b1)) && !(semValor(a1) && semValor(b1)) && !(x.a.t === 'lit' && semValor(a1)) && !(x.b.t === 'lit' && semValor(b1)) ? [N(a1), N(b1)] : [S(a1), S(b1)];
        return +({ '<': p < q, '<=': p <= q, '==': p === q, '!=': p !== q, '>=': p >= q, '>': p > q })[x.op];
      }
      case 'func': {
        const g = x.args, s = k => S(ev(g[k]));
        switch (x.n) {
          case 'length': if (g[0]?.t === 'nome' && L[g[0].n]) return L[g[0].n].size; return [...(g.length ? s(0) : F[0])].length;
          case 'substr': { const cs = [...s(0)], i = Math.round(N(ev(g[1]))), n = g[2] ? Math.round(N(ev(g[2]))) : Infinity; return cs.slice(Math.max(0, i - 1), Math.max(0, i - 1 + n)).join(''); }
          case 'index': return s(0).indexOf(s(1)) + 1; case 'toupper': return s(0).toUpperCase(); case 'tolower': return s(0).toLowerCase(); case 'int': return Math.trunc(N(ev(g[0]))); case 'sqrt': return Math.sqrt(N(ev(g[0])));
          case 'sprintf': return formatar(s(0), g.slice(1).map(z => S(ev(z))));
          case 'split': { const p = partir(s(0), g[2] ? (g[2].t === 're' ? g[2].v.source : s(2)) : S(V.FS)); L[g[1].n] = new Map(p.map((z, k) => [String(k + 1), { s: z, num: ehNum(z) }])); return p.length; }
          case 'match': { const m = RE(g[1]).exec(s(0)); V.RSTART = m ? m.index + 1 : 0; V.RLENGTH = m ? m[0].length : -1; return V.RSTART; }
          default: { const alvo = g[2] || { t: 'campo', a: { t: 'lit', v: 0 } }, re = new RegExp(RE(g[0]).source, x.n === 'gsub' ? 'g' : ''), por = s(1); let n = 0; const v = S(pega(alvo)).replace(re, m => { n++; return por.replace(/\\\\&|\\&|&/g, z => z === '&' ? m : '&'); }); if (n) poe(alvo, v); return n; }
        }
      }
    }
  };
  let saida = 0; const NEXT = {}, FIM = {}, BRK = {}, CONT = {};
  const ex = c => {
    this.passo();
    switch (c.t) {
      case 'bloco': c.l.forEach(ex); break; case 'expr': ev(c.a); break;
      case 'print': io.cru((c.l.length ? c.l.map(z => S(ev(z))).join(S(V.OFS)) : F[0]) + S(V.ORS)); break;
      case 'printf': io.cru(formatar(S(ev(c.l[0])), c.l.slice(1).map(z => S(ev(z))))); break;
      case 'if': if (B(ev(c.c))) ex(c.s); else if (c.n) ex(c.n); break;
      case 'delete': if (c.i) L[c.n]?.delete(chave(c.i)); else L[c.n] = new Map(); break;
      case 'next': throw NEXT; case 'exit': if (c.a) saida = N(ev(c.a)); throw FIM; case 'break': throw BRK; case 'continue': throw CONT;
      default: {
        const corpo = () => { try { ex(c.s); } catch (e) { if (e === BRK) return true; if (e !== CONT) throw e; } };
        if (c.t === 'forin') { for (const k of [...(L[c.arr]?.keys() || [])]) { V[c.n] = { s: k, num: ehNum(k) }; if (corpo()) break; } } else { if (c.a) ex(c.a); while (!c.c || B(ev(c.c))) { this.passo(); if (corpo()) break; if (c.p) ex(c.p); } }
      }
    }
  };
  const roda = q => { for (const g of regras.filter(z => z.quando === q)) ex(g.b); };
  let c = 0;
  try {
    try {
      roda('BEGIN');
      if (regras.some(z => z.quando !== 'BEGIN')) for (const f of r.length ? r : ['-']) {
        if (/^[A-Za-z_]\w*=/.test(f)) { V[f.split('=')[0]] = deVar(f.slice(f.indexOf('=') + 1)); continue; }
        if (f !== '-') { const { no, erro } = this.achar(f); if (erro || !this.pode(no, 'r')) { c = io.erro(`awk: cannot open "${f}" (${erro || 'Permission denied'})`, 2); continue; } }
        V.FILENAME = f; V.FNR = 0;
        for (const l of linhasDe(f === '-' ? io.entrada() : this.achar(f).no.conteudo)) {
          V.NR = N(V.NR) + 1; V.FNR++; registro(l);
          try {
            for (const g of regras) {
              if (g.quando) continue;
              let vale = true;
              if (g.p2) { if (!g.dentro) vale = g.dentro = B(ev(g.p)); if (vale && B(ev(g.p2))) g.dentro = false; } else if (g.p) vale = B(ev(g.p));
              if (vale) { if (g.b) ex(g.b); else io.cru(F[0] + S(V.ORS)); }
            }
          } catch (e) { if (e !== NEXT) throw e; }
        }
      }
    } catch (e) { if (e !== FIM) throw e; }
    try { roda('END'); } catch (e) { if (e !== FIM) throw e; }
  } catch (e) { if (e instanceof Error && !e.info && e.constructor === Error) return io.erro(`awk: ${e.message}`, 2); throw e; }
  return saida || c;
}

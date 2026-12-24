// Raven.sh: comandos menores que quem já trabalha com terminal usa sem pensar: conferir uma cópia com sha256sum, alias,
// watch, expr, let, declare e getopts. Conferidos lado a lado com os de verdade em testes/lab_real.test.mjs.
import { registrar, Lab } from './lab.js';
import { opcoes, SemOpcao, Texto, linhasDe } from './nucleo.js';
import { regexPosix } from './textos.js';

class ErroExpr extends Error {}

// ---------- SHA-256 ----------
const PRIMOS = (() => { const p = []; for (let n = 2; p.length < 64; n++) if (p.every(x => n % x)) p.push(n); return p; })();
const fracao = x => Math.floor((x - Math.floor(x)) * 2 ** 32) | 0, K = PRIMOS.map(p => fracao(Math.cbrt(p))), H0 = PRIMOS.slice(0, 8).map(p => fracao(Math.sqrt(p)));
export function sha256(t) {
  const b = new TextEncoder().encode(t), n = b.length, tam = ((n + 8 >> 6) + 1) << 6, m = new Uint8Array(tam), W = new Int32Array(64), dv = new DataView(m.buffer), r = (x, k) => x >>> k | x << 32 - k; m.set(b); m[n] = 0x80; dv.setUint32(tam - 8, Math.floor(n / 2 ** 29)); dv.setUint32(tam - 4, n << 3 >>> 0);
  let h = H0.slice();
  for (let p = 0; p < tam; p += 64) {
    for (let i = 0; i < 64; i++) W[i] = i < 16 ? dv.getInt32(p + i * 4) : W[i - 16] + (r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ W[i - 15] >>> 3) + W[i - 7] + (r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ W[i - 2] >>> 10) | 0;
    let [a, c, d, e, f, g, x, y] = h;
    for (let i = 0; i < 64; i++) { const t1 = y + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + (f & g ^ ~f & x) + K[i] + W[i] | 0, t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & c ^ a & d ^ c & d) | 0; y = x; x = g; g = f; f = e + t1 | 0; e = d; d = c; c = a; a = t1 + t2 | 0; }
    h = [a, c, d, e, f, g, x, y].map((v, i) => v + h[i] | 0);
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

const comandos = {
  sha256sum(a, io) {
    const { o, r } = opcoes(a, 'cbt', { check: 'c', quiet: 'q', status: 's' }); let c = 0, ruins = 0, faltam = 0;
    const abre = f => { if (f === '-') return io.entrada(); const { no, erro } = this.achar(f); if (erro || no.tipo === 'd' || !this.pode(no, 'r')) { io.erro(`sha256sum: ${f}: ${erro || (no.tipo === 'd' ? 'Is a directory' : 'Permission denied')}`); return null; } return no.conteudo; };
    if (!o.c) { for (const f of r.length ? r : ['-']) { const t = abre(f); if (t == null) c = 1; else io.sai(`${sha256(t)}  ${f}`); } return c; }
    for (const f of r.length ? r : ['-']) { const t = abre(f); if (t == null) { c = 1; continue; } let boas = 0; for (const l of linhasDe(t)) { const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(l); if (!m) continue; boas++; const x = abre(m[2]); if (x == null) { faltam++; if (!o.s) io.sai(`${m[2]}: FAILED open or read`); continue; } const ok = sha256(x) === m[1]; if (!ok) ruins++; if (!o.s && !(ok && o.q)) io.sai(`${m[2]}: ${ok ? 'OK' : 'FAILED'}`); } if (!boas) { c = 1; io.erro(`sha256sum: ${f}: no properly formatted checksum lines found`); } }
    if (!o.s && faltam) io.erro(`sha256sum: WARNING: ${faltam} listed file${faltam > 1 ? 's' : ''} could not be read`); if (!o.s && ruins) io.erro(`sha256sum: WARNING: ${ruins} computed checksum${ruins > 1 ? 's' : ''} did NOT match`); return ruins || faltam || c ? 1 : 0;
  },
  declare(a, io) { // dentro de função vale como local; sem -A (lista por nome), que o laboratório não guarda
    const op = a.filter(x => /^-\w+$/.test(x)).join('').replace(/-/g, ''), nomes = a.filter(x => !/^-\w+$/.test(x)); for (const c of op) if (!'airx'.includes(c)) throw new SemOpcao('-' + c); if (!nomes.length) throw new SemOpcao('declare');
    for (const x of nomes) { const i = x.indexOf('='), n = i < 0 ? x : x.slice(0, i), v = i < 0 ? undefined : op.includes('i') ? String(this.conta(x.slice(i + 1))) : x.slice(i + 1); if (this.locais) { if (!this.locais.has(n)) this.locais.set(n, this.vars[n]); } if (op.includes('i')) (this.inteiras ??= new Set()).add(n); if (v !== undefined) this.gravar(n, v); if (op.includes('x')) this.exportadas.add(n); if (op.includes('r')) (this.somenteLeitura ??= new Set()).add(n); } void io;
  },
  typeset(a, io) { return comandos.declare.call(this, a, io); },
  let(a) { let v = 0; for (const x of a) v = this.conta(x); return Number(v) ? 0 : 1; },
  expr(a, io) {
    if (!a.length) { io.erro('expr: missing operand'); return io.erro("Try 'expr --help' for more information.", 2); }
    const n = x => /^-?\d+$/.test(x), mal = m => { throw new ErroExpr(m); }, T = a.slice(), num = x => n(x) ? Number(x) : mal('non-integer argument'), casaRe = (x, re) => { const m = regexPosix('^' + re).exec(x); return m ? m.length > 1 ? m[1] ?? '' : String([...m[0]].length) : /\\\(/.test(re) ? '' : '0'; };
    const atomo = () => { if (!T.length) mal(`syntax error: missing argument after ‘${ult}’`); const t = ult = T.shift(); if (t === '(') { const v = nivel(0); if (T.shift() !== ')') mal('syntax error: expecting \')\' after ‘' + ult + '’'); return v; } if (t === 'length' && T.length) return String([...atomo()].length); if (t === 'match' && T.length > 1) return casaRe(atomo(), atomo()); if (t === 'substr' && T.length > 2) { const s = atomo(), k = num(atomo()), c = num(atomo()); return k < 1 || c < 1 ? '' : [...s].slice(k - 1, k - 1 + c).join(''); } if (t === 'index' && T.length > 1) { const s = atomo(), q = atomo(); return String([...s].findIndex(c => q.includes(c)) + 1); } return t; };
    const cmp = (x, op, y) => { const d = n(x) && n(y) ? Number(x) - Number(y) : x < y ? -1 : x > y ? 1 : 0; return { '=': !d, '==': !d, '!=': !!d, '<': d < 0, '<=': d <= 0, '>': d > 0, '>=': d >= 0 }[op] ? '1' : '0'; }, vazio = v => v === '' || /^-?0+$/.test(v), OPS = [['|'], ['&'], ['=', '==', '!=', '<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%'], [':']]; let ult = '';
    const nivel = k => { if (k === OPS.length) return atomo(); let x = nivel(k + 1); while (OPS[k].includes(T[0])) { const op = ult = T.shift(), y = nivel(k + 1); x = k === 0 ? vazio(x) ? vazio(y) ? '0' : y : x : k === 1 ? vazio(x) || vazio(y) ? '0' : x : k === 2 ? cmp(x, op, y) : k === 5 ? casaRe(x, y) : (() => { const p = num(x), q = num(y); if ('/%'.includes(op) && !q) mal('division by zero'); return String({ '+': p + q, '-': p - q, '*': p * q, '/': Math.trunc(p / q), '%': p % q }[op] + 0); })(); } return x; };
    try { const v = nivel(0); if (T.length) mal(`syntax error: unexpected argument ‘${T[0]}’`); io.sai(v); return vazio(v) ? 1 : 0; } catch (e) { if (e instanceof ErroExpr) return io.erro(`expr: ${e.message}`, 2); throw e; }
  },
  getopts(a, io) { // getopts "ab:" letra: uma opção por vez, com OPTIND e OPTARG
    if (a.length < 2) { this.reclamar(io.fds, 'getopts: usage: getopts optstring name [arg ...]'); return 2; } const [spec0, nome] = a, args = a.length > 2 ? a.slice(2) : this.args, mudo = spec0[0] === ':', spec = mudo ? spec0.slice(1) : spec0; let i = Number(this.vars.OPTIND || 1), p = i === this.optVez?.i ? this.optVez.p : 1; const fim = () => { this.vars[nome] = '?'; this.vars.OPTIND = String(i); this.optVez = null; return 1; };
    const x = args[i - 1]; if (x === undefined || x[0] !== '-' || x === '-') return fim(); if (x === '--') { i++; return fim(); } const c = x[p], k = spec.indexOf(c); delete this.vars.OPTARG; const anda = () => { if (++p >= x.length) { i++; p = 1; } };
    if (c === ':' || k < 0) { anda(); this.vars[nome] = '?'; if (mudo) this.vars.OPTARG = c; else io.erro(`${this.nome0}: illegal option -- ${c}`); } else if (spec[k + 1] === ':') { let v = x.slice(p + 1); i++; p = 1; if (!v) v = args[i++ - 1]; if (v === undefined) { i--; this.vars[nome] = mudo ? ':' : '?'; if (mudo) this.vars.OPTARG = c; else io.erro(`${this.nome0}: option requires an argument -- ${c}`); } else { this.vars[nome] = c; this.vars.OPTARG = v; } } else { anda(); this.vars[nome] = c; }
    this.vars.OPTIND = String(i); this.optVez = { i, p }; return 0;
  },
  alias(a, io) {
    const T = this.apelidos ??= {}; if (!a.length) { Object.entries(T).sort().forEach(([k, v]) => io.sai(`alias ${k}='${v.join(' ')}'`)); return 0; } let c = 0;
    for (const x of a) { const i = x.indexOf('='); if (i < 0) { if (T[x]) io.sai(`alias ${x}='${T[x].join(' ')}'`); else { this.reclamar(io.fds, `alias: ${x}: not found`); c = 1; } continue; } const v = x.slice(i + 1); if (/[|;&<>$`'"\\*?]/.test(v)) throw new SemOpcao(`alias ${x.slice(0, i)} with | ; $ or quotes inside`); T[x.slice(0, i)] = v.trim().split(/\s+/); } return c;
  },
  unalias(a) { for (const x of a) { if (x === '-a') this.apelidos = {}; else delete this.apelidos?.[x]; } },
  watch(a, io) { // no terminal de verdade repete até o Ctrl+C
    let i = 0, s = 2; for (; i < a.length && a[i][0] === '-'; i++) { const m = /^(?:-n|--interval=?)([\d.]*)$/.exec(a[i]); if (m) s = Number(m[1] || a[++i]) || 2; else if (!/^-[dtgceb]+$|^--(differences|no-title|color)$/.test(a[i])) throw new SemOpcao(a[i]); } const cmd = a.slice(i); if (!cmd.length) return io.erro('Usage:\n watch [options] command'); if (!io.tty) throw new SemOpcao('watch without a terminal');
    const c = this.rodarTexto(cmd.join(' ') + '\n', { ...io.fds, 0: new Texto('') }); this.passarTempo?.(s * 1000); this.nota(`(watch repeats this every ${s}s until Ctrl+C. The lab ran it once: run it again to see what changed.)`); return c;
  },
};
registrar({ comandos });

// um defeito do laboratório nunca pode travar o terminal: vira recado, e o aviso fica no console de quem desenvolve
const rodar0 = Lab.prototype.rodar;
Lab.prototype.rodar = function (linha, op) {
  try { return rodar0.call(this, linha, op); } catch (e) {
    if (this.registrar_ || !op?.silencioso) globalThis.console?.error('laboratório:', linha, e); this.registrar_ = false; const texto = String(linha ?? '').trim(), linhas = [{ t: 'err', s: 'lab: this command broke the simulator. Your work is safe: try another way.' }];
    this.vars['?'] = '125'; this.pedacos = []; this.relogio++; this.ultima = { texto, codigo: 125, linhas, falha: e }; return { linhas, codigo: 125, falha: e };
  }
};

// Raven.sh: sed em miniatura. Endereços (número, $, /regex/, faixas, !), s///, y///, d, p, q, =, a, i, c, n, { } e -i -n -E -e.
import { opcoes, linhasDe } from './nucleo.js';
import { regexPosix, abrirTexto } from './textos.js';

function lerPrograma(txt, ext) {
  let i = 0;
  const branco = re => { while (re.test(txt[i] || '')) i++; };
  const erro = m => { throw new Error(`-e expression #1, char ${Math.min(i + 1, txt.length)}: ${m}`); };
  // lê até o separador sem escape; no trecho, \sep vira sep
  const ate = sep => {
    let t = '', cl = false;
    while (i < txt.length && (cl || txt[i] !== sep)) {
      if (txt[i] === '\\' && i + 1 < txt.length) { t += txt[i + 1] === sep ? sep : txt[i] + txt[i + 1]; i += 2; continue; }
      if (txt[i] === '[') cl = true; else if (txt[i] === ']') cl = false;
      t += txt[i++];
    }
    if (i >= txt.length) return null;
    i++; return t;
  };
  const endereco = () => {
    const m = /^\d+/.exec(txt.slice(i));
    if (m) { i += m[0].length; return { n: Number(m[0]) }; }
    if (txt[i] === '$') { i++; return { fim: true }; }
    if (txt[i] === '/' || txt[i] === '\\') { const sep = txt[i] === '\\' ? txt[++i] : '/'; i++; const r = ate(sep); if (r == null) erro('unterminated address regex'); const ic = txt[i] === 'I' ? (i++, true) : false; return { re: regexPosix(r, { ext, i: ic }) }; }
    return null;
  };
  const bloco = dentro => {
    const cmds = [];
    for (;;) {
      branco(/[\s;]/);
      if (i >= txt.length) { if (dentro) { i = 0; erro('unmatched `{\''); } return cmds; }
      if (txt[i] === '}') { if (!dentro) erro('unexpected `}\''); i++; return cmds; }
      if (txt[i] === '#') { while (i < txt.length && txt[i] !== '\n') i++; continue; }
      const c = { a: endereco() };
      if (c.a) { branco(/ /); if (txt[i] === ',') { i++; branco(/ /); if (txt[i] === '+') { i++; c.mais = Number(/^\d+/.exec(txt.slice(i))[0]); i += String(c.mais).length; } else { c.b = endereco(); if (!c.b) erro('unexpected `,\''); } } }
      branco(/ /);
      while (txt[i] === '!') { c.nao = true; i++; branco(/ /); }
      c.c = txt[i++];
      if (!c.c) { i--; erro('missing command'); }
      if (c.c === '{') c.bloco = bloco(true);
      else if (c.c === 's' || c.c === 'y') {
        const sep = txt[i++], x = ate(sep), y = x == null ? null : ate(sep);
        if (y == null) erro(`unterminated \`${c.c}' command`);
        if (c.c === 'y') { c.de = [...x]; c.para = [...y]; if (c.de.length !== c.para.length) erro('strings for `y\' command are different lengths'); } else {
          const f = /^[gpIi\d]*/.exec(txt.slice(i))[0]; i += f.length;
          c.g = f.includes('g'); c.p = f.includes('p'); c.n = Number(/\d+/.exec(f)?.[0] || 1);
          c.re = regexPosix(x, { ext, i: /i/i.test(f), g: true }); c.por = y;
          if (i < txt.length && !/[\s;}#]/.test(txt[i])) erro('unknown option to `s\'');
        }
      } else if ('aic'.includes(c.c)) { branco(/[ \t]/); if (txt[i] === '\\') { i++; const m = /^[ \t]*\n/.exec(txt.slice(i)); if (m) i += m[0].length; else if (txt[i] === '\\') i++; }
        // "a\" guarda o recuo do texto; dentro dele \n e \t valem, e a barra no fim da linha continua na próxima
        c.texto = ''; while (i < txt.length && txt[i] !== '\n') { if (txt[i] === '\\' && i + 1 < txt.length) { i++; c.texto += { n: '\n', t: '\t' }[txt[i]] ?? txt[i]; } else if (txt[i] !== '\\') c.texto += txt[i]; i++; } if (!c.texto) erro(`expected \\ after \`a', \`c' or \`i'`); } else if (!'dpq=nDGhHgxPN'.includes(c.c)) erro(`unknown command: \`${c.c}'`);
      cmds.push(c);
    }
  };
  return bloco(false);
}
const troca = (por, m) => por.replace(/\\([1-9&\\n/])|&|\\(.)/g, (x, e, o) => x === '&' ? m[0] : e === 'n' ? '\n' : e && /\d/.test(e) ? m[Number(e)] ?? '' : e ?? o);

export function rodarSed(prog, texto, mudo, passo = () => {}) {
  const ls = linhasDe(texto), fimNl = texto === '' || texto.endsWith('\n'); let out = '', sair = false, resto = '', depois = [];
  const emite = l => { out += l + '\n'; };
  const est = new Map();
  for (let k = 0; k < ls.length && !sair; k++) {
    let l = ls[k], apaga = false; depois = [];
    const casa = e => e.n != null ? k + 1 === e.n : e.fim ? k === ls.length - 1 : e.re.test(l);
    const ativo = c => {
      if (!c.a) return true;
      if (!c.b && c.mais == null) return casa(c.a);
      const s = est.get(c);
      if (s != null) { if (c.mais != null ? k + 1 >= s : c.b.n != null ? k + 1 >= c.b.n : casa(c.b)) est.delete(c); return c.b?.n == null || k + 1 <= Math.max(c.b.n, s); }
      if (casa(c.a)) { if (c.mais != null) { if (c.mais) est.set(c, k + 1 + c.mais); } else if (!(c.b.n != null && c.b.n <= k + 1) && !(c.b.fim && k === ls.length - 1)) est.set(c, k + 1); return true; }
      return false;
    };
    const roda = cmds => {
      for (const c of cmds) {
        passo();
        if (ativo(c) === !!c.nao) continue;
        if (c.c === '{') { if (roda(c.bloco)) return true; } else if (c.c === 'd') { apaga = true; return true; } else if (c.c === 'p') emite(l); else if (c.c === '=') emite(k + 1);
        else if (c.c === 'q') { sair = true; return true; } else if (c.c === 'a') depois.push(c.texto); else if (c.c === 'i') emite(c.texto);
        else if (c.c === 'c') { if (!(est.has(c))) emite(c.texto); apaga = true; return true; } else if (c.c === 'y') l = [...l].map(x => { const i = c.de.indexOf(x); return i < 0 ? x : c.para[i]; }).join('');
        else if (c.c === 'n') { if (!mudo) emite(l); if (k + 1 >= ls.length) { apaga = true; return true; } l = ls[++k]; } else if (c.c === 's') {
          let n = 0, fez = false; c.re.lastIndex = 0;
          l = l.replace(c.re, (...m) => { n++; if (n < c.n || (!c.g && n > c.n)) return m[0]; fez = true; return troca(c.por, m); });
          if (fez && c.p) emite(l);
        } else throw new Error(`the command '${c.c}' is not available in the lab`);
      }
      return false;
    };
    roda(prog);
    if (!apaga && !mudo) emite(l);
    depois.forEach(emite);
  }
  return !fimNl && out.endsWith('\n') && !sair && !depois.length ? out.slice(0, -1) + resto : out;
}

export function sed(a, io) {
  const antes = a.map(x => x.startsWith('-i') && x.length > 2 ? '--suf=' + x.slice(2) : x);
  const { o, r } = opcoes(antes, 'nErie:f:s', { quiet: 'n', 'regexp-extended': 'E', expression: 'e', 'in-place': 'i', suf: 'S' });
  const suf = a.find(x => /^-i./.test(x))?.slice(2) || antes.find(x => x.startsWith('--in-place='))?.slice(11);
  let ps = (o['*'] || []).filter(x => x[0] === 'e').map(x => x[1]);
  if (o.f) { const t = abrirTexto(this, 'sed', o.f, io); if (t == null) return 1; ps.push(t); }
  if (!ps.length) { if (!r.length) { io.erro('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...'); return 1; } ps = [r.shift()]; }
  let prog;
  try { prog = lerPrograma(ps.join('\n'), !!(o.E || o.r)); } catch (e) { return io.erro(`sed: ${e.message}`); }
  if (o.i || o.S) {
    if (!r.length) return io.erro('sed: no input files');
    let c = 0;
    for (const f of r) {
      const { abs, no, erro } = this.achar(f);
      if (erro) { c = io.erro(`sed: can't read ${f}: ${erro}`, 2); continue; }
      if (no.tipo === 'd') { c = io.erro(`sed: couldn't edit ${f}: not a regular file`, 4); continue; }
      if (!this.pode(no, 'r')) { c = io.erro(`sed: can't read ${f}: Permission denied`, 2); continue; }
      const e = this.podeCriarEm(abs); if (e) { c = io.erro(`sed: couldn't open temporary file ${f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.'}/sedXx: ${e}`, 4); continue; }
      const novo = rodarSed(prog, no.conteudo, !!o.n, () => this.passo());
      if (suf) this.fs.set(abs + suf, { ...no });
      no.conteudo = novo; no.mtime = this.agora; delete no.tam;
    }
    return c;
  }
  let t = '', c = 0;
  for (const f of r.length ? r : ['-']) { if (f !== '-') { const { no, erro } = this.achar(f); if (erro || no.tipo === 'd' || !this.pode(no, 'r')) { c = io.erro(erro || no.tipo !== 'd' ? `sed: can't read ${f}: ${erro || 'Permission denied'}` : `sed: couldn't read ${f}: Is a directory`, 2); continue; } t += no.conteudo; } else t += io.entrada(); }
  io.cru(rodarSed(prog, t, !!o.n, () => this.passo()));
  return c;
}

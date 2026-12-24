// Raven.sh: Git em miniatura, com a mesma conta de hash do Git de verdade (SHA-1 de blob, árvore e commit). Com o mesmo autor
// e a mesma data, os códigos daqui são iguais aos de um repositório real, e é assim que testes/git_real.test.mjs confere.
import { opcoes, SemOpcao, normalizar, pai, porByte, linhasDe, bytes } from './nucleo.js';
import { unificado, diferenca } from './textos.js';
import { formatarData } from './arquivos.js';
import { regexPosix } from './textos.js';
import { padraoRegex } from './bash.js';
import { registrar } from './lab.js';

// ---------- SHA-1 ----------
const enc = new TextEncoder();
export function sha1(b) { // b: Uint8Array
  const n = b.length, tam = ((n + 8 >> 6) + 1) << 6, m = new Uint8Array(tam), W = new Int32Array(80); m.set(b); m[n] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(tam - 8, Math.floor(n / 2 ** 29)); dv.setUint32(tam - 4, n << 3 >>> 0);
  let h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476, 0xc3d2e1f0 | 0]; const rol = (x, k) => x << k | x >>> 32 - k;
  for (let p = 0; p < tam; p += 64) {
    for (let i = 0; i < 80; i++) W[i] = i < 16 ? dv.getInt32(p + i * 4) : rol(W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16], 1);
    let [a, x, c, d, e] = h;
    for (let i = 0; i < 80; i++) { const f = i < 20 ? (x & c | ~x & d) + 0x5a827999 : i < 40 ? (x ^ c ^ d) + 0x6ed9eba1 : i < 60 ? (x & c | x & d | c & d) + 0x8f1bbcdc : (x ^ c ^ d) + 0xca62c1d6; const t = rol(a, 5) + f + e + W[i] | 0; e = d; d = c; c = rol(x, 30); x = a; a = t; }
    h = [h[0] + a | 0, h[1] + x | 0, h[2] + c | 0, h[3] + d | 0, h[4] + e | 0];
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const objeto = (tipo, corpo) => { const c = typeof corpo === 'string' ? enc.encode(corpo) : corpo, cab = enc.encode(`${tipo} ${c.length}\0`), t = new Uint8Array(cab.length + c.length); t.set(cab); t.set(c, cab.length); return sha1(t); };
const cacheBlob = new Map();
export const hashBlob = t => { let h = cacheBlob.get(t); if (!h) { h = objeto('blob', t); if (cacheBlob.size > 5000) cacheBlob.clear(); cacheBlob.set(t, h); } return h; };
// árvore: { caminho: { c: conteúdo, x: executável } }
function hashArvore(arv) {
  const raiz = {}; for (const [p, e] of Object.entries(arv)) { const s = p.split('/'), f = s.pop(); let d = raiz; for (const x of s) d = (d[x] ??= { pasta: {} }).pasta; d[f] = e; }
  const faz = d => { const pt = []; for (const n of Object.keys(d).sort((a, b) => porByte(a + (d[a].pasta ? '/' : ''), b + (d[b].pasta ? '/' : '')))) { const e = d[n]; pt.push(enc.encode(`${e.pasta ? '40000' : e.x ? '100755' : '100644'} ${n}\0`), Uint8Array.from((e.pasta ? faz(e.pasta) : hashBlob(e.c)).match(/../g).map(h => parseInt(h, 16)))); } const t = new Uint8Array(pt.reduce((s, x) => s + x.length, 0)); let k = 0; for (const x of pt) { t.set(x, k); k += x.length; } return objeto('tree', t); };
  return faz(raiz);
}
const igual = (a, b) => a === b || (!!a && !!b && a.c === b.c && !!a.x === !!b.x);
const c7 = h => h.slice(0, 7);
const quem = c => `${c.autor} <${c.email}>`;

// ---------- repositório ----------
const novoRepo = () => ({ commits: {}, branches: {}, HEAD: 'main', index: {}, tags: {}, remotos: {}, rem: {}, ups: {}, merge: null, n: 0, stash: [], reflog: [], config: {} });
const headDe = r => r.HEAD[0] === '@' ? r.HEAD.slice(1) : r.branches[r.HEAD] || null;
const moverHead = (r, h) => { if (r.HEAD[0] === '@') r.HEAD = '@' + h; else r.branches[r.HEAD] = h; };
const arvDe = (r, h) => h ? { ...r.commits[h].arvore } : {};
const seg = d => `${Math.floor((d + 108e5) / 1000)} -0300`;
function criarCommit(r, { arvore, pais, msg, autor, email, data, committer, semNl }) {
  const m = msg.replace(/\s+$/, '') + (semNl ? '' : '\n'), q = committer || { autor, email, data };
  const h = objeto('commit', `tree ${hashArvore(arvore)}\n${pais.map(p => `parent ${p}\n`).join('')}author ${autor} <${email}> ${seg(data)}\ncommitter ${q.autor} <${q.email}> ${seg(q.data)}\n\n${m}`);
  if (!r.commits[h]) r.commits[h] = { msg: m.split('\n')[0], corpo: m, pais, arvore: { ...arvore }, n: ++r.n, autor, email, data, dataC: q.data };
  return h;
}
function ancestrais(r, h) { const s = new Set(), f = [h]; while (f.length) { const x = f.pop(); if (!x || s.has(x) || !r.commits[x]) continue; s.add(x); f.push(...r.commits[x].pais); } return s; }
function ordenados(r, inicios, fora = new Set()) { // como o git log: por data, o mais novo primeiro; empate na ordem em que foram achados
  const fila = [], vistos = new Set(), out = []; let k = 0;
  const por = h => { if (!h || vistos.has(h) || fora.has(h) || !r.commits[h]) return; vistos.add(h); fila.push([h, r.commits[h].dataC, k++]); };
  inicios.forEach(por);
  while (fila.length) { fila.sort((a, b) => b[1] - a[1] || a[2] - b[2]); const [h] = fila.shift(); out.push(h); r.commits[h].pais.forEach(por); }
  return out;
}
function baseComum(r, a, b) { const A = ancestrais(r, a), c = [...ancestrais(r, b)].filter(x => A.has(x)); return c.find(x => !c.some(y => y !== x && ancestrais(r, y).has(x))) || null; }
export function resolver(r, t) { // HEAD~2, main, origin/main, v1.0, abc1234, stash@{0}
  let m = /^(.*?)((?:[~^]\d*)*)$/.exec(t), n = m[1] || 'HEAD', h;
  if (n === '@') n = 'HEAD';
  const re = /^(.*)@\{(\d+)\}$/.exec(n);
  if (n === 'HEAD') h = headDe(r); else if (n === 'ORIG_HEAD') h = r.orig; else if (n === 'MERGE_HEAD') h = r.merge?.hash; else if (n === 'stash') h = r.stash[0]?.h; else if (n === 'FETCH_HEAD') h = r.fetchHead;
  else if (re) h = re[1] === 'stash' ? r.stash[re[2]]?.h : r.reflog[re[2]]?.h;
  else h = r.branches[n.replace(/^refs\/heads\//, '')] ?? (r.tags[n.replace(/^refs\/tags\//, '')]?.h ?? r.rem[n.replace(/^refs\/remotes\//, '')]);
  if (!h && /^[0-9a-f]{4,40}$/.test(n)) { const c = Object.keys(r.commits).filter(x => x.startsWith(n)); if (c.length === 1) h = c[0]; }
  for (const [, op, q] of m[2].matchAll(/([~^])(\d*)/g)) { if (!h) return null; if (op === '~') for (let i = 0; i < Number(q || 1); i++) h = r.commits[h]?.pais[0]; else if (q !== '0') h = r.commits[h]?.pais[Number(q || 1) - 1]; }
  return h || null;
}

// ---------- pasta de trabalho ----------
function ignorador(sh, raiz) { // devolve f(caminho, ehPasta) -> regra ou null
  const regras = [];
  const le = (base, t) => linhasDe(t || '').forEach((l, i) => { const cru = l; l = l.replace(/\s+$/, ''); if (!l || l[0] === '#') return; const nega = l[0] === '!'; if (nega) l = l.slice(1); const soPasta = l.endsWith('/'); if (soPasta) l = l.slice(0, -1); const preso = l.includes('/'); l = l.replace(/^\//, ''); const re = l.split('**').map(x => padraoRegex([{ l: x, q: false }])).join('.*').replace(/^\.\*\\\//, '(?:.*/)?').replace(/\\\/\.\*\\\//g, '/(?:.*/)?'); regras.push({ re: new RegExp('^' + base.replace(/[.+]/g, '\\$&') + (preso ? '' : '(?:.*/)?') + re + '$'), nega, soPasta, cru, n: i + 1, arq: base + '.gitignore' }); });
  for (const p of [...sh.fs.keys()].filter(p => p.startsWith(raiz + '/') && p.endsWith('/.gitignore')).sort((a, b) => a.length - b.length)) le(p.slice(raiz.length + 1, -10), sh.fs.get(p).conteudo);
  if (!regras.length) return () => null;
  return (p, dir) => { let r = null; for (const g of regras) if ((!g.soPasta || dir) && g.re.test(p)) r = g; return r && !r.nega ? r : null; };
}
function trabalho(sh, raiz) { // { arquivos: {p: {c,x}}, ignorados: Set }
  const arv = {}, ig = ignorador(sh, raiz), ignorados = [];
  const vai = (d, dentroDeIgn) => { for (const p of sh.filhos(d, true)) { const n = sh.fs.get(p), q = p.slice(raiz.length + 1); if (q === '.git') continue; const i = dentroDeIgn || !!ig(q, n.tipo === 'd'); if (n.tipo === 'd') { if (sh.repos.has(p)) continue; if (i && !dentroDeIgn) ignorados.push(q + '/'); vai(p, i); } else { arv[q] = { c: n.conteudo, x: !!(n.modo & 0o100), ...(i ? { ig: true } : {}) }; if (i && !dentroDeIgn) ignorados.push(q); } } };
  vai(raiz, false);
  return { arv, ignorados, ig };
}
function porNaPasta(sh, raiz, de, para) { // muda na pasta só o que difere entre as duas árvores
  for (const p of Object.keys(de)) if (!(p in para)) { sh.fs.delete(raiz + '/' + p); for (let d = pai(raiz + '/' + p); d !== raiz && sh.cwd !== d && !sh.filhos(d, true).length; d = pai(d)) sh.fs.delete(d); }
  for (const [p, e] of Object.entries(para)) {
    const abs = raiz + '/' + p, n = sh.fs.get(abs);
    if (igual(de[p], e) && n) continue;
    if (!sh.fs.has(pai(abs))) sh.mkdirp(pai(abs));
    if (n) { n.conteudo = e.c; n.mtime = sh.agora; n.modo = e.x ? n.modo | 0o111 : n.modo & ~0o111; delete n.tam; } else sh.fs.set(abs, sh.novoNo('f', { conteudo: e.c, modo: e.x ? 0o755 : 0o644 }));
  }
}
export function mudancas(sh, raiz, r) {
  const head = arvDe(r, headDe(r)), { arv, ignorados } = trabalho(sh, raiz), prep = [], naoPrep = [], novos = [], conf = new Set(r.merge?.conflitos || []);
  const some = [], entra = [];
  for (const p of new Set([...Object.keys(head), ...Object.keys(r.index)])) { if (conf.has(p)) continue; if (!(p in head)) entra.push(p); else if (!(p in r.index)) some.push(p); else if (!igual(head[p], r.index[p])) prep.push(['modified', p]); }
  for (const p of entra.slice().sort(porByte)) { const de = some.sort(porByte).find(q => head[q].c === r.index[p].c && head[q].c !== ''); if (de) { some.splice(some.indexOf(de), 1); prep.push(['renamed', p, de]); } else prep.push(['new file', p]); }
  for (const p of some) prep.push(['deleted', p]);
  for (const p of Object.keys(r.index)) { if (conf.has(p)) continue; if (!(p in arv)) naoPrep.push(['deleted', p]); else if (!igual(r.index[p], arv[p])) naoPrep.push(['modified', p]); }
  const idx = Object.keys(r.index);
  for (const p of Object.keys(arv)) if (!(p in r.index) && !arv[p].ig && !conf.has(p)) { let m = p; const s = p.split('/'); for (let i = 1; i < s.length; i++) { const d = s.slice(0, i).join('/') + '/'; if (!idx.some(x => x.startsWith(d))) { m = d; break; } } if (!novos.includes(m)) novos.push(m); }
  const o = (a, b) => porByte(a[1], b[1]);
  return { prep: prep.sort(o), naoPrep: naoPrep.sort(o), novos: novos.sort(porByte), ignorados };
}

// ---------- diferença ----------
function mudou(A, B) { // lista de { t: 'M'|'A'|'D'|'R', p, de, a, b }
  const out = [], some = [], entra = [];
  for (const p of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort(porByte)) { if (igual(A[p], B[p])) continue; if (!A[p]) entra.push(p); else if (!B[p]) some.push(p); else out.push({ t: 'M', p, a: A[p], b: B[p] }); }
  for (const p of entra) { const de = some.find(q => A[q].c === B[p].c && B[p].c !== ''); if (de) { some.splice(some.indexOf(de), 1); out.push({ t: 'R', p, de, a: A[de], b: B[p] }); } else out.push({ t: 'A', p, b: B[p] }); }
  for (const p of some) out.push({ t: 'D', p, a: A[p] });
  return out.sort((x, y) => porByte(x.p, y.p));
}
const modoG = e => e.x ? '100755' : '100644';
function mostrarDiff(io, L) {
  for (const d of L) {
    const g = (t, cls = 'git') => io.sai(t, cls), de = d.de || d.p;
    g(`diff --git a/${de} b/${d.p}`);
    if (d.t === 'A') g(`new file mode ${modoG(d.b)}`); if (d.t === 'D') g(`deleted file mode ${modoG(d.a)}`);
    if (d.a && d.b && !!d.a.x !== !!d.b.x) { g(`old mode ${modoG(d.a)}`); g(`new mode ${modoG(d.b)}`); }
    if (d.t === 'R') { g('similarity index 100%'); g(`rename from ${d.de}`); g(`rename to ${d.p}`); }
    const a = d.a?.c ?? '', b = d.b?.c ?? ''; if (a === b && d.t !== 'A' && d.t !== 'D') continue;
    g(`index ${d.a ? c7(hashBlob(a)) : '0000000'}..${d.b ? c7(hashBlob(b)) : '0000000'}${d.a && d.b && !!d.a.x === !!d.b.x ? ' ' + modoG(d.b) : ''}`);
    if (a === b) continue;
    if (/\0/.test(a + b)) { g(`Binary files ${d.a ? 'a/' + de : '/dev/null'} and ${d.b ? 'b/' + d.p : '/dev/null'} differ`); continue; }
    g(`--- ${d.a ? 'a/' + de : '/dev/null'}`); g(`+++ ${d.b ? 'b/' + d.p : '/dev/null'}`);
    for (const l of unificado(a, b, 3, true)) io.sai(l.t, { '+': 'entra', '-': 'sai', '@': 'git' }[l.s]);
  }
}
// diferença combinada (diff --cc): duas colunas de sinais, uma para cada lado da junção
function mostrarCC(io, p, a, b, t, hs) {
  const R = linhasDe(t), marca = R.map(() => ['+', '+']), some = Array.from({ length: R.length + 1 }, () => []), pos = [[], []];
  [a, b].forEach((x, k) => { let i = 0, j = 0; for (const [s, l] of diferenca(linhasDe(x), R)) { if (s === ' ') { marca[j][k] = ' '; pos[k][j] = i; i++; j++; } else if (s === '-') { const igualA = k && some[j].find(q => q.l === l && q.m[1] === ' '); if (igualA) igualA.m[1] = '-'; else some[j].push({ l, m: k ? [' ', '-'] : ['-', ' '] }); i++; } else { pos[k][j] = i; j++; } } pos[k][R.length] = i; });
  const muda = j => marca[j]?.join('') !== '  ' || some[j].length, grupos = []; let g = null;
  for (let j = 0; j <= R.length; j++) if (j < R.length ? muda(j) : some[j].length) { if (g && j - g[1] <= 3) g[1] = j; else grupos.push(g = [j, j]); }
  const bons = grupos.filter(([x, y]) => { let u = false, v = false; for (let j = x; j <= y; j++) { if (marca[j]?.[0] === '+' || some[j].some(q => q.m[0] === '-')) u = true; if (marca[j]?.[1] === '+' || some[j].some(q => q.m[1] === '-')) v = true; } return u && v; }).reduce((l, q) => { const x = l[l.length - 1]; if (x && q[0] - x[1] <= 7) x[1] = q[1]; else l.push(q); return l; }, []);
  if (!bons.length) return;
  io.sai(`diff --cc ${p}`, 'git'); io.sai(`index ${c7(hashBlob(a))},${c7(hashBlob(b))}..${hs}`, 'git'); io.sai(`--- a/${p}`, 'git'); io.sai(`+++ b/${p}`, 'git');
  for (const [x, y] of bons) {
    const i = Math.max(0, x - 3), f = Math.min(R.length, y + 4), n = k => { let c = 0; for (let j = i; j < f; j++) c += (marca[j][k] === ' ' ? 1 : 0) + some[j].filter(q => q.m[k] === '-').length; return c; };
    let c = ''; for (let q = i - 1; q >= 0; q--) if (/^[A-Za-z_$]/.test(R[q])) { c = ' ' + R[q].slice(0, 40).replace(/\S\s*$/, ''); break; }
    io.sai(`@@@ -${pos[0][i] + 1},${n(0)} -${pos[1][i] + 1},${n(1)} +${i + 1},${f - i} @@@${c}`, 'git');
    for (let j = i; j <= f; j++) { if (j < f || f === R.length) some[j]?.forEach(q => io.sai(q.m.join('') + q.l, 'sai')); if (j < f) io.sai(marca[j].join('') + R[j], marca[j].join('').trim() ? 'entra' : ''); }
  }
}
const contaDif = d => { const x = diferenca(linhasDe(d.a?.c ?? ''), linhasDe(d.b?.c ?? '')); return [x.filter(l => l[0] === '+').length, x.filter(l => l[0] === '-').length]; };
function resumo(L) { let i = 0, d = 0; for (const x of L) { const [a, b] = contaDif(x); i += a; d += b; } return ` ${L.length} file${L.length === 1 ? '' : 's'} changed${i || !d ? `, ${i} insertion${i === 1 ? '' : 's'}(+)` : ''}${d || !i ? `, ${d} deletion${d === 1 ? '' : 's'}(-)` : ''}`; }
function mostrarStat(io, L, larg = 80) {
  if (!L.length) return;
  const it = L.map(d => { const [a, b] = contaDif(d); return { n: d.t === 'R' ? `${d.de} => ${d.p}` : d.p, a, b }; }), w = Math.max(...it.map(x => [...x.n].length)), max = Math.max(...it.map(x => x.a + x.b)), dig = String(max).length;
  const g = Math.max(6, Math.min(max, larg - w - dig - 6)), esc = n => max <= g ? n : n ? 1 + Math.floor(n * (g - 1) / max) : 0;
  for (const x of it) io.sai(` ${x.n.padEnd(w)} | ${String(x.a + x.b).padStart(dig)}${x.a + x.b ? ' ' : ''}${'+'.repeat(esc(x.a))}${'-'.repeat(esc(x.b))}`);
  io.sai(L.every(d => d.t === 'R' || (d.a?.c === d.b?.c)) ? ` ${L.length} file${L.length === 1 ? '' : 's'} changed, 0 insertions(+), 0 deletions(-)` : resumo(L));
}
const criou = (io, L) => { for (const d of L) if (d.t === 'A') io.sai(` create mode ${modoG(d.b)} ${d.p}`); else if (d.t === 'D') io.sai(` delete mode ${modoG(d.a)} ${d.p}`); else if (d.t === 'R') io.sai(` rename ${d.de} => ${d.p} (100%)`); else if (!!d.a.x !== !!d.b.x) io.sai(` mode change ${modoG(d.a)} => ${modoG(d.b)} ${d.p}`); };

// ---------- junção de três lados, linha a linha ----------
export function juntar3(a, o, t, nomeO, nomeT) {
  const A = linhasNl(a), O = linhasNl(o), T = linhasNl(t);
  const blocos = X => { const out = []; let i = 0, j = 0; const d = diferenca(A, X); for (let k = 0; k < d.length;) { if (d[k][0] === ' ') { i++; j++; k++; continue; } const b = { i0: i, j0: j }; while (k < d.length && d[k][0] !== ' ') { if (d[k][0] === '-') i++; else j++; k++; } out.push({ ...b, i1: i, j1: j }); } return out; };
  const bo = blocos(O), bt = blocos(T), partes = []; let ia = 0, x = 0, y = 0, dO = 0, dT = 0;
  while (x < bo.length || y < bt.length) {
    let ini = Math.min(bo[x]?.i0 ?? Infinity, bt[y]?.i0 ?? Infinity), fim = ini; const px = x, py = y;
    for (;;) { if (x < bo.length && bo[x].i0 <= fim) { fim = Math.max(fim, bo[x++].i1); continue; } if (y < bt.length && bt[y].i0 <= fim) { fim = Math.max(fim, bt[y++].i1); continue; } break; }
    partes.push({ ok: A.slice(ia, ini), igual: true });
    const lado = (b, p, q, d) => q > p ? [ini + d, b[q - 1].j1 + fim - b[q - 1].i1] : [ini + d, fim + d];
    const [o0, o1] = lado(bo, px, x, dO), [t0, t1] = lado(bt, py, y, dT);
    const lo = O.slice(o0, o1), lt = T.slice(t0, t1);
    if (x === px) partes.push({ ok: lt }); else if (y === py) partes.push({ ok: lo }); else if (lo.join('') === lt.join('')) partes.push({ ok: lo });
    else { // aproxima: linhas iguais nos dois lados saem do conflito
      const d = diferenca(lo, lt); let cur = null;
      for (const [s, l] of d) { if (s === ' ') { if (cur) { partes.push(cur); cur = null; } const u = partes[partes.length - 1]; if (u?.ok && u.meio) u.ok.push(l); else partes.push({ ok: [l], meio: true, igual: true }); } else { cur ??= { o: [], t: [] }; cur[s === '-' ? 'o' : 't'].push(l); } }
      if (cur) partes.push(cur);
    }
    dO = o1 - fim; dT = t1 - fim; ia = fim;
  }
  partes.push({ ok: A.slice(ia) });
  for (let k = 1; k < partes.length - 1; k++) { const p = partes[k]; if (p.ok && partes[k - 1].o && partes[k + 1].o && p.igual && p.ok.length <= 3) { partes.splice(k - 1, 3, { o: [...partes[k - 1].o, ...p.ok, ...partes[k + 1].o], t: [...partes[k - 1].t, ...p.ok, ...partes[k + 1].t] }); k--; } }
  let conflito = false; const nl = ls => ls.map((l, i) => l.endsWith('\n') ? l : l + '\n').join('');
  const texto = partes.map(p => p.ok ? p.ok.join('') : (conflito = true, `<<<<<<< ${nomeO}\n${nl(p.o)}=======\n${nl(p.t)}>>>>>>> ${nomeT}\n`)).join('');
  return { texto, conflito };
}
const linhasNl = t => t.match(/[^\n]*\n|[^\n]+$/g) || [];
function juntarArvores(A, O, T, nomeO, nomeT) {
  const res = {}, conflitos = [], auto = [], msgs = [];
  for (const p of [...new Set([...Object.keys(A), ...Object.keys(O), ...Object.keys(T)])].sort(porByte)) {
    const a = A[p], o = O[p], t = T[p];
    if (igual(o, t)) { if (o) res[p] = o; continue; } if (igual(o, a)) { if (t) res[p] = t; continue; } if (igual(t, a)) { if (o) res[p] = o; continue; }
    if (!o || !t) { res[p] = o || t; conflitos.push(p); msgs.push(`CONFLICT (modify/delete): ${p} deleted in ${o ? nomeT : nomeO} and modified in ${o ? nomeO : nomeT}.  Version ${o ? nomeO : nomeT} of ${p} left in tree.`); continue; }
    const j = juntar3(a?.c ?? '', o.c, t.c, nomeO, nomeT); res[p] = { c: j.texto, x: (a ? (!!a.x === !!o.x ? t.x : o.x) : o.x) };
    msgs.push(`Auto-merging ${p}`); if (j.conflito) { conflitos.push(p); msgs.push(`CONFLICT (${a ? 'content' : 'add/add'}): Merge conflict in ${p}`); }
  }
  return { res, conflitos, msgs };
}

// ---------- comandos ----------
const naoRepo = 'fatal: not a git repository (or any of the parent directories): .git';
const eu = sh => { const r = sh.repos.get(sh.repoDe()); const c = { ...(sh.gitConfig || {}), ...(r?.config || {}) }; return { autor: c['user.name'] || (sh.usuario === 'root' ? 'root' : sh.usuario[0].toUpperCase() + sh.usuario.slice(1)), email: c['user.email'] || `${sh.usuario}@centro.local`, data: sh.agora }; };
const rel = (sh, raiz, p) => { const abs = sh.caminho(p); return abs === raiz ? '' : abs.startsWith(raiz + '/') ? abs.slice(raiz.length + 1) : null; };
const casa = pre => p => pre === '' || p === pre || p.startsWith(pre + '/');
// caminho mostrado a partir da pasta atual, como o git status faz
const daqui = (sh, raiz, p) => { if (sh.cwd === raiz) return p; const c = sh.cwd.slice(raiz.length + 1).split('/'), d = p.split('/'); let i = 0; while (i < c.length && i < d.length - 1 && c[i] === d[i]) i++; if (i === c.length - 0 && d.length === i) return './'; return '../'.repeat(c.length - i) + d.slice(i).join('/') || './'; };
const anotar = (r, h, t) => r.reflog.unshift({ h, t });
function rotulos(r, h, io) { const l = []; const hd = headDe(r) === h; if (hd && r.HEAD[0] === '@') l.push('HEAD'); if (hd && r.HEAD[0] !== '@') l.push(`HEAD -> ${r.HEAD}`); for (const t of Object.keys(r.tags).sort()) if (r.tags[t].h === h) l.push(`tag: ${t}`); for (const t of Object.keys(r.rem).sort().reverse()) if (r.rem[t] === h) { l.push(t); const [n, ...z] = t.split('/'); if (r.remHead?.[n] === z.join('/')) l.push(`${n}/HEAD`); } for (const b of Object.keys(r.branches).sort()) if (r.branches[b] === h && b !== r.HEAD) l.push(b); return l.length ? ` (${l.join(', ')})` : ''; }
const dataG = d => formatarData(d, '%a %b %-d %H:%M:%S %Y -0300');
function rastreio(r, b = r.HEAD) { const u = r.ups[b]; if (!u || !r.rem[u]) return null; const L = ancestrais(r, r.branches[b]), R = ancestrais(r, r.rem[u]); return { u, frente: [...L].filter(x => !R.has(x)).length, atras: [...R].filter(x => !L.has(x)).length }; }
function textoRastreio(r) {
  const t = rastreio(r); if (!t) return r.ups[r.HEAD] ? [`Your branch is based on '${r.ups[r.HEAD]}', but the upstream is gone.`, '  (use "git branch --unset-upstream" to fixup)'] : []; const c = n => `${n} commit${n === 1 ? '' : 's'}`;
  if (!t.frente && !t.atras) return [`Your branch is up to date with '${t.u}'.`];
  if (t.frente && t.atras) return [`Your branch and '${t.u}' have diverged,`, `and have ${t.frente} and ${t.atras} different commits each, respectively.`, '  (use "git pull" if you want to integrate the remote branch with yours)'];
  return t.frente ? [`Your branch is ahead of '${t.u}' by ${c(t.frente)}.`, '  (use "git push" to publish your local commits)'] : [`Your branch is behind '${t.u}' by ${c(t.atras)}, and can be fast-forwarded.`, '  (use "git pull" to update your local branch)'];
}
function status(sh, io, raiz, r) {
  const m = mudancas(sh, raiz, r), h = headDe(r), d = p => daqui(sh, raiz, p); let algo = false;
  io.sai(r.rebase ? `interactive rebase in progress; onto ${c7(r.rebase.onto)}` : r.HEAD[0] === '@' ? `HEAD detached at ${c7(h)}` : `On branch ${r.HEAD}`);
  if (r.rebase) {
    const f = [...r.rebase.feitos, r.rebase.fila[0]].filter(Boolean), falta = r.rebase.fila.slice(1), l = q => `   pick ${c7(q)} ${r.commits[q].msg}`;
    io.sai(`Last command${f.length > 1 ? 's' : ''} done (${f.length} command${f.length > 1 ? 's' : ''} done):`); f.slice(-2).forEach(q => io.sai(l(q)));
    if (falta.length) { io.sai(`Next command${falta.length > 1 ? 's' : ''} to do (${falta.length} remaining command${falta.length > 1 ? 's' : ''}):`); falta.slice(0, 2).forEach(q => io.sai(l(q))); io.sai('  (use "git rebase --edit-todo" to view and edit)'); } else io.sai('No commands remaining.');
    io.sai(`You are currently rebasing branch '${r.rebase.branch}' on '${c7(r.rebase.onto)}'.`);
    if (r.merge?.conflitos.length) { io.sai('  (fix conflicts and then run "git rebase --continue")'); io.sai('  (use "git rebase --skip" to skip this patch)'); io.sai('  (use "git rebase --abort" to check out the original branch)'); } else io.sai('  (all conflicts fixed: run "git rebase --continue")'); io.sai('');
  }
  if (r.HEAD[0] !== '@') { const t = h ? textoRastreio(r) : []; t.forEach(x => io.sai(x)); if (t.length) io.sai(''); }
  if (r.merge?.tipo === 'revert') { io.sai(`You are currently reverting commit ${c7(r.merge.alvo)}.`); io.sai(r.merge.conflitos.length ? '  (fix conflicts and run "git revert --continue")' : '  (all conflicts fixed: run "git revert --continue")'); io.sai('  (use "git revert --skip" to skip this patch)'); io.sai('  (use "git revert --abort" to cancel the revert operation)'); io.sai(''); } else if (r.merge && !r.rebase && r.merge.tipo !== 'stash') { if (r.merge.conflitos.length) { io.sai('You have unmerged paths.'); io.sai('  (fix conflicts and run "git commit")'); io.sai('  (use "git merge --abort" to abort the merge)'); } else { io.sai('All conflicts fixed but you are still merging.'); io.sai('  (use "git commit" to conclude merge)'); } io.sai(''); }
  if (!h) { io.sai('\nNo commits yet\n'); }
  const nome = k => (k + ':').padEnd(12);
  if (m.prep.length) { algo = true; io.sai('Changes to be committed:'); if (!r.merge || r.merge.tipo !== undefined) io.sai(h ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)'); m.prep.forEach(([k, p, de]) => io.sai(`\t${nome(k)}${de ? `${d(de)} -> ` : ''}${d(p)}`, 'ok')); io.sai(''); }
  if (r.merge?.conflitos.length) { io.sai('Unmerged paths:'); if (r.merge.tipo) io.sai('  (use "git restore --staged <file>..." to unstage)'); io.sai('  (use "git add <file>..." to mark resolution)'); r.merge.conflitos.forEach(p => io.sai(`\t${!arvDe(r, h)[p] ? 'deleted by us:  ' : r.commits[r.merge.hash] && !r.commits[r.merge.hash].arvore[p] ? 'deleted by them:' : 'both modified:  '} ${d(p)}`, 'sai')); io.sai(''); }
  if (m.naoPrep.length) { io.sai('Changes not staged for commit:'); io.sai(m.naoPrep.some(([k]) => k === 'deleted') ? '  (use "git add/rm <file>..." to update what will be committed)' : '  (use "git add <file>..." to update what will be committed)'); io.sai('  (use "git restore <file>..." to discard changes in working directory)'); m.naoPrep.forEach(([k, p]) => io.sai(`\t${nome(k)}${d(p)}`, 'sai')); io.sai(''); }
  if (m.novos.length) { io.sai('Untracked files:'); io.sai('  (use "git add <file>..." to include in what will be committed)'); m.novos.forEach(p => io.sai(`\t${d(p)}`, 'sai')); io.sai(''); }
  if (!algo) { if (m.naoPrep.length || r.merge?.conflitos.length) io.sai('no changes added to commit (use "git add" and/or "git commit -a")'); else if (m.novos.length) io.sai('nothing added to commit but untracked files present (use "git add" to track)'); else if (!r.merge || r.merge.tipo) io.sai(h ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)'); }
  return m;
}
function estragaria(sh, raiz, r, alvo) { // o que a troca apagaria: mudança local em arquivo que difere no destino
  const m = mudancas(sh, raiz, r), head = arvDe(r, headDe(r)), t = trabalho(sh, raiz).arv;
  return { mexidos: [...new Set([...m.prep, ...m.naoPrep].map(x => x[1]))].filter(p => !igual(alvo[p], head[p])).sort(porByte), novos: Object.keys(alvo).filter(p => !(p in r.index) && !(p in head) && t[p] && !igual(t[p], alvo[p])).sort(porByte) };
}
function trocarArvore(sh, raiz, r, alvo) { // checkout: leva junto as mudanças locais que não atrapalham
  const head = arvDe(r, headDe(r)), idx = { ...r.index }, novo = { ...alvo };
  porNaPasta(sh, raiz, Object.fromEntries(Object.entries(head).filter(([p]) => !igual(head[p], alvo[p]))), Object.fromEntries(Object.entries(alvo).filter(([p]) => !igual(head[p], alvo[p]))));
  for (const p of new Set([...Object.keys(head), ...Object.keys(idx)])) if (!igual(head[p], idx[p])) { if (idx[p]) novo[p] = idx[p]; else delete novo[p]; }
  r.index = novo;
}
const sobrescreve = (io, L, verbo, dica) => { io.erro(`error: Your local changes to the following files would be overwritten by ${verbo}:\n${L.map(p => '\t' + p).join('\n')}\n${dica}`); };
function aplicar3(sh, io, raiz, r, base, deles, nomeT, nomeO = 'HEAD') { // traz para cá a mudança base -> deles
  const O = arvDe(r, headDe(r)), j = juntarArvores(base, O, deles, nomeO, nomeT);
  porNaPasta(sh, raiz, O, j.res);
  r.index = Object.fromEntries(Object.entries(j.res).filter(([p]) => !j.conflitos.includes(p)));
  for (const p of j.conflitos) if (O[p]) r.index[p] = O[p];
  return j;
}
function fazerCommit(sh, io, r, { msg, pais, extra = {}, mostrarData = false, autor = eu(sh), antes }) {
  const h0 = headDe(r), h = criarCommit(r, { arvore: r.index, pais, msg, ...autor, committer: eu(sh) });
  const L = mudou(antes || arvDe(r, h0 && extra.amend ? r.commits[h0].pais[0] : h0), r.index);
  moverHead(r, h); r.merge = null; anotar(r, h, extra.log || `commit${pais.length ? '' : ' (initial)'}: ${msg.split('\n')[0]}`);
  if (extra.mudo) return h;
  io.sai(`[${r.HEAD[0] === '@' ? 'detached HEAD' : r.HEAD}${pais.length ? '' : ' (root-commit)'} ${c7(h)}] ${msg.split('\n')[0]}`);
  if (mostrarData) io.sai(` Date: ${dataG(autor.data)}`);
  if (pais.length < 2) { if (L.length) io.sai(L.every(d => d.t === 'R') ? ` ${L.length} file${L.length === 1 ? '' : 's'} changed, 0 insertions(+), 0 deletions(-)` : resumo(L)); criou(io, L); }
  return h;
}
function remoto(sh, io, r, n) {
  const url = r.remotos[n] ?? (n.includes('/') || n.includes(':') ? n : null), R = url && acharRemoto(sh, url);
  if (!R) { io.erro(`fatal: '${n}' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.`); return null; }
  return { url, R };
}
function acharRemoto(sh, url) { return (sh.mundo.remotos || {})[url] || (sh.mundo.remotos || {})[normalizar(url, sh.cwd)] || null; }
const trazer = (de, para, h) => { for (const x of ancestrais(de, h)) if (!para.commits[x]) para.commits[x] = { ...de.commits[x], n: ++para.n }; };
function buscar(sh, io, r, n, { url, R }, poda) {
  const L = [];
  if (poda) for (const k of Object.keys(r.rem)) if (k.startsWith(n + '/') && !(k.slice(n.length + 1) in R.branches)) { delete r.rem[k]; L.push(` - [deleted]         (none)     -> ${k}`); }
  for (const b of Object.keys(R.branches).sort()) { const k = `${n}/${b}`, h = R.branches[b], v = r.rem[k]; if (h === v) continue; const forca = v && !ancestrais(R, h).has(v); trazer(R, r, h); L.push(v ? ` ${forca ? '+' : ' '} ${c7(v)}${forca ? '...' : '..'}${c7(h)}${forca ? '' : ' '} ${b.padEnd(10)} -> ${k}${forca ? '  (forced update)' : ''}` : ` * [new branch]      ${b.padEnd(10)} -> ${k}`); r.rem[k] = h; }
  for (const t of Object.keys(R.tags).sort()) if (!r.tags[t] && r.commits[R.tags[t].h]) { r.tags[t] = { ...R.tags[t] }; L.push(` * [new tag]         ${t.padEnd(10)} -> ${t}`); }
  if (L.length) io.erro(`From ${url.replace(/\.git$/, '')}\n${L.join('\n')}`);
  r.fetchHead = r.rem[r.ups[r.HEAD]] || r.rem[`${n}/main`];
}
const HINT_DIVERGE = `hint: You have divergent branches and need to specify how to reconcile them.
hint: You can do so by running one of the following commands sometime before
hint: your next pull:
hint: 
hint:   git config pull.rebase false  # merge
hint:   git config pull.rebase true   # rebase
hint:   git config pull.ff only       # fast-forward only
hint: 
hint: You can replace "git config" with "git config --global" to set a default
hint: preference for all repositories. You can also pass --rebase, --no-rebase,
hint: or --ff-only on the command line to override the configured default per
hint: invocation.
fatal: Need to specify how to reconcile divergent branches.`;

function juntar(sh, io, raiz, r, h2, nome, { msg, noFf, ffOnly, verbo = 'merge' } = {}) {
  const h1 = headDe(r); if (!h1) { moverHead(r, h2); porNaPasta(sh, raiz, {}, arvDe(r, h2)); r.index = arvDe(r, h2); return 0; }
  if (ancestrais(r, h1).has(h2)) { io.sai('Already up to date.'); return 0; }
  const ff = ancestrais(r, h2).has(h1), alvo = arvDe(r, h2), e = estragaria(sh, raiz, r, alvo);
  if (!ff && ffOnly) { io.erro('hint: Diverging branches can\'t be fast-forwarded, you need to either:\nhint: \nhint: \tgit merge --no-ff\nhint: \nhint: or:\nhint: \nhint: \tgit rebase\nhint: \nhint: Disable this message with "git config advice.diverging false"\nfatal: Not possible to fast-forward, aborting.'); return 128; }
  if (ff && !noFf) io.sai(`Updating ${c7(h1)}..${c7(h2)}`);
  if (e.novos.length) { io.erro(`error: The following untracked working tree files would be overwritten by merge:\n${e.novos.map(p => '\t' + p).join('\n')}\nPlease move or remove them before you merge.\nAborting`); return 1; }
  if (ff && !noFf) {
    if (e.mexidos.length) { sobrescreve(io, e.mexidos, 'merge', 'Please commit your changes or stash them before you merge.\nAborting'); return 1; }
    const L = mudou(arvDe(r, h1), alvo); trocarArvore(sh, raiz, r, alvo); r.orig = h1; moverHead(r, h2); anotar(r, h2, `${verbo} ${nome}: Fast-forward`);
    io.sai('Fast-forward'); mostrarStat(io, L); criou(io, L); return 0;
  }
  const base = baseComum(r, h1, h2), m = mudancas(sh, raiz, r), sujo = mudou(arvDe(r, base), alvo).map(d => d.p), bate = [...new Set([...m.prep, ...m.naoPrep].map(x => x[1]))].filter(p => sujo.includes(p));
  if (bate.length) { sobrescreve(io, bate, 'merge', 'Please commit your changes or stash them before you merge.\nAborting'); io.erro('Merge with strategy ort failed.'); return 2; }
  const antes = arvDe(r, h1), locais = m.naoPrep.map(x => x[1]);
  const j = aplicar3Local(sh, io, raiz, r, arvDe(r, base), alvo, nome, locais); r.orig = h1;
  const texto = msg || (verbo === 'pull' ? nomePull(r, nome) : `Merge ${/^[^/]+\/.+/.test(nome) && r.rem[nome] ? 'remote-tracking branch' : r.tags[nome] ? 'tag' : r.branches[nome] ? 'branch' : 'commit'} '${nome}'${r.HEAD === 'main' || r.HEAD === 'master' ? '' : ` into ${r.HEAD}`}`);
  j.msgs.forEach(x => io.sai(x));
  if (j.conflitos.length) { r.merge = { outro: nome, hash: h2, conflitos: j.conflitos, teve: j.conflitos, msg: texto }; io.sai('Automatic merge failed; fix conflicts and then commit the result.'); return 1; }
  const h = criarCommit(r, { arvore: r.index, pais: [h1, h2], msg: texto, ...eu(sh) }); moverHead(r, h); anotar(r, h, `${verbo} ${nome}: Merge made by the 'ort' strategy.`);
  const L = mudou(antes, r.index); io.sai("Merge made by the 'ort' strategy."); mostrarStat(io, L); criou(io, L); return 0;
}
const nomePull = (r, nome) => { const [n, ...b] = nome.split('/'); return `Merge branch '${b.join('/')}' of ${String(r.remotos[n]).replace(/\.git$/, '')}${r.HEAD === 'main' || r.HEAD === 'master' ? '' : ` into ${r.HEAD}`}`; };
function aplicar3Local(sh, io, raiz, r, base, deles, nome, locais) { const guarda = locais.map(p => [p, sh.fs.get(raiz + '/' + p)]).map(([p, n]) => [p, n && { ...n }]); const j = aplicar3(sh, io, raiz, r, base, deles, nome); for (const [p, n] of guarda) if (n) sh.fs.set(raiz + '/' + p, n); else sh.fs.delete(raiz + '/' + p); return j; }
function rebasear(sh, io, raiz, r, onto) {
  const h1 = headDe(r); if (ancestrais(r, h1).has(onto)) { io.sai(`Current branch ${r.HEAD} is up to date.`); return 0; }
  const fila = ordenados(r, [h1], ancestrais(r, onto)).filter(h => r.commits[h].pais.length < 2).reverse(), b = r.HEAD;
  r.orig = h1; r.rebase = { feitos: [], fila, onto, branch: b, total: fila.length, orig: h1 };
  const de = arvDe(r, h1); porNaPasta(sh, raiz, de, arvDe(r, onto)); r.index = arvDe(r, onto); r.HEAD = '@' + onto;
  return seguirRebase(sh, io, raiz, r);
}
function seguirRebase(sh, io, raiz, r) {
  const R = r.rebase;
  while (R.fila.length) {
    const h = R.fila[0], c = r.commits[h], j = aplicar3(sh, io, raiz, r, arvDe(r, c.pais[0]), c.arvore, `${c7(h)} (${c.msg})`);
    if (j.conflitos.length) { j.msgs.forEach(x => io.sai(x)); r.merge = { outro: c.msg, hash: h, conflitos: j.conflitos, tipo: 'rebase' }; io.erro(`error: could not apply ${c7(h)}... ${c.msg}\nhint: Resolve all conflicts manually, mark them as resolved with\nhint: "git add/rm <conflicted_files>", then run "git rebase --continue".\nhint: You can instead skip this commit: run "git rebase --skip".\nhint: To abort and get back to the state before "git rebase", run "git rebase --abort".`); io.erro(`Could not apply ${c7(h)}... ${c.msg}`); return 1; }
    R.feitos.push(R.fila.shift()); if (!mudou(arvDe(r, headDe(r)), r.index).length) continue;
    const n = criarCommit(r, { arvore: r.index, pais: [headDe(r)], msg: c.corpo, autor: c.autor, email: c.email, data: c.data, committer: eu(sh) }); r.HEAD = '@' + n;
  }
  const h = headDe(r); r.HEAD = R.branch; r.branches[R.branch] = h; r.rebase = null; r.merge = null; anotar(r, h, `rebase (finish): returning to refs/heads/${R.branch}`);
  io.erro(`Successfully rebased and updated refs/heads/${R.branch}.`); return 0;
}
function intervalo(r, t) { // A..B, A...B ou um só
  const m = /^(.*?)(\.\.\.?)(.*)$/.exec(t); if (!m) { const h = resolver(r, t); return h ? { em: [h], fora: [] } : null; }
  const a = resolver(r, m[1] || 'HEAD'), b = resolver(r, m[3] || 'HEAD'); if (!a || !b) return null;
  return m[2] === '..' ? { em: [b], fora: [a], a, b } : { em: [a, b], fora: [baseComum(r, a, b)], a: baseComum(r, a, b), b };
}
const desconhecido = (io, t) => io.erro(`fatal: ambiguous argument '${t}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'`, 128);
// separa revisões e caminhos do fim da linha
function separar(sh, raiz, r, a, io) {
  const k = a.indexOf('--'), revs = [], cam = k >= 0 ? a.slice(k + 1) : [];
  for (const x of k >= 0 ? a.slice(0, k) : a) { if ((k >= 0 || !cam.length) && intervalo(r, x)) revs.push(x); else if (k < 0 && (sh.existe(x) || rel(sh, raiz, x) in r.index)) cam.push(x); else { desconhecido(io, x); return null; } }
  const pres = cam.map(x => rel(sh, raiz, x)); return { revs, cam, filtro: pres.length ? p => pres.some(q => casa(q)(p)) : () => true };
}
function mostrarCommit(io, r, h, o, filtro) {
  const c = r.commits[h], rot = io.tty || o.D ? rotulos(r, h) : '';
  if (o.f) { io.sai(o.f.replace(/%(an|ae|ad|as|ar|h|H|s|d|b|cd|n|%)/g, (_, k) => ({ an: c.autor, ae: c.email, ad: dataG(c.data), as: formatarData(c.data, '%F'), cd: dataG(c.dataC), ar: 'recently', h: c7(h), H: h, s: c.msg, d: rot, b: c.corpo.split('\n').slice(2).join('\n'), n: '\n', '%': '%' })[k])); } else if (o.O) io.sai(`${c7(h)}${rot} ${c.msg}`, 'git'); else {
    io.sai(`commit ${h}${rot}`, 'git'); if (c.pais.length > 1) io.sai(`Merge: ${c.pais.map(c7).join(' ')}`); io.sai(`Author: ${quem(c)}`); io.sai(`Date:   ${dataG(c.data)}`); io.sai(''); linhasDe(c.corpo).forEach(l => io.sai('    ' + l.replace(/\t/g, (_, i) => ' '.repeat(8 - i % 8))));
  }
  if (o.cc && c.pais.length === 2) { const [x, y] = c.pais.map(q => r.commits[q].arvore), L = Object.keys(c.arvore).filter(p => x[p] && y[p] && !igual(x[p], c.arvore[p]) && !igual(y[p], c.arvore[p])); io.sai(''); for (const p of L.sort(porByte)) mostrarCC(io, p, x[p].c, y[p].c, c.arvore[p].c, c7(hashBlob(c.arvore[p].c))); }
  if ((o.p || o.S || o.N) && c.pais.length < 2) { const L = mudou(arvDe(r, c.pais[0]), c.arvore).filter(d => filtro(d.p) && (!o.T || passaTipo(o.T, d.t))); if (L.length) { if (!o.O || o.S) o.O || io.sai(''); if (o.S) mostrarStat(io, L); else if (o.N) L.forEach(d => io.sai(o.N === 's' ? `${d.t}\t${d.p}` : d.p)); else mostrarDiff(io, L); } }
}
function topologica(r, hs) { // como o --graph: um ramo inteiro de cada vez
  const em = new Set(hs), grau = {}; for (const h of hs) for (const p of r.commits[h].pais) if (em.has(p)) grau[p] = (grau[p] || 0) + 1;
  const pilha = hs.filter(h => !grau[h]).reverse(), out = [];
  while (pilha.length) { const h = pilha.pop(); out.push(h); for (const p of r.commits[h].pais) if (em.has(p) && !--grau[p]) pilha.push(p); }
  return out;
}
function grafoLog(io, r, hs, o) { // o desenho do git log --graph
  let cols = []; const em = new Set(hs);
  for (const h of topologica(r, hs)) {
    let k = cols.indexOf(h); if (k < 0) { cols.push(h); k = cols.length - 1; }
    const c = r.commits[h], pais = c.pais.filter(p => em.has(p)), merge = pais.length > 1, buf = [];
    const barra = t => cols.map((_, i) => i === k ? t : '|').join(' ') + ' ' + (merge ? '  ' : '');
    const pre = barra('*'), cont = pre.replace('*', pais.length || cols.length > 1 ? '|' : ' ');
    mostrarCommit({ ...io, tty: io.tty, sai: x => buf.push(...x.split('\n')) }, r, h, o, () => true);
    if (!o.O && !o.f) buf.push('');
    const depois = [];
    if (merge) { const n = pais[1], ja = cols.indexOf(n); depois.push(cols.map((_, i) => i === k ? '|\\' : i > k ? '\\' : '|').join(' ').padEnd(2 * cols.length + 2)); cols.splice(k, 1, pais[0], n); if (ja >= 0 && ja !== k) { /* o ramo já tinha uma coluna */ } } else if (pais.length) cols[k] = pais[0]; else cols.splice(k, 1);
    const larg = 2 * cols.length;
    for (let j = cols.length - 1; j > 0; j--) { const i = cols.indexOf(cols[j]); if (i < j) { depois.push((cols.slice(0, j).map((_, q) => q === j - 1 ? '|/' : q >= i && i < j - 1 ? '|_' : '| ').join('') + cols.slice(j + 1).map(() => ' /').join('')).replace(/_\|\/$/, '_|/').padEnd(larg)); cols.splice(j, 1); } }
    buf.forEach((x, i) => { if (i === 0) io.sai(pre + x, 'git'); else if (i === 1 && merge) { io.sai(depois.shift() + x); } else io.sai((merge && i > 1 ? cols.map(() => '|').join(' ') + ' ' : cont) + x); });
    depois.forEach(x => io.sai(x, 'git'));
  }
}

const h1_ = headDe;
const passaTipo = (f, t) => f.toUpperCase() === f ? f.includes(t) : !f.toUpperCase().includes(t);
const G = {
  status(a, io, raiz, r) {
    const { o } = opcoes(a, 'sbu', { short: 's', porcelain: 's', branch: 'b', ignored: 'I' }.s ? { short: 's', porcelain: 's', branch: 'b' } : {});
    if (!o.s) { status(this, io, raiz, r); return 0; }
    const m = mudancas(this, raiz, r), X = {}; if (o.b) { const t = rastreio(r); io.sai(`## ${r.HEAD}${t ? `...${t.u}${t.frente || t.atras ? ` [${[t.frente && `ahead ${t.frente}`, t.atras && `behind ${t.atras}`].filter(Boolean).join(', ')}]` : ''}` : ''}`); }
    const l = { modified: 'M', 'new file': 'A', deleted: 'D', renamed: 'R' }; for (const [k, p, de] of m.prep) X[p] = [l[k], ' ', de]; for (const [k, p] of m.naoPrep) (X[p] ??= [' ', ' '])[1] = l[k]; for (const p of r.merge?.conflitos || []) X[p] = [arvDe(r, h1_(r))[p] ? 'U' : 'D', r.commits[r.merge.hash] && !r.commits[r.merge.hash].arvore[p] ? 'D' : 'U'];
    for (const p of Object.keys(X).sort(porByte)) io.sai(`${X[p][0]}${X[p][1]} ${X[p][2] ? X[p][2] + ' -> ' : ''}${daqui(this, raiz, p)}`); m.novos.forEach(p => io.sai(`?? ${daqui(this, raiz, p)}`));
  },
  add(a, io, raiz, r) {
    const { o, r: alvos } = opcoes(a, 'Aufvn', { all: 'A', update: 'u', force: 'f' });
    if (!alvos.length && !o.A && !o.u) { io.erro('Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?\nhint: Turn this message off by running\nhint: "git config advice.addEmptyPathspec false"'); return 0; }
    const { arv, ig } = trabalho(this, raiz), ign = []; let c = 0; const sel = [];
    for (const x of alvos.length ? alvos : [raiz]) {
      const pre = rel(this, raiz, x); if (pre == null) return io.erro(`fatal: ${x}: '${x}' is outside repository at '${raiz}'`, 128);
      const L = [...new Set([...Object.keys(arv), ...Object.keys(r.index), ...(r.merge?.conflitos || [])])].filter(casa(pre)), ok = L.filter(p => p in r.index || !arv[p]?.ig || o.f || r.merge?.conflitos.includes(p));
      if (!L.length && !this.existe(x)) return io.erro(`fatal: pathspec '${x}' did not match any files`, 128);
      if (!ok.length && L.length && pre !== '') { ign.push(pre.split('/').reduce((s, p) => s.achou ? s : (s.p = s.p ? s.p + '/' + p : p, s.achou = !!ig(s.p, this.fs.get(raiz + '/' + s.p)?.tipo === 'd'), s), { p: '' }).p); continue; }
      sel.push(...ok);
    }
    if (ign.length) { io.erro(`The following paths are ignored by one of your .gitignore files:\n${ign.join('\n')}\nhint: Use -f if you really want to add them.\nhint: Turn this message off by running\nhint: "git config advice.addIgnoredFile false"`); c = 1; }
    for (const p of sel) { if (o.u && !(p in r.index)) continue; if (arv[p] && !this.pode(this.fs.get(raiz + '/' + p), 'r')) return io.erro(`error: open("${p}"): Permission denied\nerror: unable to index file '${p}'\nfatal: adding files failed`, 128); if (arv[p]) r.index[p] = { c: arv[p].c, x: arv[p].x }; else delete r.index[p]; if (r.merge) r.merge.conflitos = r.merge.conflitos.filter(q => q !== p); }
    return c;
  },
  commit(a, io, raiz, r) {
    const { o } = opcoes(a, 'm:aqvn', { message: 'm', all: 'a', quiet: 'q', amend: 'E', 'no-edit': 'N', 'allow-empty': 'P', 'no-verify': 'n' });
    const h0 = headDe(r), c0 = h0 && r.commits[h0];
    if (o.a) { const { arv } = trabalho(this, raiz); for (const p of [...Object.keys(r.index), ...(r.merge?.conflitos || [])]) if (arv[p]) r.index[p] = { c: arv[p].c, x: arv[p].x }; else delete r.index[p]; if (r.merge) r.merge.conflitos = []; }
    if (r.merge?.conflitos.length) { r.merge.conflitos.forEach(p => io.sai(`U\t${p}`)); return io.erro('error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add/rm <file>\'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.', 128); }
    let msg = (o['*'] || []).filter(x => x[0] === 'm').map(x => x[1]).join('\n\n');
    if (o.E && !h0) return io.erro('fatal: You have nothing to amend.', 128);
    const base = o.E ? arvDe(r, c0.pais[0]) : arvDe(r, h0);
    if (!r.merge && !o.P && !o.E && !mudou(base, r.index).length) { status(this, io, raiz, r); return 1; }
    if (o.m != null && !msg.trim()) return io.erro('Aborting commit due to empty commit message.');
    if (!msg) { msg = o.E ? c0.corpo : r.merge?.msg ? r.merge.msg + (o.N && r.merge.teve ? `\n\n# Conflicts:\n${r.merge.teve.map(p => '#\t' + p).join('\n')}` : '') : ''; if (!msg) return io.erro('error: the lab needs a message: git commit -m "what changed"'); if (!o.N) this.nota('(git would open an editor with the message; the lab keeps the suggested one)'); }
    const saida = o.q ? { ...io, sai() {}, erro: io.erro, nota: io.nota } : io; // -q: o commit entra calado
    if (o.E) { const autor = { autor: c0.autor, email: c0.email, data: c0.data }; fazerCommit(this, saida, r, { msg, pais: c0.pais, autor, extra: { amend: true, log: `commit (amend): ${msg.split('\n')[0]}` }, mostrarData: true }); return 0; }
    fazerCommit(this, saida, r, { msg, pais: [h0, r.merge && !r.merge.tipo ? r.merge.hash : null].filter(Boolean), extra: r.merge && !r.merge.tipo ? { log: `commit (merge): ${msg.split('\n')[0]}` } : {} });
  },
  log(a, io, raiz, r) {
    const k = a.indexOf('--'), curto = (k < 0 ? a : a.slice(0, k)).flatMap(x => /^-\d+$/.test(x) ? ['-n', x.slice(1)] : [x]).concat(k < 0 ? [] : a.slice(k));
    const { o, r: resto } = opcoes(curto.map(x => x === '--' ? '\0--' : x === '-g' ? '--walk-reflogs' : x), 'pn:S:G:', { oneline: 'O', graph: 'g', all: 'T', patch: 'p', stat: 'S_', decorate: 'D', reverse: 'V', author: 'A:', 'name-only': 'N1', 'name-status': 'N2', format: 'F:', pretty: 'F:', grep: 'R:', follow: 'w', 'no-merges': 'M', 'diff-filter': 'E:', 'walk-reflogs': 'W' }); if (o.W) { return G.reflog.call(this, [], io, raiz, r) || 0; }
    const val = n => curto.find(x => x.startsWith(`--${n}=`))?.slice(n.length + 3);
    const h0 = headDe(r); if (!h0) return io.erro(`fatal: your current branch '${r.HEAD}' does not have any commits yet`, 128);
    const s = separar(this, raiz, r, resto.map(x => x === '\0--' ? '--' : x), io); if (!s) return 128;
    const inter = s.revs.map(x => intervalo(r, x)); let hs = ordenados(r, o.T ? [h0, ...Object.values(r.branches), ...Object.values(r.rem), ...Object.values(r.tags).map(t => t.h)] : inter.length ? inter.flatMap(i => i.em) : [h0], new Set(inter.flatMap(i => i.fora).flatMap(h => [...ancestrais(r, h)])));
    if (s.cam.length) hs = hs.filter(h => mudou(arvDe(r, r.commits[h].pais[0]), r.commits[h].arvore).some(d => s.filtro(d.p)) && r.commits[h].pais.length < 2);
    if (o.S) hs = hs.filter(h => r.commits[h].pais.length < 2 && mudou(arvDe(r, r.commits[h].pais[0]), r.commits[h].arvore).some(d => (d.a?.c.split(o.S).length || 1) !== (d.b?.c.split(o.S).length || 1)));
    if (o.G) { const re = regexPosix(o.G); hs = hs.filter(h => mudou(arvDe(r, r.commits[h].pais[0]), r.commits[h].arvore).some(d => diferenca(linhasDe(d.a?.c ?? ''), linhasDe(d.b?.c ?? '')).some(l => l[0] !== ' ' && re.test(l[1])))); }
    const filtra = val('diff-filter'); if (filtra) hs = hs.filter(h => (/[A-Z]/.test(filtra) || o.p || o.S_ || o.N1 || o.N2) && r.commits[h].pais.length < 2 && mudou(arvDe(r, r.commits[h].pais[0]), r.commits[h].arvore).some(d => s.filtro(d.p) && passaTipo(filtra, d.t))); if (val('author')) hs = hs.filter(h => quem(r.commits[h]).includes(val('author'))); if (val('grep')) hs = hs.filter(h => regexPosix(val('grep')).test(r.commits[h].corpo)); if (o.M) hs = hs.filter(h => r.commits[h].pais.length < 2);
    if (o.n) hs = hs.slice(0, Number(o.n)); if (o.V) hs.reverse();
    const f = val('format') ?? val('pretty'), op = { O: o.O || f === 'oneline', D: o.D, p: o.p, S: o.S_, N: o.N2 ? 's' : o.N1 ? 'n' : null, T: filtra, f: f && !/^(oneline|medium|short|full)$/.test(f) ? f.replace(/^t?format:/, '') : null };
    if (o.g) { grafoLog(io, r, hs, op); return 0; }
    hs.forEach((h, i) => { if (i && !op.O && !op.f) io.sai(''); mostrarCommit(io, r, h, op, s.filtro); });
  },
  show(a, io, raiz, r) {
    const k = a.indexOf('--'), cam = k < 0 ? [] : a.slice(k + 1).map(x => rel(this, raiz, x)), { o, r: x } = opcoes(k < 0 ? a : a.slice(0, k), 's', { stat: 'S', oneline: 'O', 'name-only': 'N' });
    for (const t of x.length ? x : ['HEAD']) {
      const m = /^([^:]*):(.+)$/.exec(t); if (m) { const h = resolver(r, m[1]), e = h && r.commits[h].arvore[m[2].replace(/^\.\//, '')]; if (!e) return io.erro(`fatal: path '${m[2]}' ${this.existe(raiz + '/' + m[2]) ? 'exists on disk, but not in' : 'does not exist in'} '${m[1]}'`, 128); io.cru(e.c); continue; }
      const h = resolver(r, t); if (!h) return desconhecido(io, t);
      if (r.tags[t]?.msg) { const g = r.tags[t]; io.sai(`tag ${t}`, 'git'); io.sai(`Tagger: ${g.autor}`); io.sai(`Date:   ${dataG(g.data)}\n\n${g.msg}\n`); }
      mostrarCommit(io, r, h, { p: !o.S && !o.N && !o.s, cc: !o.S && !o.N && !o.s, S: o.S, O: o.O, N: o.N && 'n' }, p => !cam.length || cam.some(q => casa(q)(p)));
    }
  },
  diff(a, io, raiz, r) {
    const k = a.indexOf('--'); const { o, r: resto } = opcoes((k < 0 ? a : a.slice(0, k)), 'wb', { staged: 's', cached: 's', stat: 'S', 'name-only': 'N', 'name-status': 'V', quiet: 'q', 'exit-code': 'q', check: 'C' });
    const s = separar(this, raiz, r, k < 0 ? resto : [...resto, ...a.slice(k)], io); if (!s) return 128;
    let A, B; const T = () => Object.fromEntries(Object.entries(trabalho(this, raiz).arv).map(([p, e]) => [p, { c: e.c, x: e.x }])), sob = X => { const t = T(); return Object.fromEntries(Object.keys(X).filter(p => t[p]).map(p => [p, t[p]])); };
    if (s.revs.length === 2) { A = arvDe(r, resolver(r, s.revs[0])); B = arvDe(r, resolver(r, s.revs[1])); } else if (s.revs.length === 1) { const i = intervalo(r, s.revs[0]); if (i.a) { A = arvDe(r, i.a); B = arvDe(r, i.b); } else { A = arvDe(r, i.em[0]); B = o.s ? r.index : sob({ ...A, ...r.index }); } } else if (o.s) { A = arvDe(r, headDe(r)); B = r.index; } else { A = r.index; B = sob(r.index); }
    const conf = s.revs.length || o.s ? [] : (r.merge?.conflitos || []); const L = mudou(A, B).filter(d => s.filtro(d.p) && !conf.includes(d.p));
    if (o.N) L.forEach(d => io.sai(d.p)); else if (o.V) L.forEach(d => io.sai(`${d.t === 'R' ? 'R100' : d.t}\t${d.de ? d.de + '\t' : ''}${d.p}`)); else if (o.S) mostrarStat(io, L); else if (!(o.q && a.includes('--quiet'))) {
      for (const p of conf.filter(s.filtro)) mostrarCC(io, p, r.index[p]?.c ?? '', r.commits[r.merge.hash]?.arvore[p]?.c ?? '', T()[p]?.c ?? '', '0000000');
      mostrarDiff(io, L);
    }
    return o.q && L.length ? 1 : 0;
  },
  branch(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'adDrvmu:M', { all: 'a', delete: 'd', remotes: 'r', 'show-current': 'C', 'set-upstream-to': 'u', merged: 'g', list: 'l' }), h = headDe(r);
    if (o.C) { if (r.HEAD[0] !== '@') io.sai(r.HEAD); return 0; }
    if (o.u) { if (!r.rem[o.u]) return io.erro(`fatal: the requested upstream branch '${o.u}' does not exist`, 128); r.ups[r.HEAD] = o.u; io.sai(`branch '${x[0] || r.HEAD}' set up to track '${o.u}'.`); return 0; }
    if (o.d || o.D) { let c = 0; for (const b of x) { if (o.r) { delete r.rem[b]; io.sai(`Deleted remote-tracking branch ${b}.`); continue; } if (!(b in r.branches)) { c = io.erro(`error: branch '${b}' not found`); continue; } if (b === r.HEAD) { c = io.erro(`error: cannot delete branch '${b}' used by worktree at '${raiz}'`); continue; } const juntada = ancestrais(r, (r.ups[b] && r.rem[r.ups[b]]) || h).has(r.branches[b]) || ancestrais(r, h).has(r.branches[b]); if (o.d && !juntada) { c = io.erro(`error: the branch '${b}' is not fully merged.\nhint: If you are sure you want to delete it, run 'git branch -D ${b}'\nhint: Disable this message with "git config advice.forceDeleteBranch false"`); continue; } io.sai(`Deleted branch ${b} (was ${c7(r.branches[b])}).`); delete r.branches[b]; delete r.ups[b]; } return c; }
    if (o.m || o.M) { const [de, para] = x.length > 1 ? x : [r.HEAD, x[0]]; r.branches[para] = r.branches[de]; delete r.branches[de]; if (r.ups[de]) { r.ups[para] = r.ups[de]; delete r.ups[de]; } if (r.HEAD === de) r.HEAD = para; return 0; }
    if (x.length) { if (x[0] in r.branches) return io.erro(`fatal: a branch named '${x[0]}' already exists`, 128); const d = resolver(r, x[1] || 'HEAD'); if (!d) return io.erro(`fatal: not a valid object name: '${x[1] || r.HEAD}'`, 128); if (/[\s~^:?*[\\]|\.\.|^-|\/$/.test(x[0])) return io.erro(`fatal: '${x[0]}' is not a valid branch name`, 128); r.branches[x[0]] = d; return 0; }
    const vv = a.join('').includes('vv'), ls = []; if (r.HEAD[0] === '@') ls.push(['* ', `(HEAD detached at ${c7(h)})`, h]);
    if (!o.r) for (const b of Object.keys(r.branches).sort(porByte)) if (r.branches[b] && (!o.g || ancestrais(r, h).has(r.branches[b]))) ls.push([b === r.HEAD ? '* ' : '  ', b, r.branches[b]]);
    if (o.a || o.r) for (const b of Object.keys(r.rem).sort(porByte)) { const [n, ...z] = b.split('/'); if (r.remHead?.[n] === z.join('/')) ls.push(['  ', `${o.a ? 'remotes/' : ''}${n}/HEAD`, null, b]); ls.push(['  ', (o.a ? 'remotes/' : '') + b, r.rem[b]]); }
    const w = Math.max(0, ...ls.map(l => l[1].length));
    for (const [m, n, c, al] of ls) { if (al) { io.sai(`${m}${o.v ? n.padEnd(w) : n} -> ${al}`); continue; } const t = r.branches[n] && rastreio(r, n), e = t && [t.frente && `ahead ${t.frente}`, t.atras && `behind ${t.atras}`].filter(Boolean).join(', '); io.sai(m + (o.v ? `${n.padEnd(w)} ${c7(c)} ${t && (vv || e) ? `[${vv ? t.u + (e ? ': ' : '') : ''}${e}] ` : ''}${r.commits[c].msg}` : n), m === '* ' ? 'ok' : ''); }
  },
  switch(a, io, raiz, r) {
    const { o, r: x } = opcoes(a.map(y => y === '-' ? '\0-' : y), 'cC', { create: 'c', detach: 'd' }); let alvo = x[0] === '\0-' ? r.anterior : x[0];
    if (!alvo) return io.erro('fatal: missing branch or commit argument', 128);
    if (o.c && x[1] && r.merge?.tipo) return io.erro(`fatal: cannot switch branch while ${r.merge.tipo === 'revert' ? 'reverting' : 'cherry-picking'}\nConsider "git ${r.merge.tipo} --quit" or "git worktree add".`, 128);
    if (o.c || o.C) { if (alvo in r.branches && !o.C) return io.erro(`fatal: a branch named '${alvo}' already exists`, 128); const d = resolver(r, x[1] || 'HEAD'); if (x[1] && !d) return io.erro(`fatal: invalid reference: ${x[1]}`, 128); if (x[1] && r.rem[x[1]]) { r.ups[alvo] = x[1]; } if (!d) { r.HEAD = alvo; io.erro(`Switched to a new branch '${alvo}'`); return 0; } if (x[1]) { const c = this.trocar_(io, raiz, r, d); if (c) return c; } r.branches[alvo] = d; r.anterior = r.HEAD; r.HEAD = alvo; if (r.ups[alvo] && x[1]) io.sai(`branch '${alvo}' set up to track '${x[1]}'.`); io.erro(`Switched to a new branch '${alvo}'`); anotar(r, d, `checkout: moving from ${r.anterior} to ${alvo}`); return 0; }
    if (r.merge && (!r.merge.tipo || r.merge.tipo === 'revert' || r.merge.tipo === 'cherry-pick')) { const n = r.merge.tipo || 'merge'; return io.erro(`fatal: cannot switch branch while ${{ merge: 'merging', revert: 'reverting', 'cherry-pick': 'cherry-picking' }[n]}\nConsider "git ${n} --quit" or "git worktree add".`, 128); }
    if (r.merge?.conflitos.length) return io.erro(r.merge.conflitos.length ? `${r.merge.conflitos.map(p => `${p}: needs merge`).join('\n')}\nerror: you need to resolve your current index first` : 'fatal: cannot switch branch while merging\nConsider "git merge --quit" or "git worktree add".', r.merge.conflitos.length ? 1 : 128);
    if (o.d) { const h = resolver(r, alvo); if (!h) return io.erro(`fatal: invalid reference: ${alvo}`, 128); const c = this.trocar_(io, raiz, r, h); if (c) return c; r.anterior = r.HEAD; r.HEAD = '@' + h; io.erro(`HEAD is now at ${c7(h)} ${r.commits[h].msg}`); return 0; }
    if (!(alvo in r.branches)) { const rs = Object.keys(r.rem).filter(k => k.slice(k.indexOf('/') + 1) === alvo); if (rs.length === 1) { const c = this.trocar_(io, raiz, r, r.rem[rs[0]]); if (c) return c; r.branches[alvo] = r.rem[rs[0]]; r.ups[alvo] = rs[0]; r.anterior = r.HEAD; r.HEAD = alvo; io.sai(`branch '${alvo}' set up to track '${rs[0]}'.`); io.erro(`Switched to a new branch '${alvo}'`); return 0; } if (resolver(r, alvo)) return io.erro(`fatal: a branch is expected, got ${r.tags[alvo] ? 'tag' : 'commit'} '${alvo}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`, 128); return io.erro(`fatal: invalid reference: ${alvo}`, 128); }
    if (alvo === r.HEAD) { const m = mudancas(this, raiz, r); for (const [k, p] of [...new Map([...m.prep, ...m.naoPrep].map(y => [y[1], y])).values()].sort((y, z) => porByte(y[1], z[1]))) io.sai(`${k === 'deleted' ? 'D' : k === 'new file' ? 'A' : 'M'}\t${p}`); r.anterior = alvo; anotar(r, headDe(r), `checkout: moving from ${alvo} to ${alvo}`); io.erro(`Already on '${alvo}'`); textoRastreio(r).forEach(l => io.sai(l)); return 0; }
    const c = this.trocar_(io, raiz, r, r.branches[alvo]); if (c) return c; if (r.HEAD[0] === '@') { const x0 = headDe(r); io.erro(`Previous HEAD position was ${c7(x0)} ${r.commits[x0].msg}`); }
    r.anterior = r.HEAD; r.HEAD = alvo; anotar(r, headDe(r), `checkout: moving from ${r.anterior} to ${alvo}`); io.erro(`Switched to branch '${alvo}'`); textoRastreio(r).forEach(l => io.sai(l));
  },
  checkout(a, io, raiz, r) {
    const lado = a.find(x => x === '--ours' || x === '--theirs'), n = q => `${q} path${q === 1 ? '' : 's'}`;
    if (lado) { const fs = a.filter(x => x !== lado && x !== '--'), c = G.restore.call(this, [lado, ...fs], io, raiz, r); if (!c) io.erro(`Updated ${n(fs.length)} from the index`); return c; }
    if (a[0] === '-b') return G.switch.call(this, ['-c', ...a.slice(1)], io, raiz, r);
    const k = a.indexOf('--'); if (k >= 0 || (a[0] && !(a[0] in r.branches) && !resolver(r, a[0]) && a[0] !== '-' && Object.keys(r.index).some(casa(rel(this, raiz, a[0]))))) { const fs = k >= 0 ? a.slice(k + 1) : a, rv = k > 0 ? a[0] : null; const t0 = trabalho(this, raiz).arv, fnt = rv ? arvDe(r, resolver(r, rv)) : r.index, qt = Object.keys(fnt).filter(p => fs.some(f => casa(rel(this, raiz, f))(p)) && !igual(t0[p] && { c: t0[p].c, x: t0[p].x }, fnt[p])).length; const c = G.restore.call(this, rv ? ['--source=' + rv, '--staged', '--worktree', ...fs] : fs, io, raiz, r); if (!c && !(k >= 0)) io.erro(`Updated ${n(qt)} from ${rv ? c7(hashArvore(arvDe(r, resolver(r, rv)))) : 'the index'}`); return c; }
    if (a.length > 1 && resolver(r, a[0])) { const t0 = trabalho(this, raiz).arv, h = resolver(r, a[0]), fnt = arvDe(r, h), qt = Object.keys(fnt).filter(p => a.slice(1).some(f => casa(rel(this, raiz, f))(p)) && t0[p]?.c !== fnt[p].c).length, c = G.restore.call(this, ['--source=' + a[0], '--staged', '--worktree', ...a.slice(1)], io, raiz, r); if (!c) io.erro(`Updated ${n(qt)} from ${c7(hashArvore(fnt))}`); return c; }
    if (a[0] in r.branches || a[0] === '-' || Object.keys(r.rem).some(q => q.slice(q.indexOf('/') + 1) === a[0])) return G.switch.call(this, a, io, raiz, r);
    const h = resolver(r, a[0] || ''); if (!h) return io.erro(`error: pathspec '${a[0]}' did not match any file(s) known to git`);
    const c = this.trocar_(io, raiz, r, h); if (c) return c; r.anterior = r.HEAD; r.HEAD = '@' + h; io.erro(`Note: switching to '${a[0]}'.\n\nYou are in 'detached HEAD' state. You can look around, make experimental\nchanges and commit them, and you can discard any commits you make in this\nstate without impacting any branches by switching back to a branch.\n\nIf you want to create a new branch to retain commits you create, you may\ndo so (now or later) by using -c with the switch command. Example:\n\n  git switch -c <new-branch-name>\n\nOr undo this operation with:\n\n  git switch -\n\nTurn off this advice by setting config variable advice.detachedHead to false\n\nHEAD is now at ${c7(h)} ${r.commits[h].msg}`);
  },
  restore(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'Ss:W', { staged: 'S', source: 's', worktree: 'W', ours: 'O', theirs: 'T' });
    if (!x.length) return io.erro('fatal: you must specify path(s) to restore', 128);
    const h = o.s ? resolver(r, o.s) : headDe(r); if (o.s && !h) return io.erro(`fatal: could not resolve ${o.s}`, 128);
    const fonte = o.s || o.S ? arvDe(r, h) : r.index, conf = r.merge?.conflitos || [];
    for (const f of x) {
      const pre = rel(this, raiz, f), L = [...new Set([...Object.keys(fonte), ...Object.keys(r.index)])].filter(casa(pre)); if (!L.length) return io.erro(`error: pathspec '${f}' did not match any file(s) known to git`);
      for (const p of L) {
        if (conf.includes(p) && !o.S && !o.s) { if (o.O || o.T) { const e = o.O ? arvDe(r, headDe(r))[p] : r.commits[r.merge.hash].arvore[p]; porNaPasta(this, raiz, {}, { [p]: e }); continue; } return io.erro(`error: path '${p}' is unmerged`); }
        if (o.S) { if (fonte[p]) r.index[p] = fonte[p]; else delete r.index[p]; if (r.merge) r.merge.conflitos = conf.filter(q => q !== p); }
        if (!o.S || o.W) porNaPasta(this, raiz, fonte[p] ? {} : { [p]: { c: '' } }, fonte[p] ? { [p]: fonte[p] } : {});
      }
    }
  },
  reset(a, io, raiz, r) {
    if (a.some(y => y === '-q' || y === '--quiet')) io = { ...io, sai() {} };
    const { o, r: x } = opcoes(a, 'q', { quiet: 'q', soft: 's', mixed: 'm', hard: 'h', keep: 'k' }), ultimo = x[0] && resolver(r, x[0]) && !this.existe(x[0]);
    const h = resolver(r, ultimo ? x[0] : 'HEAD'), arqs = ultimo ? x.slice(1) : x.filter(y => y !== '--');
    if (arqs.length) { const arv = arvDe(r, h); for (const f of arqs) { const pre = rel(this, raiz, f), L = [...new Set([...Object.keys(arv), ...Object.keys(r.index)])].filter(casa(pre)); if (!L.length) return desconhecido(io, f); for (const p of L) if (arv[p]) r.index[p] = arv[p]; else delete r.index[p]; } const m = mudancas(this, raiz, r).naoPrep; if (m.length) { io.sai('Unstaged changes after reset:'); m.forEach(([k, p]) => io.sai(`${k === 'deleted' ? 'D' : 'M'}\t${p}`)); } return 0; }
    if (!h) { r.index = {}; return 0; } const alvo = arvDe(r, h); r.orig = headDe(r);
    if (o.h) { porNaPasta(this, raiz, Object.fromEntries(Object.entries({ ...arvDe(r, headDe(r)), ...r.index }).map(([p]) => [p, { c: '\0' }])), alvo); r.index = alvo; r.merge = null; r.rebase = null; } else if (!o.s) { r.index = alvo; r.merge = null; }
    moverHead(r, h); anotar(r, h, `reset: moving to ${ultimo ? x[0] : 'HEAD'}`);
    if (o.h) io.sai(`HEAD is now at ${c7(h)} ${r.commits[h].msg}`); else if (!o.s) { const m = mudancas(this, raiz, r).naoPrep; if (m.length) { io.sai('Unstaged changes after reset:'); m.forEach(([k, p]) => io.sai(`${k === 'deleted' ? 'D' : 'M'}\t${p}`)); } }
  },
  revert(a, io, raiz, r) { return inverter(this, io, raiz, r, a, true); }, 'cherry-pick'(a, io, raiz, r) { return inverter(this, io, raiz, r, a, false); },
  merge(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'm:', { abort: 'A', 'no-ff': 'n', 'ff-only': 'f', continue: 'c', 'no-edit': 'e', message: 'm', squash: 'Q' }); if (o.Q) throw new SemOpcao('--squash');
    if (o.A) { if (!r.merge || r.merge.tipo) return io.erro('fatal: There is no merge to abort (MERGE_HEAD missing).', 128); G.reset.call(this, ['--hard'], { ...io, sai() {} }, raiz, r); return 0; }
    if (o.c) return G.commit.call(this, [], io, raiz, r);
    if (r.merge) return io.erro(r.merge.conflitos.length ? 'error: Merging is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add/rm <file>\'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.' : 'fatal: You have not concluded your merge (MERGE_HEAD exists).\nPlease, commit your changes before you merge.', 128);
    const n = x[0] || r.ups[r.HEAD]; if (!n) return io.erro('fatal: No remote for the current branch.', 128); const h = resolver(r, n); if (!h) return io.erro(`merge: ${n} - not something we can merge`);
    return juntar(this, io, raiz, r, h, n, { msg: o.m, noFf: o.n, ffOnly: o.f });
  },
  rebase(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'i', { continue: 'c', abort: 'A', skip: 's' }); if (o.i) throw new SemOpcao('-i');
    if ((o.c || o.A || o.s) && !r.rebase) return io.erro('fatal: No rebase in progress?', 128);
    if (o.A) { const R = r.rebase; r.HEAD = R.branch; porNaPasta(this, raiz, Object.fromEntries(Object.keys({ ...r.index, ...trabalho(this, raiz).arv }).filter(p => p in r.index).map(p => [p, { c: '\0' }])), arvDe(r, R.orig)); r.index = arvDe(r, R.orig); r.rebase = r.merge = null; return 0; }
    if (o.c) { if (r.merge?.conflitos.length) return io.erro(`${r.merge.conflitos.map(p => `${p}: needs merge`).join('\n')}\nYou must edit all merge conflicts and then\nmark them as resolved using git add`); const h = r.rebase.fila.shift(), c = r.commits[h]; r.rebase.feitos.push(h); if (mudou(arvDe(r, headDe(r)), r.index).length) { const n = criarCommit(r, { arvore: r.index, pais: [headDe(r)], msg: c.corpo, autor: c.autor, email: c.email, data: c.data, committer: eu(this) }); io.sai(`[detached HEAD ${c7(n)}] ${c.msg}`); io.sai(resumo(mudou(arvDe(r, headDe(r)), r.index))); r.HEAD = '@' + n; } r.merge = null; return seguirRebase(this, io, raiz, r); }
    if (o.s) { r.rebase.fila.shift(); r.merge = null; const t = arvDe(r, headDe(r)); porNaPasta(this, raiz, Object.fromEntries(Object.keys(t).map(p => [p, { c: '\0' }])), t); r.index = t; return seguirRebase(this, io, raiz, r); }
    const m = mudancas(this, raiz, r); if (m.prep.length || m.naoPrep.length) return io.erro(`error: cannot rebase: You have unstaged changes.\nerror: Please commit or stash them.`);
    const n = x[0] || r.ups[r.HEAD], h = n && resolver(r, n); if (!h) return io.erro(`fatal: invalid upstream '${n || ''}'`, 128); return rebasear(this, io, raiz, r, h);
  },
  stash(a, io, raiz, r) {
    const sub = a[0] && a[0][0] !== '-' ? a[0] : 'push', resto = sub === a[0] ? a.slice(1) : a, k = Number(/\d+/.exec(resto.find(x => x[0] !== '-') || '0')?.[0] || 0), h0 = headDe(r);
    if (sub === 'list') { r.stash.forEach((s, i) => io.sai(`stash@{${i}}: ${s.msg}`)); return 0; }
    if (sub === 'push' || sub === 'save') {
      const { o, r: x } = opcoes(resto, 'm:u', { message: 'm', 'include-untracked': 'u', 'keep-index': 'K', staged: 'S', patch: 'P' }), so = sub === 'push' && x.length ? x.map(f => rel(this, raiz, f)) : null, dentro = p => !so || so.some(q => casa(q)(p)); if (o.K || o.S || o.P) throw new SemOpcao(o.K ? '--keep-index' : o.S ? '--staged' : '--patch'); if (!h0) return io.erro('You do not have the initial commit yet');
      const m = mudancas(this, raiz, r), fora = so?.findIndex(q => ![...Object.keys(r.index), ...(o.u ? m.novos : [])].some(casa(q))); if (so && fora >= 0) return io.erro(`error: pathspec ':(,prefix:0)${x[fora]}' did not match any file(s) known to git\nDid you forget to 'git add'?`); if (![...m.prep, ...m.naoPrep].some(q => dentro(q[1])) && !(o.u && m.novos.some(dentro))) { io.sai('No local changes to save'); return 0; }
      const t = trabalho(this, raiz).arv, trab = Object.fromEntries(Object.keys(r.index).filter(p => t[p] || !dentro(p)).map(p => [p, dentro(p) ? { c: t[p].c, x: t[p].x } : r.index[p]])), c = r.commits[h0], onde = r.HEAD[0] === '@' ? '(no branch)' : r.HEAD, novos = o.u ? Object.fromEntries(Object.entries(t).filter(([p, e]) => !e.ig && !(p in r.index) && dentro(p)).map(([p, e]) => [p, { c: e.c, x: e.x }])) : null;
      const n0 = r.n, i = criarCommit(r, { arvore: r.index, pais: [h0], msg: `index on ${onde}: ${c7(h0)} ${c.msg}`, ...eu(this) }), un = novos && criarCommit(r, { arvore: novos, pais: [], msg: `untracked files on ${onde}: ${c7(h0)} ${c.msg}`, ...eu(this) });
      const dito = o.m || (so ? '' : x.join(' ')), msg = dito ? `On ${onde}: ${dito}` : `WIP on ${onde}: ${c7(h0)} ${c.msg}`, h = criarCommit(r, { arvore: trab, pais: [h0, i, ...(un ? [un] : [])], msg, semNl: true, ...eu(this) });
      const S = { msg, h, base: h0, idx: { ...r.index }, trab, novos }; for (const q of [i, un, h]) if (q) delete r.commits[q]; r.n = n0; r.stash.unshift(S);
      const H = arvDe(r, h0), parte = A => Object.fromEntries(Object.entries(A).filter(([p]) => dentro(p))); porNaPasta(this, raiz, Object.fromEntries([...Object.keys(parte(r.index)), ...Object.keys(novos || {})].map(p => [p, { c: '\0' }])), parte(H)); r.index = so ? { ...Object.fromEntries(Object.entries(r.index).filter(([p]) => !dentro(p))), ...parte(H) } : H; if (!so) anotar(r, h0, 'reset: moving to HEAD'); io.sai(`Saved working directory and index state ${msg}`); return 0;
    }
    const s = r.stash[k]; if (sub === 'clear') { r.stash = []; return 0; }
    if (!s) return io.erro(r.stash.length ? `error: stash@{${k}} is not a valid reference` : 'No stash entries found.');
    if (sub === 'drop') { r.stash.splice(k, 1); io.sai(`Dropped refs/stash@{${k}} (${s.h})`.replace('refs/', resto.length ? '' : 'refs/')); return 0; }
    if (sub === 'show') { const L = mudou(arvDe(r, s.base), s.trab); if (resto.includes('-p')) mostrarDiff(io, L); else mostrarStat(io, L); return 0; }
    if (sub !== 'pop' && sub !== 'apply') return io.erro(`error: unknown subcommand: \`${sub}'`, 129);
    const base = arvDe(r, s.base), head = arvDe(r, h0), M = mudou(base, s.trab), m = mudancas(this, raiz, r), bate = [...m.naoPrep, ...m.prep].map(q => q[1]).filter(p => M.some(d => d.p === p));
    if (bate.length) { sobrescreve(io, bate, 'merge', 'Please commit your changes or stash them before you merge.\nAborting'); status(this, io, raiz, r); if (sub === 'pop') io.sai('The stash entry is kept in case you need it again.'); return 1; }
    const tl = trabalho(this, raiz).arv, exist = Object.keys(s.novos || {}).filter(p => tl[p]); if (exist.length) { exist.forEach(p => io.erro(`${p} already exists, no checkout`)); return io.erro(`error: could not restore untracked files from stash${sub === 'pop' ? '\nThe stash entry is kept in case you need it again.' : ''}`); }
    const j = juntarArvores(base, r.index, s.trab, 'Updated upstream', 'Stashed changes'), trabAtual = Object.fromEntries(Object.keys(r.index).filter(p => tl[p]).map(p => [p, { c: tl[p].c, x: tl[p].x }]));
    const alvo = { ...trabAtual }; for (const d of M) if (j.res[d.p]) alvo[d.p] = j.res[d.p]; else delete alvo[d.p]; porNaPasta(this, raiz, trabAtual, alvo); if (s.novos) porNaPasta(this, raiz, {}, s.novos);
    for (const p of Object.keys(s.trab)) if (!(p in base) && !(p in r.index)) r.index[p] = s.trab[p];
    j.msgs.forEach(q => io.sai(q)); if (j.conflitos.length) { r.merge = { outro: 'stash', hash: s.h, conflitos: j.conflitos, tipo: 'stash' }; status(this, io, raiz, r); if (sub === 'pop') io.sai('The stash entry is kept in case you need it again.'); return 1; }
    status(this, io, raiz, r); if (sub === 'pop') { r.stash.splice(k, 1); io.sai(`Dropped refs/stash@{${k}} (${s.h})`); }
  },
  rm(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'rfq', { cached: 'c', force: 'f' }), sel = [];
    for (const f of x) { const pre = rel(this, raiz, f), L = Object.keys(r.index).filter(casa(pre)); if (!L.length) return io.erro(`fatal: pathspec '${f}' did not match any files`, 128); if (!(pre in r.index) && !o.r) return io.erro(`fatal: not removing '${f}' recursively without -r`, 128); sel.push(...L); }
    const t = trabalho(this, raiz).arv, head = arvDe(r, headDe(r)); if (!o.f && !o.c) { const s = sel.filter(p => t[p] && !igual(t[p], r.index[p])), q = sel.filter(p => !igual(head[p], r.index[p])); if (s.length) return io.erro(`error: the following file${s.length > 1 ? 's have' : ' has'} local modifications:\n${s.map(p => '    ' + p).join('\n')}\n(use --cached to keep the file, or -f to force removal)`); if (q.length) return io.erro(`error: the following file${q.length > 1 ? 's have' : ' has'} changes staged in the index:\n${q.map(p => '    ' + p).join('\n')}\n(use --cached to keep the file, or -f to force removal)`); }
    for (const p of sel.sort(porByte)) { if (!o.c) porNaPasta(this, raiz, { [p]: r.index[p] }, {}); delete r.index[p]; if (r.merge) r.merge.conflitos = r.merge.conflitos.filter(q => q !== p); if (!o.q) io.sai(`rm '${p}'`); }
  },
  mv(a, io, raiz, r) { const { r: x } = opcoes(a, 'f'), de = rel(this, raiz, x[0]), D = this.achar(x[1]), para = D.no?.tipo === 'd' ? `${rel(this, raiz, x[1])}/${de.split('/').pop()}`.replace(/^\//, '') : rel(this, raiz, x[1]); const L = Object.keys(r.index).filter(casa(de)); if (!L.length) return io.erro(`fatal: ${this.existe(x[0]) ? 'not under version control' : 'bad source'}, source=${de}, destination=${para}`, 128); const c = this.semErrexit(() => this.chamar(['mv', x[0], x[1]], io.fds)); if (c) return 128; for (const p of L) { r.index[para + p.slice(de.length)] = r.index[p]; delete r.index[p]; } },
  tag(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'am:dnl', { annotate: 'a', message: 'm', delete: 'd', list: 'l' });
    if (o.d) { for (const t of x) { if (!r.tags[t]) return io.erro(`error: tag '${t}' not found.`); io.sai(`Deleted tag '${t}' (was ${c7(r.tags[t].h)})`); delete r.tags[t]; } return 0; }
    if (!x.length || o.l || o.n) { Object.keys(r.tags).sort(porByte).forEach(t => io.sai(o.n ? `${t.padEnd(15)} ${r.tags[t].msg || r.commits[r.tags[t].h].msg}` : t)); return 0; }
    const h = resolver(r, x[1] || 'HEAD'); if (!h) return io.erro(`fatal: Failed to resolve '${x[1] || 'HEAD'}' as a valid ref.`, 128); if (r.tags[x[0]]) return io.erro(`fatal: tag '${x[0]}' already exists`, 128); if (o.a && !o.m) return io.erro('fatal: no tag message?', 128); r.tags[x[0]] = { h, ...(o.m ? { msg: o.m, autor: `${eu(this).autor} <${eu(this).email}>`, data: this.agora } : {}) };
  },
  remote(a, io, raiz, r) { if (a[0] === 'add') { if (r.remotos[a[1]]) return io.erro(`error: remote ${a[1]} already exists.`, 3); r.remotos[a[1]] = a[2]; return 0; } if (a[0] === 'remove' || a[0] === 'rm') { delete r.remotos[a[1]]; return 0; } if (a[0] === 'set-url') { r.remotos[a[1]] = a[2]; return 0; } if (a[0] === 'get-url') { io.sai(r.remotos[a[1]] || ''); return 0; } if (a[0] && a[0] !== '-v') throw new SemOpcao(`remote ${a[0]}`); for (const [n, u] of Object.entries(r.remotos)) if (a[0] === '-v') { io.sai(`${n}\t${u} (fetch)`); io.sai(`${n}\t${u} (push)`); } else io.sai(n); },
  'ls-remote'(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'tq', { tags: 't', heads: 'h', branches: 'h', refs: 'R', quiet: 'q' }), n = x[0] || r.ups[r.HEAD]?.split('/')[0] || 'origin', q = remoto(this, io, r, n); if (!q) return 128;
    const R = q.R, L = []; if (!o.t && !o.h && !o.R && R.branches[R.HEAD]) L.push([R.branches[R.HEAD], 'HEAD']);
    if (o.h || !o.t) for (const b of Object.keys(R.branches).sort(porByte)) L.push([R.branches[b], `refs/heads/${b}`]);
    if (o.t || !o.h) for (const t of Object.keys(R.tags).sort(porByte)) { const g = R.tags[t]; L.push([g.msg ? objeto('tag', `object ${g.h}\ntype commit\ntag ${t}\ntagger ${g.autor} ${seg(g.data)}\n\n${g.msg}\n`) : g.h, `refs/tags/${t}`]); if (g.msg && !o.R) L.push([g.h, `refs/tags/${t}^{}`]); }
    if (!x[0] && !o.q) io.erro(`From ${q.url}`, 0, 'prog'); for (const [h, nome] of L) if (x.length < 2 || x.slice(1).some(p => nome === p || nome.endsWith('/' + p))) io.sai(`${h}\t${nome}`); return 0;
  },
  fetch(a, io, raiz, r) { const { o, r: x } = opcoes(a, 'p', { all: 'a', prune: 'p', tags: 't' }), n = x[0] || 'origin', q = remoto(this, io, r, n); if (!q) return 128; buscar(this, io, r, n, q, o.p); },
  pull(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'r', { rebase: 'r', 'no-rebase': 'N', 'ff-only': 'f', 'no-edit': 'e' }), n = x[0] || r.ups[r.HEAD]?.split('/')[0] || 'origin', q = remoto(this, io, r, n); if (!q) return 1;
    if (r.merge) return io.erro('error: Pulling is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add/rm <file>\'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.', 128);
    const b = x[1] || r.ups[r.HEAD]?.slice(n.length + 1); const rb = o.r || (r.config['pull.rebase'] ?? this.gitConfig?.['pull.rebase']) === 'true', m0 = mudancas(this, raiz, r);
    if (rb && !o.N && (m0.naoPrep.length || m0.prep.length)) return io.erro(`error: cannot pull with rebase: ${m0.naoPrep.length ? 'You have unstaged changes.' : 'Your index contains uncommitted changes.'}\nerror: Please commit or stash them.`, 128);
    buscar(this, io, r, n, q);
    if (!b) return io.erro(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=${n}/<branch> ${r.HEAD}\n`);
    const h = r.rem[`${n}/${b}`]; if (!h) return io.erro(`fatal: couldn't find remote ref ${b}`); if (x[1]) io.erro(`From ${q.url.replace(/\.git$/, '')}\n * branch            ${b.padEnd(10)} -> FETCH_HEAD`);
    const h1 = headDe(r), div = h1 && !ancestrais(r, h).has(h1) && !ancestrais(r, h1).has(h); if (div && !rb && !o.N && !o.f && (r.config['pull.rebase'] ?? this.gitConfig?.['pull.rebase']) == null) return io.erro(HINT_DIVERGE, 128);
    if (rb && !o.N && div) return rebasear(this, io, raiz, r, h); return juntar(this, io, raiz, r, h, `${n}/${b}`, { verbo: 'pull', ffOnly: o.f });
  },
  push(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'ufdqn', { quiet: 'q', 'set-upstream': 'u', force: 'f', 'force-with-lease': 'l', tags: 't', delete: 'd', 'dry-run': 'n', 'follow-tags': 'T', all: 'A' }); if (o.n || o.T || o.A) throw new SemOpcao(o.n ? '--dry-run' : o.T ? '--follow-tags' : '--all'); for (let i = 1; i < x.length; i++) if (x[i] === 'tag' && x[i + 1]) x.splice(i, 1); else x[i] = x[i].replace(/(^|:|\+)refs\/(heads|tags)\//g, '$1'); if (x.length < 2 && !o.t && !r.ups[r.HEAD] && Object.keys(r.remotos).length && r.HEAD[0] !== '@' && /^(true|yes|on|1)$/i.test(r.config['push.autoSetupRemote'] ?? this.gitConfig?.['push.autoSetupRemote'] ?? '')) o.u = true;
    const n = x[0] || r.ups[r.HEAD]?.split('/')[0] || 'origin';
    if (!Object.keys(r.remotos).length && !x[0]) return io.erro('fatal: No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>\n', 128);
    if (x.length < 2 && !o.t && !r.ups[r.HEAD] && !o.u) return io.erro(`fatal: The current branch ${r.HEAD} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ${r.HEAD}\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.\n`, 128);
    const q = remoto(this, io, r, n); if (!q) return 128; const { url, R } = q, refs = x.length > 1 ? x.slice(1) : o.t ? [] : [r.HEAD], L = [], dep = []; let falhou = null;
    for (let f of refs) {
      let forca = o.f || o.l; if (f[0] === '+') { forca = true; f = f.slice(1); } let [de, para = de] = f.split(':'); if (de === 'HEAD') { de = r.HEAD; if (para === 'HEAD') para = de; } if (o.d) { para = de; de = ''; }
      if (de === '') { if (!(para in R.branches)) { io.erro(`error: unable to delete '${para}': remote ref does not exist\nerror: failed to push some refs to '${url}'`); return 1; } delete R.branches[para]; delete r.rem[`${n}/${para}`]; L.push(` - [deleted]         ${para}`); continue; }
      if (r.tags[de] && !(de in r.branches)) { if (R.tags[de]) { continue; } trazer(r, R, r.tags[de].h); R.tags[de] = { ...r.tags[de] }; L.push(` * [new tag]         ${de} -> ${de}`); dep.push(['tag', de]); continue; }
      const h = resolver(r, de); if (!h) { io.erro(`error: src refspec ${de} does not match any\nerror: failed to push some refs to '${url}'`); return 1; }
      const v = R.branches[para];
      if (v === h) { if (o.u) { r.rem[`${n}/${para}`] = h; r.ups[de] = `${n}/${para}`; dep.push(['up', de, para]); } continue; }
      if (R.protegidas?.includes(para) && !this.semProtecao) { falhou = ['prot', para]; L.push(` ! [remote rejected] ${de} -> ${para} (protected branch hook declined)`); continue; }
      if (v && !ancestrais(r, h).has(v) && (!forca || (o.l && r.rem[`${n}/${para}`] !== v))) { const tenho = !!r.commits[v]; falhou = [o.l ? 'stale' : tenho ? 'nff' : 'ff', para]; L.push(` ! [rejected]        ${de} -> ${para} (${o.l ? 'stale info' : tenho ? 'non-fast-forward' : 'fetch first'})`); continue; }
      trazer(r, R, h); R.branches[para] = h; r.rem[`${n}/${para}`] = h; L.push(v ? ` ${ancestrais(r, h).has(v) ? ' ' : '+'} ${c7(v)}${ancestrais(r, h).has(v) ? '..' : '...'}${c7(h)}${ancestrais(r, h).has(v) ? ' ' : ''} ${de} -> ${para}${ancestrais(r, h).has(v) ? '' : ' (forced update)'}` : ` * [new branch]      ${de} -> ${para}`); dep.push(['branch', para, h]); if (o.u) { r.ups[de] = `${n}/${para}`; dep.push(['up', de, para]); }
    }
    if (o.t) for (const t of Object.keys(r.tags).sort()) if (!R.tags[t]) { trazer(r, R, r.tags[t].h); R.tags[t] = { ...r.tags[t] }; L.push(` * [new tag]         ${t} -> ${t}`); dep.push(['tag', t]); }
    if (falhou?.[0] === 'prot') io.erro(`remote: error: GH006: Protected branch update failed for refs/heads/${falhou[1]}.\nremote: error: Changes must be made through a pull request.`);
    if (o.q && !falhou) { /* calado */ } else if (L.length) io.erro(`To ${url}\n${L.join('\n')}`); else io.erro('Everything up-to-date');
    for (const d of dep) if (d[0] === 'up') o.q || io.sai(`branch '${d[1]}' set up to track '${n}/${d[2]}'.`); else this.aoReceberPush?.(url, R, d, io);
    if (falhou) { io.erro(`error: failed to push some refs to '${url}'`); if (falhou[0] === 'ff') io.erro('hint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: \'git pull\' before pushing again.\nhint: See the \'Note about fast-forwards\' in \'git push --help\' for details.'); if (falhou[0] === 'nff') io.erro(`hint: Updates were rejected because ${falhou[1] === r.HEAD ? 'the tip of your current branch is behind' : 'a pushed branch tip is behind its remote'}\nhint: ${falhou[1] === r.HEAD ? 'its remote counterpart. If you want to integrate the remote changes,\nhint: use \'git pull\' before pushing again.' : 'counterpart.'}\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.`); return 1; }
  },
  config(a, io, raiz, r) { const x = a.filter(y => !/^--(global|local|list)$/.test(y)), alvo = a.includes('--global') || !r ? (this.gitConfig ??= {}) : r.config; if (a.includes('--list') || a.includes('-l')) { for (const [k, v] of Object.entries({ ...(this.gitConfig || {}), ...(r?.config || {}) })) io.sai(`${k}=${v}`); return 0; } if (x.length === 1) { const v = r?.config[x[0]] ?? this.gitConfig?.[x[0]] ?? (x[0] === 'user.name' ? eu(this).autor : x[0] === 'user.email' ? eu(this).email : null); if (v == null) return 1; io.sai(v); return 0; } alvo[x[0]] = x[1]; },
  'ls-files'(a, io, raiz, r) { const { o, r: x } = opcoes(a, 'so', { 'error-unmatch': 'e', others: 'o', stage: 's' }); const L = Object.keys(r.index).filter(p => !x.length || x.some(f => casa(rel(this, raiz, f))(p))).sort(porByte); if (o.e && !L.length) return io.erro(`error: pathspec '${x[0]}' did not match any file(s) known to git\nDid you forget to 'git add'?`); L.forEach(p => io.sai(o.s ? `${modoG(r.index[p])} ${hashBlob(r.index[p].c)} 0\t${p}` : p)); },
  'check-ignore'(a, io, raiz, r) { const { o, r: x } = opcoes(a, 'vq'), { ig } = trabalho(this, raiz); let c = 1; for (const f of x) { const p = rel(this, raiz, f); let g = null; if (!(p in r.index)) p.split('/').reduce((s, y) => { const q = s ? s + '/' + y : y; g ||= ig(q, this.fs.get(raiz + '/' + q)?.tipo === 'd' || q !== p || f.endsWith('/')); return q; }, ''); if (g) { c = 0; io.sai(o.v ? `${g.arq}:${g.n}:${g.cru}\t${f}` : f); } } return c; },
  reflog(a, io, raiz, r) { r.reflog.forEach((x, i) => io.sai(`${c7(x.h)}${io.tty ? rotulos(r, x.h) : ''} HEAD@{${i}}: ${x.t}`, 'git')); },
  'rev-parse'(a, io, raiz, r) { const { o, r: x } = opcoes(a, '', { short: 's', 'abbrev-ref': 'a', 'show-toplevel': 't' }); if (o.t) { io.sai(raiz); return; } for (const t of x) { if (o.a) { io.sai(t === 'HEAD' ? (r.HEAD[0] === '@' ? 'HEAD' : r.HEAD) : t); continue; } const h = resolver(r, t); if (!h) return desconhecido(io, t); io.sai(o.s ? c7(h) : h); } },
  blame(a, io, raiz, r) {
    const f = rel(this, raiz, a.find(x => x[0] !== '-') || ''), h0 = headDe(r); if (!r.index[f]) return io.erro(`fatal: no such path '${f}' in HEAD`, 128);
    let L = linhasDe(r.commits[h0].arvore[f].c).map((t, i) => ({ t, i, h: null })), h = h0, vivo = L.map((l, i) => [i, l]);
    while (h && vivo.length) { const c = r.commits[h], p = c.pais[0], ant = p && r.commits[p].arvore[f]; const d = diferenca(linhasDe(ant?.c ?? ''), linhasDe(c.arvore[f].c)); let i = 0, j = 0; const mapa = {}; for (const [s] of d) { if (s === ' ') mapa[j++] = i++; else if (s === '-') i++; else j++; } vivo = vivo.filter(v => { if (mapa[v[0]] == null) { v[1].h = h; return false; } v[0] = mapa[v[0]]; return true; }); if (!ant) break; h = p; }
    const w = Math.max(...L.map(l => r.commits[l.h].autor.length)), n = String(L.length).length; for (const l of L) { const c = r.commits[l.h]; io.sai(`${c.pais.length ? l.h.slice(0, 8) : '^' + c7(l.h)} (${c.autor.padEnd(w)} ${formatarData(c.data, '%F %T -0300')} ${String(l.i + 1).padStart(n)}) ${l.t}`); }
  },
  apply(a, io, raiz, r) { // remendo no formato do git diff: tudo ou nada
    const { o, r: x } = opcoes(a, '3Rvp:', { '3way': '3', reverse: 'R', check: 'C', index: 'I', cached: 'D', stat: 'S', verbose: 'v' }); if (o.D || o.S || o.p) throw new SemOpcao(o.D ? '--cached' : o.S ? '--stat' : '-p');
    const T = x.length ? x.map(f => { const t = this.ler(f); if (t == null) io.erro(`error: can't open patch '${f}': No such file or directory`, 128); return t; }) : [io.entrada()]; if (T.includes(null)) return 128; const L = T.flatMap(linhasDe), P = []; let q = null;
    for (let i = 0; i < L.length; i++) { const l = L[i]; if (/^diff --git /.test(l)) { q = { H: [] }; P.push(q); } else if (/^--- /.test(l) && /^\+\+\+ /.test(L[i + 1] || '')) { if (!q || q.H.length) { q = { H: [] }; P.push(q); } const c = y => y.slice(4).split('\t')[0], n = y => y === '/dev/null' ? null : y.replace(/^[ab]\//, ''); q.de = n(c(l)); q.para = n(c(L[++i])); } else if (/^new file mode 100755|^new mode 100755/.test(l) && q) q.x = true; else if (/^@@ /.test(l) && q) { const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l); if (!m) return io.erro(`error: corrupt patch at line ${i + 1}`, 128); let v = Number(m[2] ?? 1), w = Number(m[4] ?? 1); const h = { ini: Number(o.R ? m[3] : m[1]), L: [] }; while ((v > 0 || w > 0) && i + 1 < L.length) { let y = L[++i]; if (y[0] === '\\') continue; if (y === '') y = ' '; if (!/^[ +-]/.test(y)) return io.erro(`error: corrupt patch at line ${i + 1}`, 128); if (y[0] !== '+') v--; if (y[0] !== '-') w--; h.L.push([o.R ? { '+': '-', '-': '+', ' ': ' ' }[y[0]] : y[0], y.slice(1)]); if (/^\\/.test(L[i + 1] || '')) h.semNl = y[0] !== (o.R ? '+' : '-'); } q.H.push(h); } }
    const bons = P.filter(y => y.H.length); if (!bons.length) return io.erro('error: No valid patches in input (allow with "--allow-empty")', 128); const novo = []; let ruim = 0;
    for (const y of bons) {
      const [de, para] = o.R ? [y.para, y.de] : [y.de, y.para], abs = raiz + '/' + (de ?? para), no = this.fs.get(abs); if (de && no?.tipo !== 'f') { ruim = io.erro(`error: ${de}: No such file or directory`); continue; } if (!de && no) { ruim = io.erro(`error: ${para}: already exists in working directory`); continue; } const F = de ? linhasDe(no.conteudo) : []; let desvio = 0, nl = true;
      for (const h of y.H) { const velho = h.L.filter(l => l[0] !== '+').map(l => l[1]), antes = h.L.findIndex(l => l[0] !== ' '), cauda = [...h.L].reverse().findIndex(l => l[0] !== ' '), cabe = k => k >= 0 && !(h.ini <= 1 && k > 0) && !(!cauda && antes && k + velho.length !== F.length) && velho.every((l, i) => F[k + i] === l), alvo = Math.max(0, h.ini - (velho.length ? 1 : 0)) + desvio; let k = -1; for (let d = 0; d <= F.length + 1 && k < 0; d++) k = cabe(alvo - d) ? alvo - d : cabe(alvo + d) ? alvo + d : -1; if (k < 0) { ruim = io.erro(`error: patch failed: ${de}:${h.ini}\nerror: ${de}: patch does not apply`); break; } const novoT = h.L.filter(l => l[0] !== '-').map(l => l[1]); F.splice(k, velho.length, ...novoT); desvio += novoT.length - velho.length; if (h.semNl) nl = false; }
      novo.push([de, para, F.length ? F.join('\n') + (nl ? '\n' : '') : '', y.x]);
    }
    if (ruim || o.C) return ruim; for (const [de, para, c, x2] of novo) { const abs = raiz + '/' + (para ?? de); if (para === null) { this.fs.delete(abs); if (o.I || o['3']) delete r.index[de]; continue; } this.mkdirp(pai(abs)); const v = this.fs.get(abs); this.fs.set(abs, v ? { ...v, conteudo: c } : this.novoNo('f', { conteudo: c, modo: x2 ? 0o755 : 0o644 })); if (o.I || o['3']) { r.index[para] = { c, x: !!(this.fs.get(abs).modo & 0o100) }; if (o['3']) io.erro(de ? `Applied patch to '${para}' cleanly.` : 'Falling back to direct application...', 0); } }
    return 0;
  },
  describe(a, io, raiz, r) {
    const { o, r: x } = opcoes(a, 'b:', { tags: 't', always: 'A', long: 'L', 'exact-match': 'e', abbrev: 'b' }), h = resolver(r, x[0] || 'HEAD'); if (!h) return io.erro(`fatal: Not a valid object name ${x[0] || 'HEAD'}`, 128); const T = Object.entries(r.tags).filter(([, t]) => o.t || t.msg);
    const alc = ancestrais(r, h), C = T.filter(([, t]) => alc.has(t.h)).map(([k, t]) => ({ k, n: [...alc].filter(y => !ancestrais(r, t.h).has(y)).length, m: !!t.msg })).sort((p, q) => p.n - q.n || q.m - p.m || porByte(q.k, p.k)), m = o.e ? C.find(y => !y.n) : C[0];
    if (!m) { if (o.A) { io.sai(c7(h)); return 0; } return io.erro(o.e ? `fatal: no tag exactly matches '${h}'` : Object.keys(r.tags).length && !o.t ? `fatal: No annotated tags can describe '${h}'.\nHowever, there were unannotated tags: try --tags.` : Object.keys(r.tags).length ? `fatal: No tags can describe '${h}'.\nTry --always, or create some tags.` : 'fatal: No names found, cannot describe anything.', 128); }
    io.sai(m.n && o.b !== '0' || o.L ? `${m.k}-${m.n}-g${c7(h)}` : m.k);
  },
  grep(a, io, raiz, r) {
    const { o, r: x } = opcoes(a.filter(y => y !== '--'), 'nilceFEw', { 'line-number': 'n', 'ignore-case': 'i', 'files-with-matches': 'l', count: 'c', cached: 'C' }), [pad, ...resto] = x; if (pad == null) return io.erro('fatal: no pattern given', 128); const re = regexPosix(o.F ? pad.replace(/[.*[\]^$\\]/g, '\\$&') : pad, { ext: o.E, i: o.i, palavra: o.w }), revs = [], cam = [];
    for (const y of resto) if (!cam.length && !this.existe(y) && resolver(r, y)) revs.push(y); else cam.push(rel(this, raiz, y)); const t = trabalho(this, raiz).arv, ok = p => !cam.length || cam.some(q => casa(q)(p)); let achou = 1;
    for (const v of revs.length ? revs : [null]) { const A = v ? arvDe(r, resolver(r, v)) : o.C ? r.index : Object.fromEntries(Object.keys(r.index).filter(p => t[p]).map(p => [p, t[p]])); for (const p of Object.keys(A).filter(ok).sort(porByte)) { const L = linhasDe(A[p].c).map((l, i) => [i + 1, l]).filter(l => re.test(l[1])), f = (v ? v + ':' : '') + (v ? p : p); if (!L.length) continue; achou = 0; if (o.l) io.sai(f); else if (o.c) io.sai(`${f}:${L.length}`); else L.forEach(([i, l]) => io.sai(`${f}:${o.n ? i + ':' : ''}${l}`)); } }
    return achou;
  },
  shortlog(a, io, raiz, r) { const { o, r: x } = opcoes(a, 'sne'), h = resolver(r, x[0] || 'HEAD'), Q = {}; if (!h) return desconhecido(io, x[0] || 'HEAD'); for (const c of ordenados(r, [h], new Set()).map(k => r.commits[k])) (Q[o.e ? quem(c) : c.autor] ??= []).unshift(c.msg); let L = Object.entries(Q).sort((p, q) => porByte(p[0], q[0])); if (o.n) L = L.sort((p, q) => q[1].length - p[1].length); for (const [k, v] of L) if (o.s) io.sai(`${String(v.length).padStart(6)}\t${k}`); else { io.sai(`${k} (${v.length}):`); v.forEach(m => io.sai('      ' + m)); io.sai(''); } },
  'rev-list'(a, io, raiz, r) { const { o, r: x } = opcoes(a, '', { count: 'c', all: 'A' }), I = x.map(t => intervalo(r, t)); if (I.some(i => !i)) return desconhecido(io, x[I.findIndex(i => !i)]); if (!o.A && !x.length) return io.erro('usage: git rev-list [<options>] <commit>... [--] [<path>...]', 129); const L = ordenados(r, o.A ? [...Object.values(r.branches), ...Object.values(r.rem), ...Object.values(r.tags).map(t => t.h)] : I.flatMap(i => i.em), new Set(I.flatMap(i => i.fora).flatMap(h => [...ancestrais(r, h)]))); if (o.c) io.sai(String(L.length)); else L.forEach(h => io.sai(h)); },
  clean(a, io, raiz, r) { const { o } = opcoes(a, 'fdnx'); if (!o.f && !o.n) return io.erro('fatal: clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean', 128); for (const p of mudancas(this, raiz, r).novos) { if (p.endsWith('/') && !o.d) continue; io.sai(`${o.n ? 'Would remove' : 'Removing'} ${p}`); if (!o.n) for (const q of [...this.fs.keys()]) if (casa(p.replace(/\/$/, ''))(q.slice(raiz.length + 1))) this.fs.delete(q); } },
};
function inverter(sh, io, raiz, r, a, rev) {
  const nome = rev ? 'revert' : 'cherry-pick', { o, r: x } = opcoes(a, 'nm:x', { 'no-edit': 'e', abort: 'A', continue: 'c', skip: 's', 'no-commit': 'n' }); let c0 = r.merge;
  if (o.A) { if (!c0?.tipo) return io.erro(`error: no ${nome} in progress\nfatal: ${nome} failed`, 128); G.reset.call(sh, ['--hard'], { ...io, sai() {} }, raiz, r); return 0; }
  if (o.c) { if (!c0?.tipo) return io.erro(`error: no ${nome} in progress\nfatal: ${nome} failed`, 128); if (c0.conflitos.length) return io.erro('error: Committing is not possible because you have unmerged files.\nfatal: Exiting because of an unresolved conflict.', 128); fazerCommit(sh, io, r, { msg: c0.msg, pais: [headDe(r)] }); return 0; }
  if (c0?.conflitos.length) return io.erro(`error: ${rev ? 'Reverting' : 'Cherry-picking'} is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: ${nome} failed`, 128);
  const m = mudancas(sh, raiz, r); if (m.prep.length || m.naoPrep.length) { const L = [...new Set([...m.prep, ...m.naoPrep].map(q => q[1]))]; if (m.prep.length) return io.erro(`error: your local changes would be overwritten by ${nome}.\nhint: commit your changes or stash them to proceed.\nfatal: ${nome} failed`, 128); const h = resolver(r, x[0] || ''), t = h && mudou(arvDe(r, r.commits[h].pais[0]), r.commits[h].arvore).map(d => d.p).filter(p => L.includes(p)); if (t?.length) { sobrescreve(io, t, 'merge', 'Please commit your changes or stash them before you merge.\nAborting'); return io.erro(`fatal: ${nome} failed`, 128); } }
  for (const t of x) {
    const h = resolver(r, t); if (!h) return io.erro(`fatal: bad revision '${t}'`, 128); const c = r.commits[h];
    if (c.pais.length > 1 && !o.m) return io.erro(`error: commit ${h} is a merge but no -m option was given.\nfatal: ${nome} failed`, 128);
    const p = arvDe(r, c.pais[Number(o.m || 1) - 1]), [base, deles] = rev ? [c.arvore, p] : [p, c.arvore], antes = arvDe(r, headDe(r));
    const j = aplicar3Local(sh, io, raiz, r, base, deles, rev ? `parent of ${c7(h)} (${c.msg})` : `${c7(h)} (${c.msg})`, m.naoPrep.map(q => q[1]));
    const msg = rev ? `Revert "${c.msg}"\n\nThis reverts commit ${h}${c.pais.length > 1 ? `, reversing\nchanges made to ${c.pais[Number(o.m) - 1]}` : ''}.` : c.corpo;
    if (j.conflitos.length || j.msgs.length) j.msgs.forEach(q => io.sai(q));
    if (j.conflitos.length) { r.merge = { outro: c.msg, hash: rev ? c.pais[0] : h, conflitos: j.conflitos, tipo: nome, alvo: h, msg }; return io.erro(`error: could not ${rev ? 'revert' : 'apply'} ${c7(h)}... ${c.msg}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git ${nome} --continue".\nhint: You can instead skip this commit with "git ${nome} --skip".\nhint: To abort and get back to the state before "git ${nome}",\nhint: run "git ${nome} --abort".`); }
    if (o.n) continue; if (!mudou(antes, r.index).length) { status(sh, io, raiz, r); return 1; }
    fazerCommit(sh, io, r, { msg, pais: [headDe(r)], mostrarData: true, autor: rev ? eu(sh) : { autor: c.autor, email: c.email, data: c.data }, extra: { log: `${nome}: ${msg.split('\n')[0]}` } });
  }
  return 0;
}

const DE_VERDADE = new Set('am archive bisect bundle cat-file cherry commit-tree count-objects credential daemon diff-files diff-index diff-tree difftool fast-export fast-import filter-branch filter-repo for-each-ref format-patch fsck gc gui hash-object lfs ls-tree maintenance merge-base merge-file mergetool notes prune range-diff read-tree repack replace request-pull rerere send-email show-branch show-ref sparse-checkout submodule symbolic-ref update-index update-ref var verify-commit whatchanged worktree write-tree'.split(' '));
const git = function (a, io) {
  let [sub, ...r] = a, cwd = null;
  while (sub === '-C' || sub === '-c' || sub === '--no-pager') { if (sub === '--no-pager') { [sub, ...r] = r; continue; } if (sub === '-C') { const { abs, no } = this.achar(r[0]); if (no?.tipo !== 'd') return io.erro(`fatal: cannot change to '${r[0]}': No such file or directory`, 128); cwd = abs; } [, sub, ...r] = r; }
  if (cwd) { const v = this.cwd; this.cwd = cwd; try { return git.call(this, [sub, ...r], io); } finally { this.cwd = v; } }
  if (!sub || sub === 'help' || sub === '--help') { io.sai('usage: git <command> [<args>]\n\nIn the lab: init clone status add commit log show diff branch switch checkout restore reset revert\n  merge rebase cherry-pick stash rm mv tag remote fetch pull push config blame reflog ls-files check-ignore clean\n  apply describe grep shortlog rev-list rev-parse ls-remote'); return sub ? 0 : 1; }
  if (sub === '--version' || sub === 'version') { io.sai('git version 2.43.0'); return 0; }
  if (sub === 'init') {
    let ramo = 'main', quieto = false; const pos = [], sai = t => { if (!quieto) io.sai(t); }; let bare = false;
    for (let i = 0; i < r.length; i++) { const x = r[i]; if (x === '--bare') bare = true; else if (x === '-q' || x === '--quiet') quieto = true; else if (x === '-b' || x === '--initial-branch') ramo = r[++i]; else if (x.startsWith('--initial-branch=')) ramo = x.slice(17); else if (x[0] === '-') throw new SemOpcao(x); else pos.push(x); }
    const p = pos[0], abs = p ? this.caminho(p) : this.cwd;
    if (bare) { this.mkdirp(abs); (this.mundo.remotos ??= {})[abs] = { ...novoRepo(), HEAD: ramo }; sai(`Initialized empty Git repository in ${abs}/`); return 0; }
    if (this.repos.has(abs)) { sai(`Reinitialized existing Git repository in ${abs}/.git/`); return 0; } if (!this.fs.has(abs)) this.mkdirp(abs); if (!this.pode(this.fs.get(abs), 'w')) return io.erro(`${abs}/.git: Permission denied`);
    this.repos.set(abs, { ...novoRepo(), HEAD: ramo }); this.fs.set(abs + '/.git', this.novoNo('d')); sai(`Initialized empty Git repository in ${abs}/.git/`); return 0;
  }
  if (sub === 'clone') {
    const [url, dest] = r.filter(x => x[0] !== '-'); const R = url && acharRemoto(this, url), nome = dest || (url || '').replace(/\/$/, '').replace(/\.git$/, '').split(/[/:]/).pop(), abs = this.caminho(nome);
    if (this.fs.has(abs) && this.filhos(abs, true).length) return io.erro(`fatal: destination path '${nome}' already exists and is not an empty directory.`, 128);
    if (!R) { if (/^(git@|ssh:|https?:)/.test(url)) return io.erro(`Cloning into '${nome}'...\nERROR: Repository not found.\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.`, 128); return io.erro(`fatal: repository '${url}' does not exist`, 128); }
    io.erro(`Cloning into '${nome}'...`); this.mkdirp(abs); this.fs.set(abs + '/.git', this.novoNo('d')); const n = novoRepo(); this.repos.set(abs, n); n.remotos.origin = acharRemoto(this, url) && url;
    for (const [b, h] of Object.entries(R.branches)) { trazer(R, n, h); n.rem[`origin/${b}`] = h; } n.tags = Object.fromEntries(Object.entries(R.tags).map(([k, v]) => [k, { ...v }])); const b = R.HEAD; if (R.branches[b]) { n.HEAD = b; n.branches[b] = R.branches[b]; n.ups[b] = `origin/${b}`; n.index = arvDe(n, R.branches[b]); porNaPasta(this, abs, {}, n.index); anotar(n, R.branches[b], `clone: from ${url}`); } else { io.erro('warning: You appear to have cloned an empty repository.'); n.ups.main = 'origin/main'; } if (R.branches[b]) n.remHead = { origin: b }; if (/^\//.test(url)) io.erro('done.'); return 0;
  }
  const raiz = this.repoDe(); if (sub === 'config') return G.config.call(this, r, io, raiz, raiz && this.repos.get(raiz)); if (!Object.hasOwn(G, sub)) return DE_VERDADE.has(sub) ? io.erro(`git ${sub}: this command is not available in the lab`, 129) : io.erro(`git: '${sub}' is not a git command. See 'git --help'.`);
  if (!raiz) return io.erro(sub === 'diff' ? 'warning: Not a git repository. Use --no-index to compare two paths outside a working tree' : naoRepo, sub === 'diff' ? 129 : 128);
  const repo = this.repos.get(raiz);
  if (r.length === 1 && r[0] === '-h') { io.sai(`usage: git ${sub}`); return 129; }
  if (['switch', 'checkout', 'fetch', 'pull', 'merge', 'rebase', 'revert'].includes(sub) && r.some(x => x === '--quiet' || /^-[a-zA-Z]*q[a-zA-Z]*$/.test(x))) { // -q: só os erros aparecem
    const p = []; r = r.filter(x => x !== '--quiet').map(x => /^-[a-zA-Z]*q[a-zA-Z]*$/.test(x) ? x.replace('q', '') : x).filter(x => x !== '-'); const c = G[sub].call(this, r, { ...io, sai: (...a) => p.push(['sai', a]), erro: (...a) => { p.push(['erro', a]); return a[1] ?? 1; } }, raiz, repo) || 0; if (c) p.forEach(([k, a]) => io[k](...a)); return c;
  }
  return G[sub].call(this, r, io, raiz, repo);
};
import { Lab } from './lab.js';
Lab.prototype.trocar_ = function (io, raiz, r, h) { const alvo = arvDe(r, h), e = estragaria(this, raiz, r, alvo); if (e.mexidos.length) { sobrescreve(io, e.mexidos, 'checkout', 'Please commit your changes or stash them before you switch branches.\nAborting'); return 1; } if (e.novos.length) return io.erro(`error: The following untracked working tree files would be overwritten by checkout:\n${e.novos.map(p => '\t' + p).join('\n')}\nPlease move or remove them before you switch branches.\nAborting`); const m = mudancas(this, raiz, r); trocarArvore(this, raiz, r, alvo); if (io && [...m.prep, ...m.naoPrep].length && h !== headDe(r)) this.levou_ = m; for (const [k, p] of [...new Map([...m.prep, ...m.naoPrep].map(x => [x[1], x])).values()].sort((x, y) => porByte(x[1], y[1]))) io.sai(`${k === 'deleted' ? 'D' : k === 'new file' ? 'A' : 'M'}\t${p}`); return 0; };
registrar({ comandos: { git }, painel(sh, o) { const raiz = sh.repoDe(); if (!raiz) return; const r = sh.repos.get(raiz); o.raiz = raiz; const vivos = new Set([headDe(r), ...Object.values(r.branches), ...Object.values(r.rem), ...Object.values(r.tags).map(t => t.h)].filter(Boolean).flatMap(h => [...ancestrais(r, h)])); o.repo = { HEAD: r.HEAD, branches: { ...r.branches, ...r.rem }, tags: Object.fromEntries(Object.entries(r.tags).map(([k, t]) => [k, t.h])), commits: Object.fromEntries([...vivos].map(h => [h, { msg: r.commits[h].msg, pais: r.commits[h].pais, n: r.commits[h].n }])), merge: r.merge, mudancas: mudancas(sh, raiz, r), stash: r.stash.length }; } });
export { headDe, ancestrais, arvDe, novoRepo, criarCommit, juntar };
export const baseDe = baseComum;
export function textoDiff(r, a, b) { const L = mudou(arvDe(r, a), arvDe(r, b)), linhas = []; mostrarDiff({ sai: (t, c) => linhas.push([t, c]) }, L); const n = L.map(contaDif); return { linhas, nomes: L.map(d => d.p), mais: n.reduce((s, x) => s + x[0], 0), menos: n.reduce((s, x) => s + x[1], 0) }; }

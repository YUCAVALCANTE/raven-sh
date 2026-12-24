// Raven.sh: os comandos que mexem em arquivos, pastas, donos e datas (ls, cp, mv, rm, chmod, chown, find, stat, du, df, date, tar...).
import { EXISTEM, opcoes, SemOpcao, modoTexto, pai, nome, porByte, linhasDe, Servindo, normalizar } from './nucleo.js';
import { padraoRegex } from './bash.js';

const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DIA = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const d2 = n => String(n).padStart(2, '0');
const DIAL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function formatarData(ms, f) {
  const d = new Date(ms), h = d.getUTCHours();
  const um = c => ({ Y: d.getUTCFullYear(), m: d2(d.getUTCMonth() + 1), d: d2(d.getUTCDate()), H: d2(h), M: d2(d.getUTCMinutes()), S: d2(d.getUTCSeconds()), N: '000000000', y: d2(d.getUTCFullYear() % 100), e: String(d.getUTCDate()).padStart(2), b: MES[d.getUTCMonth()], h: MES[d.getUTCMonth()], a: DIA[d.getUTCDay()], A: DIAL[d.getUTCDay()], u: d.getUTCDay() || 7, w: d.getUTCDay(), j: String(Math.floor((ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'), I: d2(h % 12 || 12), p: h < 12 ? 'AM' : 'PM', Z: '-03', z: '-0300', s: Math.floor((ms + 108e5) / 1000), n: '\n', t: '\t', '%': '%' })[c];
  return f.replace(/%F/g, '%Y-%m-%d').replace(/%T/g, '%H:%M:%S').replace(/%R/g, '%H:%M').replace(/%D/g, '%m/%d/%y').replace(/%:z/g, '-03:00').replace(/%-([dmHMSjIe])/g, (_, c) => String(Number(um(c)))).replace(/%([A-Za-z%])/g, (m, c) => um(c) ?? m);
}
// "2026-03-01", "2026-03-01 10:00", "yesterday", "3 days ago", "-2 hours", "@123"
export function lerData(t, agora) {
  let s = t.trim().toLowerCase(), base = agora, m;
  if ((m = /^@(\d+)$/.exec(s))) return Number(m[1]) * 1000 - 108e5;
  if ((m = /^(\d{4})-(\d\d)-(\d\d)(?:[t ]+(\d\d):(\d\d)(?::(\d\d))?)?/.exec(s))) { base = Date.UTC(m[1], m[2] - 1, m[3], m[4] || 0, m[5] || 0, m[6] || 0); s = s.slice(m[0].length).trim(); const f = /^(z|utc|[-+]\d\d:?\d\d)\s*/.exec(s); if (f && m[4]) { const h = /^[-+]/.test(f[1]) ? Number(f[1].replace(':', '')) : 0; base -= (Math.trunc(h / 100) * 60 + h % 100) * 6e4 + 108e5; s = s.slice(f[0].length).trim(); } } else if ((m = /^(now|today|yesterday|tomorrow)/.exec(s))) { base += { now: 0, today: 0, yesterday: -864e5, tomorrow: 864e5 }[m[1]]; s = s.slice(m[0].length).trim(); }
  while (s) {
    m = /^([-+]?\d*)\s*(second|sec|minute|min|hour|day|week)s?(\s+ago)?\s*/.exec(s);
    if (!m) return null;
    base += Number(m[1] === '' ? 1 : m[1] === '-' ? -1 : m[1]) * { second: 1e3, sec: 1e3, minute: 6e4, min: 6e4, hour: 36e5, day: 864e5, week: 6048e5 }[m[2]] * (m[3] ? -1 : 1);
    s = s.slice(m[0].length);
  }
  return base;
}
const dataLs = (ms, agora) => { const d = new Date(ms); return `${MES[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${Math.abs(agora - ms) > 15778476e3 || ms > agora + 6e4 ? ' ' + d.getUTCFullYear() : `${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}`}`; };
export function humano(n) { // ls -h, du -h, df -h: arredonda para cima
  if (n < 1024) return String(n);
  let i = -1; while (n >= 1024 && i < 4) { n /= 1024; i++; }
  let t = n < 10 ? (Math.ceil(n * 10 - 1e-9) / 10).toFixed(1) : String(Math.ceil(n - 1e-9));
  if (t === '10.0') t = '10'; if (t === '1024' && i < 4) { t = '1.0'; i++; }
  return t + 'KMGTP'[i];
}
const oct = n => n.modo.toString(8);
export function aplicarModo(txt, no) {
  if (/^[0-7]{1,4}$/.test(txt)) { const m = parseInt(txt, 8); return no.tipo === 'd' && txt.length < 4 ? m | (no.modo & 0o6000) : m; }
  let m = no.modo;
  for (const parte of txt.split(',')) {
    const r = /^([ugoa]*)((?:[-+=](?:[rwxXst]*|[ugo]))+)$/.exec(parte);
    if (!r) return null;
    const quem = r[1] || 'a', tem = c => quem.includes(c) || quem.includes('a');
    for (const [, op, q] of r[2].matchAll(/([-+=])([rwxXstugo]*)/g)) {
      const b = /^[ugo]$/.test(q) ? (no.modo >> { u: 6, g: 3, o: 0 }[q]) & 7 : (q.includes('r') ? 4 : 0) | (q.includes('w') ? 2 : 0) | (q.includes('x') || (q.includes('X') && (no.tipo === 'd' || no.modo & 0o111)) ? 1 : 0);
      let masc = 0, bits = 0;
      for (const [c, s] of [['u', 6], ['g', 3], ['o', 0]]) if (tem(c) && !(!r[1] && op !== '=' && c !== 'u' && b & 2 && false)) { masc |= 7 << s; bits |= b << s; }
      if (!r[1]) bits &= ~0o022 | (b & 2 ? 0 : 0o777); // sem u/g/o/a, respeita a umask 022
      if (q.includes('s') && tem('g')) bits |= 0o2000; if (q.includes('s') && tem('u') && r[1].includes('u')) bits |= 0o4000; if (q.includes('t')) bits |= 0o1000;
      m = op === '+' ? m | bits : op === '-' ? m & ~bits : (m & ~masc) | bits;
    }
  }
  return m;
}

const dentro = (sh, abs) => [...sh.fs.keys()].filter(p => p.startsWith(abs === '/' ? '/' : abs + '/')).sort(porByte);
function percorrer(sh, p, abs, no, f, erro) { // visita a árvore na ordem do nome; f(caminho mostrado, abs, nó, profundidade)
  const vai = (q, a, n, prof) => { sh.passo(); f(q, a, n, prof); if (n.tipo !== 'd') return; if (!sh.pode(n, 'r') || !sh.pode(n, 'x')) { erro?.(q); return; } for (const c of sh.filhos(a, true)) { const nn = sh.fs.get(c); if (nn) vai((q === '/' ? '' : q.replace(/\/$/, '')) + '/' + nome(c), c, nn, prof + 1); } };
  vai(p, abs, no, 0);
}
function copiar(sh, de, para, preserva) {
  for (const p of [de, ...dentro(sh, de)]) {
    const n = sh.fs.get(p), alvo = para + p.slice(de.length), velho = sh.fs.get(alvo);
    if (velho && n.tipo === 'f') { velho.conteudo = n.conteudo; velho.mtime = preserva ? n.mtime : sh.agora; if (n.tam) velho.tam = n.tam; else delete velho.tam; continue; }
    if (velho) continue;
    sh.fs.set(alvo, preserva ? { ...n, dono: sh.usuario === 'root' ? n.dono : sh.usuario, grupo: sh.usuario === 'root' ? n.grupo : sh.contas[sh.usuario].grupo } : { ...sh.novoNo(n.tipo, { grupo: sh.grupoNovo(alvo) }), ...(n.tipo === 'f' ? { conteudo: n.conteudo } : {}), ...(n.tam ? { tam: n.tam } : {}), modo: n.modo & 0o755 });
  }
}
function apagar(sh, abs) {
  for (const p of [...dentro(sh, abs), abs]) {
    const n = sh.fs.get(p);
    const preso = n?.tam && (sh.sis?.procs || []).find(x => x.abertos?.includes(p));
    if (preso) sh.fantasmas.push({ caminho: p, tam: sh.blocos(n), pid: preso.pid });
    sh.fs.delete(p);
    sh.repos?.delete(p);
  }
}

export const ARQUIVOS = {
  ls(a, io) {
    const { o, r } = opcoes(a, 'laAhtrSdR1Fnosi', { all: 'a', 'almost-all': 'A', 'human-readable': 'h', reverse: 'r', recursive: 'R', directory: 'd', color: 's' });
    const arqs = [], pastas = []; let c = 0;
    for (const p of r.length ? r : ['.']) {
      const { abs, no, erro } = this.achar(p);
      if (erro) { io.erro(`ls: cannot access '${p}': ${erro}`); c = 2; continue; }
      (no.tipo === 'd' && !o.d ? pastas : arqs).push({ n: p, abs, no });
    }
    const ord = v => { v.sort((x, y) => (o.t ? y.no.mtime - x.no.mtime : o.S ? this.tamanho(y.no) - this.tamanho(x.no) : 0) || porByte(x.n, y.n)); if (o.r) v.reverse(); return v; };
    const cor = n => n.tipo === 'd' ? 'dir' : n.modo & 0o111 ? 'exe' : '';
    const enfeite = x => x.n + (o.F ? x.no.tipo === 'd' ? '/' : x.no.modo & 0o111 ? '*' : '' : '');
    const mostra = v => {
      if (o.l || o.n || o.o) {
        const ls = v.map(x => [(x.no.tipo === 'd' ? 'd' : '-') + modoTexto(x.no.modo), String(x.no.tipo === 'd' ? 2 + this.filhos(x.abs, true).filter(p => this.fs.get(p).tipo === 'd').length : 1), o.n ? String(this.contas[x.no.dono]?.uid ?? 0) : x.no.dono, o.n ? String(this.gids[x.no.grupo] ?? 0) : x.no.grupo, o.h ? humano(this.tamanho(x.no)) : String(this.tamanho(x.no)), dataLs(x.no.mtime, this.agora), enfeite(x)]);
        const w = [1, 2, 3, 4].map(i => Math.max(...ls.map(l => l[i].length)));
        ls.forEach((l, i) => io.sai(`${l[0]} ${l[1].padStart(w[0])} ${l[2].padEnd(w[1])} ${o.o ? '' : l[3].padEnd(w[2]) + ' '}${l[4].padStart(w[3])} ${l[5]} ${l[6]}`, cor(v[i].no)));
      } else if (io.tty && !o[1]) {
        const ns = v.map(enfeite); if (!ns.length) return;
        let linhas = 1, cols; for (;; linhas++) { cols = []; for (let i = 0; i < ns.length; i += linhas) cols.push(Math.max(...ns.slice(i, i + linhas).map(x => [...x].length)) + 2); if (cols.reduce((s, x) => s + x, 0) - 2 < 80 || cols.length === 1) break; }
        for (let l = 0; l < linhas; l++) io.sai(cols.map((w, k) => { const x = ns[k * linhas + l]; return x == null ? '' : ns[(k + 1) * linhas + l] == null ? x : x.padEnd(w); }).join(''), v.length === 1 ? cor(v[0].no) : '');
      } else v.forEach(x => io.sai(enfeite(x)));
    };
    if (arqs.length) mostra(ord(arqs));
    const titulo = pastas.length + arqs.length > 1 || o.R || c; let vazio = !arqs.length;
    const pasta = x => {
      if (!vazio) io.sai(''); vazio = false;
      if (titulo && (pastas.length + arqs.length > 1 || o.R || r.length > 1)) io.sai(`${x.n}:`);
      if (!this.pode(x.no, 'r')) { io.erro(`ls: cannot open directory '${x.n}': Permission denied`); c = 2; return; }
      const fs = this.filhos(x.abs, !!(o.a || o.A)).map(p => ({ n: nome(p), abs: p, no: this.fs.get(p) }));
      if (o.a) fs.push({ n: '.', abs: x.abs, no: x.no }, { n: '..', abs: pai(x.abs), no: this.fs.get(pai(x.abs)) });
      if (o.l || o.n || o.o) { const k = fs.reduce((s, f) => s + this.blocos(f.no) / 1024, 0); io.sai(`total ${o.h ? humano(k * 1024) : k}`); }
      mostra(ord(fs));
      if (o.R) for (const f of ord(fs.filter(f => f.no.tipo === 'd' && f.n !== '.' && f.n !== '..'))) pasta({ ...f, n: x.n.replace(/\/$/, '') + '/' + f.n });
    };
    ord(pastas).forEach(pasta);
    return c;
  },
  tree(a, io) {
    const { o, r } = opcoes(a, 'adL:'); const p = r[0] || '.', { abs, no } = this.achar(p); let nd = 0, nf = 0;
    if (no?.tipo !== 'd') { io.sai(`${p}  [error opening dir]\n\n0 directories, 0 files`); return 2; }
    io.sai(p, 'dir');
    const vai = (d, pre, prof) => { const fs = this.filhos(d, !!o.a).filter(x => !o.d || this.fs.get(x).tipo === 'd'); fs.forEach((x, i) => { const u = i === fs.length - 1, dir = this.fs.get(x).tipo === 'd'; if (dir) nd++; else nf++; io.sai(pre + (u ? '└── ' : '├── ') + nome(x)); if (dir && prof < Number(o.L || 9)) vai(x, pre + (u ? '    ' : '│   '), prof + 1); }); };
    vai(abs, '', 1); io.sai(`\n${nd} director${nd === 1 ? 'y' : 'ies'}${o.d ? '' : `, ${nf} file${nf === 1 ? '' : 's'}`}`);
  },
  touch(a, io) {
    const { o, r } = opcoes(a, 'cd:t:', { date: 'd' }); let c = 0;
    if (!r.length) { io.erro('touch: missing file operand'); return io.erro("Try 'touch --help' for more information."); }
    const quando = o.d ? lerData(o.d, this.agora) : this.agora; if (quando == null) return io.erro(`touch: invalid date format ‘${o.d}’`);
    for (const f of r) {
      const abs = this.caminho(f), no = this.fs.get(abs);
      if (no) { if (!this.alcanca(abs) || (no.dono !== this.usuario && !this.pode(no, 'w'))) c = io.erro(`touch: cannot touch '${f}': Permission denied`); else no.mtime = quando; continue; }
      if (o.c) continue;
      const e = this.podeCriarEm(abs); if (e || f.endsWith('/')) { c = io.erro(`touch: cannot touch '${f}': ${e || 'No such file or directory'}`); continue; }
      this.fs.set(abs, this.novoNo('f', { grupo: this.grupoNovo(abs), mtime: quando }));
    }
    return c;
  },
  mkdir(a, io) {
    const { o, r } = opcoes(a, 'pvm:', { parents: 'p', mode: 'm' }); let c = 0;
    if (!r.length) { io.erro('mkdir: missing operand'); return io.erro("Try 'mkdir --help' for more information."); }
    for (const d of r) {
      const abs = this.caminho(d);
      if (this.fs.has(abs)) { if (o.p && this.fs.get(abs).tipo === 'd') continue; c = io.erro(`mkdir: cannot create directory '${d}': File exists`.replace(/'/g, m => m).replace(`'${d}'`, `‘${d}’`)); continue; }
      const falta = []; for (let p = abs; !this.fs.has(p); p = pai(p)) falta.unshift(p);
      const e = !o.p && falta.length > 1 ? 'No such file or directory' : this.podeCriarEm(falta[0]);
      if (e) { c = io.erro(`mkdir: cannot create directory ‘${d}’: ${e}`); continue; }
      for (const p of falta) { const g = this.fs.get(pai(p)); this.fs.set(p, this.novoNo('d', { grupo: this.grupoNovo(p), modo: 0o755 | (g.modo & 0o2000) })); if (o.v) io.sai(`mkdir: created directory '${d}'`); }
      if (o.m) { const n = this.fs.get(abs); n.modo = aplicarModo(o.m, n); }
    }
    return c;
  },
  rmdir(a, io) { a = a.filter(x => x !== '--'); let c = 0; for (const d of a) { const { abs, no, erro } = this.achar(d); const e = erro || (no.tipo !== 'd' ? 'Not a directory' : this.filhos(abs, true).length ? 'Directory not empty' : this.podeCriarEm(abs)); if (e) c = io.erro(`rmdir: failed to remove '${d}': ${e}`); else this.fs.delete(abs); } return c; },
  rm(a, io) {
    const { o, r } = opcoes(a, 'rRfvid', { recursive: 'r', force: 'f' }); let c = 0;
    if (!r.length) { if (o.f) return 0; io.erro('rm: missing operand'); return io.erro("Try 'rm --help' for more information."); }
    for (const f of r) {
      const { abs, no, erro } = this.achar(f);
      if (erro) { if (!(o.f && /No such/.test(erro))) c = io.erro(`rm: cannot remove '${f}': ${erro}`); continue; }
      if (no.tipo === 'd' && !(o.r || o.R)) { c = io.erro(`rm: cannot remove '${f}': Is a directory`); continue; }
      if (abs === '/') { io.erro("rm: it is dangerous to operate recursively on '/'"); c = io.erro('rm: use --no-preserve-root to override this failsafe'); continue; }
      if (this.cwd === abs && /^\.\.?$/.test(f)) { c = io.erro(`rm: refusing to remove '.' or '..' directory: skipping '${f}'`); continue; }
      const ruim = [...dentro(this, abs).filter(p => this.podeCriarEm(p)), ...(this.podeCriarEm(abs) ? [abs] : [])];
      if (ruim.length) { for (const p of ruim) c = io.erro(`rm: cannot remove '${p === abs ? f : f + p.slice(abs.length)}': ${this.podeCriarEm(p)}`); continue; }
      apagar(this, abs); if (o.v) io.sai(`removed ${no.tipo === 'd' ? 'directory ' : ''}'${f}'`);
    }
    return c;
  },
  cp(a, io) {
    const { o, r } = opcoes(a, 'rRapfvnu', { recursive: 'r', archive: 'a' }); const rec = o.r || o.R || o.a;
    if (r.length < 2) { io.erro(r.length ? `cp: missing destination file operand after '${r[0]}'` : 'cp: missing file operand'); return io.erro("Try 'cp --help' for more information."); }
    const dest = r.pop(), D = this.achar(dest), pasta = D.no?.tipo === 'd'; let c = 0;
    if (r.length > 1 && !pasta) return io.erro(`cp: target '${dest}'${D.no ? '' : ': No such file or directory'}${D.no ? ' is not a directory' : ''}`.replace(' is not a directory', ': Not a directory'));
    for (const f of r) {
      const { abs, no, erro } = this.achar(f);
      if (erro) { c = io.erro(`cp: cannot stat '${f}': ${erro}`); continue; }
      if (no.tipo === 'd' && !rec) { c = io.erro(`cp: -r not specified; omitting directory '${f}'`); continue; }
      if (!this.pode(no, 'r')) { c = io.erro(`cp: cannot open '${f}' for reading: Permission denied`); continue; }
      const ponto = f === '.' || f.endsWith('/.'), alvo = pasta && !ponto ? normalizar(nome(abs), D.abs) : D.abs, mostra = pasta ? `${dest.replace(/\/$/, '')}/${nome(abs)}` : dest;
      if (alvo === abs) { c = io.erro(`cp: '${f}' and '${mostra}' are the same file`); continue; }
      if (no.tipo === 'd' && (alvo + '/').startsWith(abs + '/')) { c = io.erro(`cp: cannot copy a directory, '${f}', into itself, '${mostra}'`); continue; }
      const velho = this.fs.get(alvo);
      if (velho && no.tipo === 'f' && velho.tipo === 'd') { c = io.erro(`cp: cannot overwrite directory '${mostra}' with non-directory`); continue; }
      if (velho && no.tipo === 'd' && velho.tipo !== 'd') { c = io.erro(`cp: cannot overwrite non-directory '${mostra}' with directory '${f}'`); continue; }
      const e = velho ? (velho.tipo === 'f' && !this.pode(velho, 'w') ? 'Permission denied' : null) : this.podeCriarEm(alvo) || (!pasta && dest.endsWith('/') && no.tipo !== 'd' ? 'Not a directory' : null);
      if (e) { c = io.erro(`cp: cannot create ${no.tipo === 'd' ? 'directory' : 'regular file'} '${mostra}': ${e}`); continue; }
      if (o.n && velho) continue;
      if (this.cheio(alvo) && this.tamanho(no)) { c = io.erro(`cp: error writing '${mostra}': No space left on device`); continue; }
      copiar(this, abs, alvo, o.p || o.a); if (o.v) io.sai(`'${f}' -> '${mostra}'`);
    }
    return c;
  },
  mv(a, io) {
    const { o, r } = opcoes(a, 'fvnT');
    if (r.length < 2) { io.erro(r.length ? `mv: missing destination file operand after '${r[0]}'` : 'mv: missing file operand'); return io.erro("Try 'mv --help' for more information."); }
    const dest = r.pop(), D = this.achar(dest), pasta = D.no?.tipo === 'd'; let c = 0;
    if (r.length > 1 && !pasta) return io.erro(`mv: target '${dest}': ${D.no ? 'Not a directory' : 'No such file or directory'}`);
    for (const f of r) {
      const { abs, no, erro } = this.achar(f);
      if (erro) { c = io.erro(`mv: cannot stat '${f}': ${erro}`); continue; }
      const alvo = pasta ? normalizar(nome(abs), D.abs) : D.abs, mostra = pasta ? `${dest.replace(/\/$/, '')}/${nome(abs)}` : dest, velho = this.fs.get(alvo);
      if (alvo === abs) { c = io.erro(`mv: '${f}' and '${mostra}' are the same file`); continue; }
      if (no.tipo === 'd' && (alvo + '/').startsWith(abs + '/')) { c = io.erro(`mv: cannot move '${f}' to a subdirectory of itself, '${mostra}'`); continue; }
      const e = this.podeCriarEm(abs) || this.podeCriarEm(alvo) || (velho?.tipo === 'd' && this.filhos(alvo, true).length ? 'Directory not empty' : null);
      if (e) { c = io.erro(`mv: cannot ${e === 'Directory not empty' ? 'overwrite' : 'move'} '${e === 'Directory not empty' ? mostra : f}'${e === 'Directory not empty' ? '' : ` to '${mostra}'`}: ${e}`); continue; }
      if (o.n && velho) continue;
      for (const p of [abs, ...dentro(this, abs)]) { const n = this.fs.get(p); this.fs.delete(p); this.fs.set(alvo + p.slice(abs.length), n); if (this.repos?.has(p)) { this.repos.set(alvo + p.slice(abs.length), this.repos.get(p)); this.repos.delete(p); } for (const q of this.sis?.procs || []) if (q.abertos) q.abertos = q.abertos.map(x => x === p ? alvo + p.slice(abs.length) : x); }
      if (o.v) io.sai(`renamed '${f}' -> '${mostra}'`);
    }
    return c;
  },
  chmod(a, io) {
    const op = a.filter(x => /^(-R|-v|--recursive)$/.test(x)), r = a.filter(x => !op.includes(x)), rec = op.some(x => x !== '-v'); let c = 0;
    if (r.length < 2) { io.erro(r.length ? `chmod: missing operand after ‘${r[0]}’` : 'chmod: missing operand'); return io.erro("Try 'chmod --help' for more information."); }
    const m = r.shift();
    if (aplicarModo(m, { tipo: 'f', modo: 0 }) == null) { io.erro(`chmod: invalid mode: ‘${m}’`); return io.erro("Try 'chmod --help' for more information."); }
    for (const f of r) {
      const { abs, no, erro } = this.achar(f);
      if (erro) { c = io.erro(`chmod: cannot access '${f}': ${erro}`); continue; }
      const vai = (q, n) => { if (n.dono !== this.usuario && this.usuario !== 'root') { c = io.erro(`chmod: changing permissions of '${q}': Operation not permitted`); return; } n.modo = aplicarModo(m, n); if (op.includes('-v')) io.sai(`mode of '${q}' changed to ${n.modo.toString(8).padStart(4, '0')} (${modoTexto(n.modo)})`); };
      if (rec) percorrer(this, f, abs, no, (q, _, n) => vai(q, n), q => { c = io.erro(`chmod: cannot read directory '${q}': Permission denied`); }); else vai(f, no);
    }
    return c;
  },
  chown(a, io) { return posse.call(this, 'chown', a, io); }, chgrp(a, io) { return posse.call(this, 'chgrp', a, io); },
  stat(a, io) {
    const { o, r } = opcoes(a, 'c:', { format: 'c', printf: 'P' }); let c = 0;
    for (const f of r) {
      const { abs, no, erro } = this.achar(f); if (erro) { c = io.erro(`stat: cannot statx '${f}': ${erro}`); continue; }
      const tipo = no.tipo === 'd' ? 'directory' : this.tamanho(no) ? 'regular file' : 'regular empty file', per = (no.tipo === 'd' ? 'd' : '-') + modoTexto(no.modo), uid = this.contas[no.dono]?.uid ?? 0, gid = this.gids[no.grupo] ?? 0, dt = formatarData(no.mtime, '%F %T.%N %z');
      const v = { a: oct(no), A: per, U: no.dono, G: no.grupo, u: uid, g: gid, s: this.tamanho(no), n: f, N: `'${f}'`, F: tipo, y: dt, Y: formatarData(no.mtime, '%s'), h: 1, '%': '%' };
      if (o.c != null) io.sai(o.c.replace(/%([A-Za-z%])/g, (m, k) => v[k] ?? m));
      else io.sai(`  File: ${f}\n  Size: ${String(v.s).padEnd(10)}\tBlocks: ${String(v.s ? this.blocos(no) / 512 : 0).padEnd(10)} IO Block: 4096   ${tipo}\nAccess: (${oct(no).padStart(4, '0')}/${per})  Uid: (${String(uid).padStart(5)}/${no.dono.padStart(8)})   Gid: (${String(gid).padStart(5)}/${no.grupo.padStart(8)})\nModify: ${dt}`);
    }
    return c;
  },
  file(a, io) { for (const f of a) { const { no, erro } = this.achar(f); io.sai(`${f}: ${erro ? `cannot open \`${f}' (${erro})` : no.tipo === 'd' ? 'directory' : !no.conteudo ? 'empty' : /^#!.*sh/.test(no.conteudo) ? 'Bourne-Again shell script, ASCII text executable' : /\r\n/.test(no.conteudo) ? 'ASCII text, with CRLF line terminators' : 'ASCII text'}`); } },
  du(a, io) {
    const { o, r } = opcoes(a.flatMap(x => x === '--apparent-size' ? [] : /^-\w*b/.test(x) ? [x.replace('b', '')].filter(y => y !== '-') : [x]), 'shacxkmd:', { summarize: 's', 'human-readable': 'h', all: 'a', 'max-depth': 'd', total: 'c' }); let c = 0, tot = 0;
    const exato = a.some(x => /^-\w*b|^--apparent-size$/.test(x)), emB = a.some(x => /^-\w*b/.test(x));
    const f = n => emB ? String(n) : o.h ? (n ? humano(n) : '0') : o.m ? String(Math.ceil(n / 2 ** 20)) : String(Math.ceil(n / 1024));
    for (const p of r.length ? r : ['.']) {
      const { abs, no, erro } = this.achar(p); if (erro) { c = io.erro(`du: cannot access '${p}': ${erro}`); continue; }
      const vai = (q, x, n, prof) => { // depois dos filhos, como o du
        let s = exato ? (n.tipo === 'd' ? 4096 : this.tamanho(n)) : this.blocosDu(n);
        if (n.tipo === 'd') { if (!this.pode(n, 'r') || !this.pode(n, 'x')) c = io.erro(`du: cannot read directory '${q}': Permission denied`); else for (const k of this.filhos(x, true)) s += vai(q.replace(/\/$/, '') + '/' + nome(k), k, this.fs.get(k), prof + 1); }
        if (prof === 0 || (!o.s && (n.tipo === 'd' || o.a) && prof <= Number(o.d ?? 99))) io.sai(`${f(s)}\t${q}`);
        return s;
      };
      tot += vai(p, abs, no, 0);
    }
    if (o.c) io.sai(`${f(tot)}\ttotal`);
    return c;
  },
  df(a, io) {
    const { o, r } = opcoes(a, 'hikmTO:', { 'print-type': 'T', 'human-readable': 'h', output: 'O' });
    const ds = r.length ? [...new Set(r.map(p => this.discoDe(this.caminho(p))))] : this.discos;
    if (o.i) { io.sai('Filesystem      Inodes  IUsed   IFree IUse% Mounted on'); for (const d of ds) io.sai(`${d.fonte.padEnd(14)} 1310720 ${String(98213).padStart(6)} 1212507    8% ${d.ponto}`); return; }
    const L = ds.map(d => { const u = Math.min(d.total, this.usado(d)), l = d.total - u; const f = n => o.h ? humano(n) : String(o.m ? Math.ceil(n / 2 ** 20) : Math.round(n / 1024)); return [d.fonte, f(d.total), f(u), f(l), `${Math.ceil(u / d.total * 100)}%`, d.ponto]; });
    const cab = ['Filesystem', o.h ? 'Size' : o.m ? '1M-blocks' : '1K-blocks', 'Used', o.h ? 'Avail' : 'Available', 'Use%', 'Mounted on'], w = cab.map((x, i) => Math.max(x.length, ...L.map(l => l[i].length), i === 0 ? 14 : o.h && i < 4 ? [0, 5, 5, 5][i] : 0));
    if (o.O) { cab[3] = 'Avail'; const q = o.O.split(',').map(x => ['source', 'size', 'used', 'avail', 'pcent', 'target'].indexOf(x)); if (q.includes(-1)) return io.erro('df: this lab knows --output=source,size,used,avail,pcent,target'); const t = [cab, ...L].map(l => q.map(i => l[i])), lg = q.map((i, k) => Math.max(...t.map(l => l[k].length))); for (const l of t) io.sai(l.map((x, k) => q[k] === 0 || q[k] === 5 ? (k === q.length - 1 ? x : x.padEnd(lg[k])) : x.padStart(lg[k])).join(' ')); return; }
    for (const l of [cab, ...L]) io.sai(l.map((x, i) => i === 0 ? x.padEnd(w[0]) + (o.T ? ' ' + (l === cab ? 'Type' : 'ext4') : '') : i === 5 ? x : x.padStart(w[i])).join(' '));
  },
  find(a, io) {
    let k = 0, c = 0; const onde = []; while (k < a.length && !/^[-!(]/.test(a[k])) onde.push(a[k++]); if (!onde.length) onde.push('.');
    let max = Infinity, min = 0, acao = false, prof = false; const lotes = [];
    const pega = op => { if (k >= a.length) throw new Error(`missing argument to \`${op}'`); return a[k++]; };
    const comp = (t, f) => { const m = /^([-+]?)(\d+)$/.exec(t); if (!m) return null; return v => { const x = f(v); return m[1] === '+' ? x > +m[2] : m[1] === '-' ? x < +m[2] : x === +m[2]; }; };
    const re = (p, i) => new RegExp('^' + padraoRegex([{ l: p, q: false }], { ponto: '[\\s\\S]' }) + '$', i ? 'i' : '');
    const prim = () => {
      const op = a[k++];
      if (op === '!' || op === '-not') { const f = prim(); return x => !f(x); }
      if (op === '(') { const f = ou(); if (a[k++] !== ')') throw new Error("invalid expression; I was expecting to find a ')' somewhere but did not see one."); return f; }
      switch (op) {
        case '-name': case '-iname': { const x = pega(op); if (k < a.length && !/^[-!()]/.test(a[k])) throw new Error(`paths must precede expression: \`${a[k]}'\nfind: possible unquoted pattern after predicate \`${op}'?`); const r = re(x, op === '-iname'); return v => r.test(nome(v.abs)); }
        case '-path': { const r = re(pega(op)); return v => r.test(v.p); }
        case '-type': { const t = pega(op); if (!'fdl'.includes(t)) throw new Error(`Unknown argument to -type: ${t}`); return v => v.no.tipo === t; }
        case '-size': { const t = pega(op), m = /^([-+]?)(\d+)([bckMGw]?)$/.exec(t); if (!m) throw new Error(`Invalid argument \`${t}' to -size`); const u = { c: 1, w: 2, '': 512, b: 512, k: 1024, M: 2 ** 20, G: 2 ** 30 }[m[3]]; return comp(m[1] + m[2], v => Math.ceil(this.tamanho(v.no) / u)); }
        case '-mtime': return comp(pega(op), v => Math.floor((this.agora - v.no.mtime) / 864e5)); case '-mmin': return comp(pega(op), v => Math.ceil((this.agora - v.no.mtime) / 6e4));
        case '-newer': { const { no } = this.achar(pega(op)); return v => v.no.mtime > (no?.mtime || 0); }
        case '-perm': { const t = pega(op), x = t.replace(/^[-/]/, ''), m = /^[0-7]+$/.test(x) ? parseInt(x, 8) : /^[ugoa]*[+=][rwxst]+(,[ugoa]*[+=][rwxst]+)*$/.test(x) ? aplicarModo(x, { tipo: 'f', modo: 0 }) : NaN; if (Number.isNaN(m)) throw new SemOpcao(`-perm ${t}`); return v => t[0] === '-' ? (v.no.modo & m) === m : t[0] === '/' ? !!(v.no.modo & m) : v.no.modo === m; }
        case '-user': { const t = pega(op); return v => v.no.dono === t; } case '-group': { const t = pega(op); return v => v.no.grupo === t; }
        case '-empty': return v => v.no.tipo === 'd' ? !this.filhos(v.abs, true).length : !this.tamanho(v.no);
        case '-maxdepth': max = Number(pega(op)); return () => true; case '-mindepth': min = Number(pega(op)); return () => true; case '-xdev': return () => true;
        case '-true': return () => true; case '-prune': return v => { v.poda = true; return true; };
        case '-print': acao = true; return v => { io.sai(v.p); return true; }; case '-print0': acao = true; return v => { io.cru(v.p + '\0'); return true; };
        case '-printf': { acao = true; const f = pega(op); return v => { io.cru(f.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/%([pfsmuMgh%])|%T(.)/g, (_, q, t) => t ? formatarData(v.no.mtime, '%' + t) : ({ p: v.p, f: nome(v.abs), s: this.tamanho(v.no), m: oct(v.no), M: (v.no.tipo === 'd' ? 'd' : '-') + modoTexto(v.no.modo), u: v.no.dono, g: v.no.grupo, h: pai(v.p), '%': '%' })[q])); return true; }; }
        case '-delete': acao = prof = true; return v => { if (v.p === '.') return true; const e = this.podeCriarEm(v.abs) || (v.no.tipo === 'd' && this.filhos(v.abs, true).length ? 'Directory not empty' : null); if (e) { c = io.erro(`find: cannot delete ‘${v.p}’: ${e}`); return false; } apagar(this, v.abs); return true; };
        case '-exec': case '-ok': {
          acao = true; const cmd = []; while (k < a.length && a[k] !== ';' && !(a[k] === '+' && a[k - 1] === '{}')) cmd.push(a[k++]);
          if (k >= a.length) throw new Error("missing argument to `-exec'");
          const lote = a[k++] === '+';
          if (lote) { const l = { cmd: cmd.slice(0, -1), v: [] }; lotes.push(l); return v => { l.v.push(v.p); return true; }; }
          return v => this.semErrexit(() => this.chamar(cmd.map(x => x.split('{}').join(v.p)), io.fds)) === 0;
        }
      }
      throw /^-/.test(op) ? new Error(`unknown predicate \`${op}'`) : new Error(`paths must precede expression: \`${op}'`);
    };
    const e = () => { let f = prim(); while (k < a.length && a[k] !== ')' && a[k] !== '-o' && a[k] !== '-or') { if (a[k] === '-a' || a[k] === '-and') k++; const g = f, h = prim(); f = v => g(v) && h(v); } return f; };
    const ou = () => { let f = e(); while (a[k] === '-o' || a[k] === '-or') { k++; const g = f, h = e(); f = v => g(v) || h(v); } return f; };
    let f; try { f = k < a.length ? ou() : () => true; if (k < a.length) throw new Error(`paths must precede expression: \`${a[k]}'`); } catch (x) { if (x instanceof SemOpcao || x.constructor !== Error) throw x; return io.erro(`find: ${x.message}`); }
    for (const p of onde) {
      const { abs, no, erro } = this.achar(p); if (erro) { c = io.erro(`find: ‘${p}’: ${erro}`); continue; }
      const vai = (q, x, n, d) => {
        this.passo(); const v = { p: q, abs: x, no: n };
        const olha = () => { if (d >= min) { if (f(v) && !acao) io.sai(q); } };
        if (!prof) olha();
        if (n.tipo === 'd' && d < max && !v.poda) { if (!this.pode(n, 'r') || !this.pode(n, 'x')) c = io.erro(`find: ‘${q}’: Permission denied`); else for (const y of this.filhos(x, true)) { const m = this.fs.get(y); if (m) vai(q.replace(/\/$/, '') + '/' + nome(y), y, m, d + 1); } }
        if (prof) olha();
      };
      vai(p, abs, no, 0);
    }
    for (const l of lotes) if (l.v.length && this.semErrexit(() => this.chamar([...l.cmd, ...l.v], io.fds))) c = 1;
    return c;
  },
  date(a, io) {
    let iso = null; a = a.flatMap(x => { const m = /^(?:-I|--iso-8601=?)(date|hours|minutes|seconds)?$/.exec(x); if (!m) return [x]; iso = m[1] || 'date'; return []; });
    const { o, r } = opcoes(a, 'd:ur:', { date: 'd', reference: 'r', utc: 'u' }); let t = this.agora;
    if (o.d != null) { t = lerData(o.d, t); if (t == null) return io.erro(`date: invalid date ‘${o.d}’`); }
    if (o.r) { const x = this.achar(o.r); if (x.erro) return io.erro(`date: ${o.r}: ${x.erro}`); t = x.no.mtime; }
    if (o.u && (!/^\d{4}-\d\d-\d\d/.test(o.d || '') || /\d:\d\d\s*(z|utc|[-+]\d\d:?\d\d)/i.test(o.d))) t += 108e5; // com -u, a data escrita também é lida em UTC
    const f = iso ? { date: '%F', hours: '%FT%H%:z', minutes: '%FT%H:%M%:z', seconds: '%FT%T%:z' }[iso] : r[0]?.startsWith('+') ? r[0].slice(1) : '%a %b %e %H:%M:%S %Z %Y'; io.sai(formatarData(t, o.u ? f.replace(/%Z/g, 'UTC').replace(/%z/g, '+0000').replace(/%:z/g, '+00:00') : f));
  },
  sleep(a) { const m = /^(\d*\.?\d+)([smhd]?)$/.exec(a[0] || ''); if (m) this.passarTempo?.(Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]] * 1000); },
  whoami(a, io) { io.sai(this.usuario); }, hostname(a, io) { io.sai(this.host); }, uname(a, io) { io.sai(a[0] === '-a' ? `Linux ${this.host} 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux` : a[0] === '-r' ? '6.8.0-45-generic' : 'Linux'); },
  id(a, io) {
    const { o, r } = opcoes(a, 'unGg'); const u = r[0] || this.usuario, c = this.contas[u]; if (!c) return io.erro(`id: ‘${u}’: no such user`);
    const gs = this.gruposDe(u);
    if (o.u) io.sai(o.n ? u : c.uid); else if (o.G) io.sai(gs.map(g => o.n ? g : this.gids[g] ?? 0).join(' ')); else if (o.g) io.sai(o.n ? gs[0] : this.gids[gs[0]] ?? 0);
    else io.sai(`uid=${c.uid}(${u}) gid=${this.gids[gs[0]] ?? 0}(${gs[0]}) groups=${gs.map(g => `${this.gids[g] ?? 0}(${g})`).join(',')}`);
  },
  groups(a, io) { if (a[0] && !this.contas[a[0]]) return io.erro(`groups: ‘${a[0]}’: no such user`); io.sai((a[0] ? `${a[0]} : ` : '') + this.gruposDe(a[0] || this.usuario).join(' ')); },
  getent(a, io) { const [q, n] = a; if (q === 'group') { for (const g of Object.keys(this.gids)) if (!n || g === n) io.sai(`${g}:x:${this.gids[g]}:${Object.keys(this.contas).filter(u => this.contas[u].grupos?.includes(g)).join(',')}`); return !n || n in this.gids ? 0 : 2; } if (q === 'passwd') { for (const [u, c] of Object.entries(this.contas)) if (!n || u === n) io.sai(`${u}:x:${c.uid}:${this.gids[c.grupo] ?? 0}::${u === 'root' ? '/root' : '/home/' + u}:/bin/bash`); return !n || this.contas[n] ? 0 : 2; } return io.erro('getent: unknown database', 1); },
  sudo(a, io) {
    let u = 'root'; a = a.slice(); while (/^-/.test(a[0] || '')) { if (a[0] === '-u') { u = a[1]; a = a.slice(2); } else if (a[0] === '-l') { io.sai(`User ${this.usuario} may run the following commands on ${this.host}:\n    (ALL) NOPASSWD: ALL`); return 0; } else if (a[0] === '-n') a = a.slice(1); else throw new SemOpcao(a[0]); }
    if (!a.length) { io.erro('usage: sudo [-u user] command'); return 1; }
    if (this.semSudo && this.usuario !== 'root') return io.erro(`${this.usuario} is not in the sudoers file.`);
    if (!this.contas[u]) { io.erro(`sudo: unknown user ${u}`); return io.erro('sudo: error initializing audit plugin sudoers_audit'); }
    if (a[0] === 'cd') { io.erro('sudo: cd: command not found'); io.erro('sudo: "cd" is a shell built-in command, it cannot be run directly.'); return 1; }
    if (!this.comandos[a[0]] && !['bash', 'sh', 'test', '[', 'echo', 'printf', 'pwd', 'true', 'false', 'kill'].includes(a[0]) && !a[0].includes('/') && !this.noPath(a[0])) return io.erro(EXISTEM.has(a[0]) ? `${a[0]}: this command is not available in the lab` : `sudo: ${a[0]}: command not found`);
    return this.subshell(() => { this.usuario = u; this.vars.USER = u; this.vars.HOME = u === 'root' ? '/root' : '/home/' + u; const f = this.funcoes; this.funcoes = {}; try { return this.chamar(a, io.fds); } finally { this.funcoes = f; } });
  },
  tar(a, io) {
    let [f, ...r] = a; f = (f || '').replace(/^-/, ''); let arq = null, dir = null; const itens = [];
    if (!/^[cxtzvfj]+$/.test(f)) throw new SemOpcao(a[0] || '');
    if (f.includes('f')) arq = r.shift(); for (let i = 0; i < r.length; i++) if (r[i] === '-C') dir = r[++i]; else itens.push(r[i]);
    if (!arq) throw new SemOpcao('without -f');
    const base = dir ? this.caminho(dir) : this.cwd; if (dir && this.fs.get(base)?.tipo !== 'd') { io.erro(`tar: ${dir}: Cannot open: No such file or directory`); return io.erro('tar: Error is not recoverable: exiting now', 2); }
    const nomes = l => l.p + (l.no.tipo === 'd' ? '/' : '');
    if (f.includes('c')) {
      if (!itens.length) { io.erro('tar: Cowardly refusing to create an empty archive'); return io.erro("Try 'tar --help' or 'tar --usage' for more information.", 2); }
      const L = []; let c = 0;
      for (const i of itens) { const abs = normalizar(i, base), no = this.fs.get(abs); if (!no || !this.alcanca(abs)) { io.erro(`tar: ${i}: Cannot stat: ${no ? 'Permission denied' : 'No such file or directory'}`); c = 2; continue; } if (i[0] === '/') io.erro('tar: Removing leading `/\' from member names'); percorrer(this, i.replace(/^\/+/, '').replace(/(.)\/$/, '$1'), abs, no, (p, x, n) => { if (n.tipo === 'f' && !this.pode(n, 'r')) { io.erro(`tar: ${p}: Cannot open: Permission denied`); c = 2; return; } L.push({ p, no: { ...n } }); }, q => { io.erro(`tar: ${q}: Cannot open: Permission denied`); c = 2; }); }
      const w = this.abrir(arq, false); if (w.erro) { io.erro(`tar (child): ${arq}: Cannot open: ${w.erro}`); return io.erro('tar: Child returned status 2\ntar: Error is not recoverable: exiting now', 2); }
      const t = '\x1f\x8b' + JSON.stringify(L); w.w.w(t); if (w.w.falhou) { io.erro(`tar: ${arq}: Wrote only 0 of 10240 bytes\ntar: Error is not recoverable: exiting now`); return 2; }
      const alvo = this.fs.get(this.caminho(arq)); if (alvo) alvo.tam = f.includes('z') ? 180 + Math.round(L.reduce((s, l) => s + this.tamanho(l.no) * (l.no.tipo === 'f' ? .35 : 0.01), 0)) : Math.ceil((L.reduce((s, l) => s + 512 + (l.no.tipo === 'f' ? Math.ceil(this.tamanho(l.no) / 512) * 512 : 0), 0) + 1024) / 10240) * 10240;
      if (f.includes('v')) L.forEach(l => io.sai(nomes(l))); if (c) io.erro('tar: Exiting with failure status due to previous errors'); return c;
    }
    const x = this.achar(arq); if (x.erro) { io.erro(`tar (child): ${arq}: Cannot open: ${x.erro}`); io.erro('tar (child): Error is not recoverable: exiting now'); io.erro('tar: Child returned status 2'); return io.erro('tar: Error is not recoverable: exiting now', 2); }
    let L; try { if (!x.no.conteudo.startsWith('\x1f\x8b')) throw 0; L = JSON.parse(x.no.conteudo.slice(2)); } catch { io.erro('\ngzip: stdin: not in gzip format'); io.erro('tar: Child returned status 1'); return io.erro('tar: Error is not recoverable: exiting now', 2); }
    for (const l of L) { if (itens.length && !itens.some(i => l.p === i || l.p.startsWith(i.replace(/\/$/, '') + '/'))) continue; if (f.includes('t') || f.includes('v')) io.sai(nomes(l)); if (f.includes('x')) { const p = normalizar(l.p, base); this.mkdirp(pai(p)); if (l.no.tipo === 'd' && this.fs.has(p)) continue; const e = this.podeCriarEm(p); if (e) return io.erro(`tar: ${l.p}: Cannot open: ${e}`, 2); this.fs.set(p, { ...l.no, dono: this.usuario, grupo: this.contas[this.usuario].grupo }); } }
  },
  gzip(a, io) { const f = a.filter(x => x[0] !== '-'); for (const p of f) { const { abs, no, erro } = this.achar(p); if (erro) return io.erro(`gzip: ${p}: ${erro}`); const e = this.podeCriarEm(abs); if (e) return io.erro(`gzip: ${p}.gz: ${e}`); this.fs.delete(abs); this.fs.set(abs + '.gz', { ...no, gz: no.conteudo, conteudo: '\x1f\x8b', tam: Math.max(60, Math.round(this.tamanho(no) * .12)) }); } },
  zcat(a, io) { for (const p of a) { const { no, erro } = this.achar(p); if (erro) return io.erro(`gzip: ${p}: ${erro}`); if (no.gz == null) return io.erro(`\ngzip: ${p}: not in gzip format`); io.cru(no.gz); } },
  truncate(a, io) { // /proc/PID/fd/N é o caminho de um arquivo apagado que um processo ainda segura
    const fd = a.map(x => /^\/proc\/(\d+)\/fd\/\d+$/.exec(x)).find(Boolean), preso = fd && this.fantasmas.find(f => f.pid === Number(fd[1])); if (preso && (a.includes('0') || a.includes('-s0') || a.includes('--size=0'))) { if (this.usuario !== 'root') return io.erro(`truncate: cannot open '${fd[0]}' for writing: Permission denied`); preso.tam = 0; return 0; }
    const { o, r } = opcoes(a, 's:', { size: 's' }); if (o.s == null) return io.erro('truncate: you must specify either ‘--size’ or ‘--reference’'); if (o.s !== '0') throw new SemOpcao(`-s ${o.s}`); let c = 0; for (const f of r) { const { no, erro } = this.achar(f); if (erro || !this.pode(no, 'w')) { c = io.erro(`truncate: cannot open '${f}' for writing: ${erro || 'Permission denied'}`); continue; } no.conteudo = ''; delete no.tam; no.mtime = this.agora; } return c; },
  clear() { return { linhas: [{ t: 'limpar', s: '' }], codigo: 0 }; },
  readlink(a, io) { const { o, r } = opcoes(a, 'fem', { canonicalize: 'f' }); let c = 0; for (const p of r) { if (!o.f && !o.e && !o.m) { c = 1; continue; } const abs = this.caminho(p); if (o.e && !this.fs.has(abs)) { c = 1; continue; } io.sai(abs); } return c; }, // sem -f, só responde por link simbólico, e aqui não há nenhum
  realpath(a, io) { a = a.filter(x => !/^(-[eqsm]+|--)$/.test(x)); for (const p of a) { const { abs, erro } = this.achar(p); if (erro) return io.erro(`realpath: ${p}: ${erro}`); io.sai(abs); } },
  mktemp(a, io) { const d = a.includes('-d'), p = `/tmp/tmp.lab${String(this.temps = (this.temps || 0) + 1).padStart(7, '0')}`; this.fs.set(p, this.novoNo(d ? 'd' : 'f', { modo: d ? 0o700 : 0o600 })); io.sai(p); },
  env(a, io) { const v = {}; a = a.slice(); if (a[0] === '-i') throw new SemOpcao('-i'); while (/^[A-Za-z_]\w*=/.test(a[0] || '')) { const i = a[0].indexOf('='); v[a[0].slice(0, i)] = a[0].slice(i + 1); a.shift(); } if (!a.length) { for (const [k, x] of Object.entries({ ...this.ambiente(), ...v })) io.sai(`${k}=${x}`); return 0; } return this.subshell(() => { Object.assign(this.vars, v); for (const k in v) this.exportadas.add(k); return this.chamar(a, io.fds); }); },
  timeout(a, io) { const x = a.slice(1); try { return this.chamar(x, io.fds); } catch (e) { if (e instanceof Servindo) return 124; throw e; } },
};
function posse(cmd, a, io) {
  const { o, r } = opcoes(a, 'Rv', { recursive: 'R' }); let c = 0;
  if (r.length < 2) { io.erro(r.length ? `${cmd}: missing operand after ‘${r[0]}’` : `${cmd}: missing operand`); return io.erro(`Try '${cmd} --help' for more information.`); }
  const [q, ...fs] = r; let [u, g] = cmd === 'chgrp' ? ['', q] : q.includes(':') ? q.split(':') : [q, null];
  if (cmd === 'chown' && g === null && !this.contas[u] && u.includes('.')) { const [x, y] = u.split('.'); if (this.contas[x] && y in this.gids) { io.erro(`chown: warning: '.' should be ':': ‘${q}’`); u = x; g = y; } } // o jeito antigo ainda vale, com aviso
  if (u && !this.contas[u]) return io.erro(`${cmd}: invalid user: ‘${q}’`);
  if (g && !(g in this.gids)) return io.erro(cmd === 'chgrp' ? `chgrp: invalid group: ‘${g}’` : `chown: invalid ${u ? 'group' : 'group'}: ‘${q}’`);
  if (g === '' && u) g = this.contas[u].grupo;
  for (const f of fs) {
    const { abs, no, erro } = this.achar(f); if (erro) { c = io.erro(`${cmd}: cannot access '${f}': ${erro}`); continue; }
    const vai = (p, n) => {
      const okG = !g || g === n.grupo || (n.dono === this.usuario && this.gruposDe(this.usuario).includes(g));
      if (this.usuario !== 'root' && ((u && u !== n.dono) || !okG || n.dono !== this.usuario)) { c = io.erro(`${cmd}: changing ${u ? 'ownership' : 'group'} of '${p}': Operation not permitted`); return; }
      if (u) n.dono = u; if (g) n.grupo = g; if (n.tipo === 'f') n.modo &= 0o1777;
    };
    if (o.R) percorrer(this, f, abs, no, (p, _, n) => vai(p, n), p => { c = io.erro(`${cmd}: cannot read directory '${p}': Permission denied`); }); else vai(f, no);
  }
  return c;
}

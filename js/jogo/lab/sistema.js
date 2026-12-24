// Raven.sh: a máquina por dentro. Processos, serviços do systemd com o diário (journalctl), portas (ss, lsof, curl),
// disco preso por arquivo apagado e o cron. Um serviço roda de verdade o script que está no laboratório: se o script
// quebrar, o serviço quebra pelo mesmo motivo. O servidor web é o busybox httpd, com programas CGI escritos em bash.
import { opcoes, SemOpcao, Servindo, Saida, Limite, Balde, Texto, linhasDe, pai, porByte, normalizar, nome as nomeDe } from './nucleo.js';
import { registrar, Lab } from './lab.js';
import { formatarData, lerData, humano } from './arquivos.js';
import { regexPosix, abrirTexto } from './textos.js';

const FATAL = { 1: 'FAILURE', 2: 'INVALIDARGUMENT', 126: 'n/a', 127: 'n/a', 200: 'CHDIR', 203: 'EXEC', 217: 'USER' };
const SINAIS = { 1: 'HUP', 2: 'INT', 9: 'KILL', 10: 'USR1', 15: 'TERM', 18: 'CONT', 19: 'STOP' };
const hora = (t, f = '%b %d %H:%M:%S') => formatarData(t, f);
const quando = t => formatarData(t, '%a %Y-%m-%d %H:%M:%S -03');
function faz(ms) { const s = Math.max(0, Math.round(ms / 1000)); if (s < 60) return `${s}s ago`; const m = Math.floor(s / 60); if (m < 60) return `${m}min${m < 10 && s % 60 ? ` ${s % 60}s` : ''} ago`; const h = Math.floor(m / 60); if (h < 24) return `${h}h${m % 60 ? ` ${m % 60}min` : ''} ago`; const d = Math.floor(h / 24); return d === 1 ? `1 day ${h % 24}h ago`.replace(' 0h', '') : `${d} days ago`; }

// ---------- processos ----------
Lab.prototype.novoPid = function () { this.sis.pid = (this.sis.pid || 4100) + 7; return this.sis.pid; };
Lab.prototype.novoProc = function (p) { const n = { pid: this.novoPid(), ppid: 1, usuario: this.usuario, cpu: 0, mem: 0.1, estado: 'S', tty: '?', inicio: this.agora, ...p }; this.sis.procs.push(n); this.sis.procs.sort((a, b) => a.pid - b.pid); return n; };
const comm = p => (p.cmd.split(' ')[0].split('/').pop()).slice(0, 15);
function encerrar(sh, p, sinal) {
  sh.sis.procs = sh.sis.procs.filter(x => x !== p && x.ppid !== p.pid); sh.fantasmas = sh.fantasmas.filter(f => f.pid !== p.pid);
  (sh.sis.mortos ??= []).push({ pid: p.pid, sinal, cmd: p.cmd });
  const u = p.unidade && sh.sis.unidades[p.unidade]; if (u && u.pid === p.pid) unidadeCaiu(sh, p.unidade, { sinal });
}

// ---------- diário ----------
Lab.prototype.anotar = function (ident, msg, { unidade = null, pid = null, prio = 6 } = {}) { const d = (this.sis.diario ??= []); for (const l of linhasDe(String(msg))) d.push({ t: this.agora, ident, pid, msg: l, unidade, prio }); if (d.length > 3000) d.splice(0, d.length - 3000); };
const mostraLinha = (sh, l, o) => o === 'cat' ? l.msg : `${o === 'short-iso' ? formatarData(l.t, '%Y-%m-%dT%H:%M:%S-0300') : hora(l.t)} ${sh.host} ${l.ident}${l.pid ? `[${l.pid}]` : ''}: ${l.msg}`;

// ---------- serviços ----------
const arqUnidade = n => /\.\w+$/.test(n) ? n : n + '.service';
function lerUnidade(t) { const u = { Environment: [], EnvironmentFile: [], ExecStartPre: [] }; let sec = ''; for (let l of (t || '').replace(/\\\n\s*/g, ' ').split('\n')) { l = l.trim(); if (!l || /^[#;]/.test(l)) continue; const s = /^\[(.+)\]$/.exec(l); if (s) { sec = s[1]; continue; } const i = l.indexOf('='); if (i < 0) { u.ruim = l; continue; } const k = l.slice(0, i).trim(), v = l.slice(i + 1).trim(); if (Array.isArray(u[k])) u[k].push(v); else u[k] = v; } u.secoes = sec; return u; }
function acharUnidade(sh, n) { for (const d of ['/etc/systemd/system/', '/usr/lib/systemd/system/']) { const no = sh.fs.get(d + n); if (no) return { p: d + n, t: no.conteudo }; } return null; }
function unidade(sh, n) { let u = sh.sis.unidades[n]; const a = acharUnidade(sh, n); if (!u) { if (!a) return null; u = sh.sis.unidades[n] = { nome: n, p: a.p, texto: a.t, estado: 'inactive', sub: 'dead', habilitada: false, reinicios: 0 }; } u.velha = a && a.t !== u.texto; u.sumiu = !a; return u; }
const dizer = (sh, n, m, prio = 6) => sh.anotar('systemd', m, { unidade: n, pid: 1, prio });
const titulo = (n, d) => d.Description ? `${n} - ${d.Description}` : n;
function ambienteDa(sh, d) {
  const env = {};
  const poe = l => { for (const m of l.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) { const x = m[1] ?? m[2] ?? m[3], i = x.indexOf('='); if (i > 0) env[x.slice(0, i)] = x.slice(i + 1); } };
  d.Environment.forEach(poe);
  for (const f of d.EnvironmentFile) { const opc = f[0] === '-', p = opc ? f.slice(1) : f, no = sh.fs.get(p); if (!no) { if (opc) continue; return { erro: p }; } for (const l of linhasDe(no.conteudo)) { const m = /^\s*([A-Za-z_]\w*)=(.*)$/.exec(l); if (m) env[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, '$2'); } }
  return { env };
}
function rodarComo(sh, { usuario, cwd, env, cmd, unidade: un, pid, entrada = '' }) { // devolve { codigo, serve, saida }
  const v = { usuario: sh.usuario, cwd: sh.cwd, mudo: sh.mudo, vars: sh.vars, exp: sh.exportadas, registrar_: sh.registrar_, script: sh.script };
  const ident = cmd[0].split('/').pop().slice(0, 15), o = new Balde(), solta = b => { const t = b.t; if (t) sh.anotar(ident, t, { unidade: un, pid }); b.t = ''; };
  const e = new Balde(); sh.usuario = usuario; sh.cwd = cwd; sh.mudo = true; sh.registrar_ = false; sh.script = null;
  sh.vars = { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin', HOME: usuario === 'root' ? '/root' : '/home/' + usuario, USER: usuario, LOGNAME: usuario, PWD: cwd, '?': '0', PIPESTATUS: ['0'], ...env }; sh.exportadas = new Set(Object.keys(sh.vars).filter(k => /^\w+$/.test(k) && k !== 'PIPESTATUS'));
  // o que o programa escreve vai para o diário na ordem em que foi escrito
  const junto = new Balde(), fds = { 0: new Texto(entrada), 1: junto, 2: junto }; let codigo = 0, serve = null;
  try { codigo = sh.subshell(() => sh.chamar(cmd, fds)); } catch (x) { if (x instanceof Servindo) serve = x.info; else if (x instanceof Limite) { junto.w('lab: ' + x.message + '\n'); codigo = 1; } else throw x; } finally { Object.assign(sh, { usuario: v.usuario, cwd: v.cwd, mudo: v.mudo, vars: v.vars, exportadas: v.exp, registrar_: v.registrar_, script: v.script }); sh.pilha = 0; }
  solta(junto); solta(o); solta(e);
  return { codigo, serve };
}
const partes = t => [...t.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
function iniciar(sh, n, tentativa = 0) { // devolve null, ou o texto do erro do systemctl
  const u = sh.sis.unidades[n], d = lerUnidade(u.texto), T = titulo(n, d);
  if (!d.ExecStart) { u.estado = 'inactive'; return `Failed to start ${n}: Unit ${n} has a bad unit file setting.\nSee system logs and 'systemctl status ${n}' for details.`; }
  const oneshot = d.Type === 'oneshot', falha = (cod, extra) => { u.pid = null; u.ultimo = { pid, codigo: cod, cmd: d.ExecStart }; if (extra) sh.anotar(`(${comm({ cmd: partes(d.ExecStart)[0] }).slice(0, 8)})`, extra, { unidade: n, pid, prio: 3 }); unidadeCaiu(sh, n, { codigo: cod, tentativa }); return oneshot ? `Job for ${n} failed because the control process exited with error code.\nSee "systemctl status ${n}" and "journalctl -xeu ${n}" for details.` : null; };
  const { env, erro } = ambienteDa(sh, d), pid = sh.novoPid(), us = d.User || 'root';
  if (erro) { dizer(sh, n, `${n}: Failed to load environment files: No such file or directory`, 4); dizer(sh, n, `${n}: Failed to run 'start' task: No such file or directory`, 4); dizer(sh, n, `${n}: Failed with result 'resources'.`, 4); dizer(sh, n, `Failed to start ${T}.`, 3); Object.assign(u, { estado: 'failed', sub: 'failed', resultado: 'resources', desde: sh.agora, pid: null, ultimo: null }); return `Job for ${n} failed because of unavailable resources or another system error.\nSee "systemctl status ${n}" and "journalctl -xeu ${n}" for details.`; }
  for (const pre of d.ExecStartPre) { const r = rodarComo(sh, { usuario: us, cwd: d.WorkingDirectory || '/', env, cmd: partes(pre), unidade: n, pid }); if (r.codigo) { dizer(sh, n, `${n}: Control process exited, code=exited, status=${r.codigo}/${FATAL[r.codigo] || 'n/a'}`, 5); dizer(sh, n, `${n}: Failed with result 'exit-code'.`, 4); dizer(sh, n, `Failed to start ${T}.`, 3); Object.assign(u, { estado: 'failed', sub: 'failed', resultado: 'exit-code', desde: sh.agora, pid: null, ultimo: { pid, codigo: r.codigo, cmd: pre, pre: true } }); return `Job for ${n} failed because the control process exited with error code.\nSee "systemctl status ${n}" and "journalctl -xeu ${n}" for details.`; } }
  if (!oneshot) dizer(sh, n, `Started ${T}.`); else dizer(sh, n, `Starting ${T}...`);
  Object.assign(u, { desde: sh.agora, resultado: null });
  const cmd = partes(d.ExecStart), exe = cmd[0].replace(/^[-@+!]+/, ''), no = sh.fs.get(exe), conhecido = /^\/(usr\/)?s?bin\//.test(exe) && sh.comandos[nomeDe(exe)];
  if (!sh.contas[us]) return falha(217, `${n}: Failed to determine user credentials: No such process`) ?? null;
  if (d.WorkingDirectory && sh.fs.get(d.WorkingDirectory)?.tipo !== 'd') return falha(200, `${n}: Changing to the requested working directory failed: No such file or directory`);
  if (exe[0] !== '/' && !sh.comandos[exe]) return falha(203, `${n}: Failed to locate executable ${exe}: No such file or directory`);
  if (!conhecido && exe[0] === '/') { const m = !no ? 'No such file or directory' : !sh.alcanca(exe, us) || no.tipo === 'd' || !sh.pode(no, 'x', us) ? 'Permission denied' : /^#!/.test(no.conteudo) ? null : 'Exec format error'; if (m) return falha(203, `${n}: Failed at step EXEC spawning ${exe}: ${m}`) ?? null; }
  const r = rodarComo(sh, { usuario: us, cwd: d.WorkingDirectory || '/', env, cmd, unidade: n, pid });
  if (r.serve) { Object.assign(u, { estado: 'active', sub: 'running', pid, ultimo: null, memoria: r.serve.memoria }); sh.novoProc({ pid, usuario: us, cmd: r.serve.cmd, unidade: n, ...r.serve.proc }); return null; }
  if (r.codigo === 0) { u.pid = null; u.ultimo = { pid, codigo: 0, cmd: d.ExecStart }; dizer(sh, n, `${n}: Deactivated successfully.`); if (oneshot) dizer(sh, n, `Finished ${T}.`); Object.assign(u, d.RemainAfterExit === 'yes' ? { estado: 'active', sub: 'exited' } : { estado: 'inactive', sub: 'dead' }); if (!oneshot && d.Restart === 'always' && tentativa < 5) return iniciar(sh, n, tentativa + 1); return null; }
  return falha(r.codigo);
}
function unidadeCaiu(sh, n, { codigo, sinal, tentativa = 0 }) {
  const u = sh.sis.unidades[n], d = lerUnidade(u.texto), limpo = sinal === 15;
  if (codigo != null) dizer(sh, n, `${n}: Main process exited, code=exited, status=${codigo}/${FATAL[codigo] || 'n/a'}`, 5); else if (!limpo) { dizer(sh, n, `${n}: Main process exited, code=killed, status=${sinal}/${SINAIS[sinal]}`, 5); u.ultimo = { pid: u.pid, sinal, cmd: d.ExecStart }; }
  u.pid = null; u.desde = sh.agora;
  if (limpo) { dizer(sh, n, `${n}: Deactivated successfully.`); Object.assign(u, { estado: 'inactive', sub: 'dead' }); if (d.Restart !== 'always') return; } else { dizer(sh, n, `${n}: Failed with result '${sinal ? 'signal' : 'exit-code'}'.`, 4); Object.assign(u, { estado: 'failed', sub: 'failed', resultado: sinal ? 'signal' : 'exit-code' }); if (d.Type === 'oneshot') { dizer(sh, n, `Failed to start ${titulo(n, d)}.`, 3); return; } }
  if (!/^(always|on-failure)$/.test(d.Restart || '')) return;
  if (tentativa >= 4) { sh.agora += 100; dizer(sh, n, `${n}: Scheduled restart job, restart counter is at ${u.reinicios + 1}.`); dizer(sh, n, `${n}: Start request repeated too quickly.`, 4); dizer(sh, n, `${n}: Failed with result 'exit-code'.`, 4); dizer(sh, n, `Failed to start ${titulo(n, d)}.`, 3); Object.assign(u, { estado: 'failed', sub: 'failed', reinicios: u.reinicios + 1 }); return; }
  u.reinicios++; sh.agora += 100; dizer(sh, n, `${n}: Scheduled restart job, restart counter is at ${u.reinicios}.`); iniciar(sh, n, tentativa + 1);
}
function parar(sh, n) { const u = sh.sis.unidades[n]; if (u.estado === 'failed') return; const p = sh.sis.procs.find(x => x.pid === u.pid), d = lerUnidade(u.texto); if (u.estado !== 'active') return; dizer(sh, n, `Stopping ${titulo(n, d)}...`); if (p) { sh.sis.procs = sh.sis.procs.filter(x => x !== p && x.ppid !== p.pid); sh.fantasmas = sh.fantasmas.filter(f => f.pid !== p.pid); } dizer(sh, n, `${n}: Deactivated successfully.`); dizer(sh, n, `Stopped ${titulo(n, d)}.`); Object.assign(u, { estado: 'inactive', sub: 'dead', pid: null, desde: sh.agora }); }

const SEM_CHAVE = 'Interactive authentication required.';
function systemctl(a, io) {
  const { o, r } = opcoes(a, 'n:lqp:at:', { now: 'N', failed: 'F', 'no-pager': 'l', all: 'a', quiet: 'q', lines: 'n', property: 'p', type: 't', full: 'l', value: 'V' }), [sub, ...ns] = r, S = this.sis, raiz = this.usuario === 'root';
  const naoAchei = n => `Unit ${n} could not be found.`;
  if (!sub || sub === 'list-units') { const L = Object.keys(S.unidades).filter(n => o.F ? S.unidades[n].estado === 'failed' : S.unidades[n].estado !== 'inactive').sort(porByte); const w = Math.max(4, ...L.map(n => n.length)); io.sai(`  ${'UNIT'.padEnd(w)} LOAD   ACTIVE SUB     DESCRIPTION`); for (const n of L) { const u = S.unidades[n]; io.sai(`${u.estado === 'failed' ? '●' : ' '} ${n.padEnd(w)} loaded ${u.estado.padEnd(6)} ${u.sub.padEnd(7)} ${lerUnidade(u.texto).Description || n}`, u.estado === 'failed' ? 'sai' : ''); } io.sai(`\n${L.length} loaded units listed.`); return 0; }
  if (sub === 'daemon-reload') { if (!raiz) return io.erro(`Failed to reload daemon: ${SEM_CHAVE}`); for (const n of Object.keys(S.unidades)) { const x = acharUnidade(this, n); if (x) S.unidades[n].texto = x.t; } dizer(this, null, 'Reloading requested from client PID 4099...'); return 0; }
  if (!ns.length) return io.erro('Too few arguments.');
  let c = 0;
  for (const n0 of ns) {
    const n = arqUnidade(n0), u = unidade(this, n);
    if (!u) { if (sub === 'status') { io.erro(naoAchei(n)); c = 4; } else if (sub === 'is-active') { io.sai('inactive'); c = 4; } else if (sub === 'is-enabled') { io.sai('not-found'); c = 4; } else if (sub === 'cat') c = io.erro(`No files found for ${n}.`); else { io.erro(`Failed to ${sub} ${n}: Unit ${n} not found.`); c = 5; } continue; }
    const d = lerUnidade(u.texto), avisa = () => { if (u.velha) io.erro(`Warning: The unit file, source configuration file or drop-ins of ${n} changed on disk. Run 'systemctl daemon-reload' to reload units.`); };
    if (sub === 'is-active') { if (!o.q) io.sai(u.estado); if (u.estado !== 'active') c = 3; continue; } if (sub === 'is-failed') { io.sai(u.estado); if (u.estado !== 'failed') c = 1; continue; }
    if (sub === 'is-enabled') { io.sai(u.habilitada ? 'enabled' : d.WantedBy ? 'disabled' : 'static'); if (!u.habilitada && d.WantedBy) c = 1; continue; }
    if (sub === 'cat') { io.sai(`# ${u.p}`); io.cru(this.fs.get(u.p)?.conteudo ?? ''); continue; }
    if (sub === 'show') { const v = { ActiveState: u.estado, SubState: u.sub, MainPID: u.pid || 0, NRestarts: u.reinicios, Result: u.resultado || 'success', User: d.User || '', ExecMainStatus: u.ultimo?.codigo ?? 0 }; for (const k of o.p ? o.p.split(',') : Object.keys(v)) if (k in v) io.sai(o.V ? v[k] : `${k}=${v[k]}`); continue; }
    if (sub === 'status') {
      avisa(); const f = u.estado === 'failed', p = S.procs.find(x => x.pid === u.pid);
      io.sai(`${f ? '×' : u.estado === 'active' ? '●' : '○'} ${titulo(n, d)}`, f ? 'sai' : u.estado === 'active' ? 'ok' : '');
      io.sai(`     Loaded: loaded (${u.p}; ${u.habilitada ? 'enabled' : d.WantedBy ? 'disabled' : 'static'}; preset: enabled)`);
      io.sai(`     Active: ${u.estado}${f ? ` (Result: ${u.resultado})` : ` (${u.sub})`}${u.desde ? ` since ${quando(u.desde)}; ${faz(this.agora - u.desde)}` : ''}`, f ? 'sai' : u.estado === 'active' ? 'ok' : '');
      if (u.ultimo) { const x = u.ultimo, s = x.sinal ? `code=killed, signal=${SINAIS[x.sinal]}` : `code=exited, status=${x.codigo}${x.codigo ? '/' + (FATAL[x.codigo] || 'n/a') : '/SUCCESS'}`; io.sai(`    Process: ${x.pid} ${x.pre ? 'ExecStartPre' : 'ExecStart'}=${x.cmd} (${s})`); if (!x.pre) io.sai(`   Main PID: ${x.pid} (${s})`); }
      if (p) { io.sai(`   Main PID: ${p.pid} (${comm(p)})`); io.sai('      Tasks: 1 (limit: 4614)'); io.sai('     Memory: 1.1M (peak: 2.4M)'); }
      io.sai(`        CPU: ${p ? 14 : 6}ms`); if (p) { io.sai(`     CGroup: /system.slice/${n}`); io.sai(`             └─${p.pid} ${p.cmd}`); }
      const L = (S.diario || []).filter(l => l.unidade === n).slice(-Number(o.n || 10)); if (L.length && podeDiario(this)) { io.sai(''); L.forEach(l => io.sai(mostraLinha(this, l), l.prio <= 3 ? 'sai' : '')); }
      if (u.estado !== 'active') c = 3; continue;
    }
    if (!['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'reset-failed', 'try-restart', 'kill'].includes(sub)) return io.erro(`Unknown command verb '${sub}'.`);
    if (!raiz) { io.erro(sub === 'enable' || sub === 'disable' ? `Failed to ${sub} unit: ${SEM_CHAVE}` : `Failed to ${sub} ${n}: ${SEM_CHAVE}\nSee system logs and 'systemctl status ${n}' for details.`); c = 1; continue; }
    if (sub === 'enable' || sub === 'disable') { const alvo = `/etc/systemd/system/${d.WantedBy || 'multi-user.target'}.wants/${n}`; if (sub === 'enable') { if (!d.WantedBy) { io.erro(`The unit files have no installation config (WantedBy=, RequiredBy=, UpheldBy=,\nAlso=, or Alias= settings in the [Install] section, and DefaultInstance= for\ntemplate units). This means they are not meant to be enabled or disabled using systemctl.`); continue; } if (!u.habilitada) io.erro(`Created symlink ${alvo} → ${u.p}.`); u.habilitada = true; if (o.N) { const e = u.estado === 'active' ? null : iniciar(this, n); if (e) c = io.erro(e); } } else { if (u.habilitada) io.erro(`Removed "${alvo}".`); u.habilitada = false; if (o.N) parar(this, n); } continue; }
    avisa();
    if (sub === 'reset-failed') { if (u.estado === 'failed') Object.assign(u, { estado: 'inactive', sub: 'dead', ultimo: null }); continue; }
    if (sub === 'stop') { parar(this, n); if (u.estado === 'failed') Object.assign(u, { estado: 'inactive', sub: 'dead' }); continue; }
    if (sub === 'reload' && !d.ExecReload) { c = io.erro(`Failed to reload ${n}: Job type reload is not applicable for unit ${n}.\nSee system logs and 'systemctl status ${n}' for details.`); continue; }
    if (sub === 'start' && u.estado === 'active') continue; if (sub !== 'start') parar(this, n);
    if (u.sumiu) { c = io.erro(`Failed to ${sub} ${n}: Unit ${n} not found.`, 5); continue; }
    const e = iniciar(this, n); if (e) c = io.erro(e);
  }
  return c;
}
const podeDiario = sh => sh.usuario === 'root' || sh.gruposDe(sh.usuario).some(g => g === 'adm' || g === 'systemd-journal');
function tempoDiario(t, agora) { const m = /^(\d\d):(\d\d)(?::(\d\d))?$/.exec(t); if (m) { const d = new Date(agora); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), m[1], m[2], m[3] || 0); } if (t === 'today') { const d = new Date(agora); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); } if (t === 'yesterday') { const d = new Date(agora); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 1); } return lerData(t.replace(/(\d+)\s*(m|h|d|s)\b(?!in|on)/g, (_, n, u) => `${n} ${{ m: 'min', h: 'hour', d: 'day', s: 'sec' }[u]}`), agora); }
function journalctl(a, io) {
  for (let i = 0; i < a.length; i++) if (/^(-b|--boot)$/.test(a[i]) && /^-?\d+$/.test(a[i + 1] || '')) { if (Number(a[i + 1])) throw new SemOpcao(`${a[i]} ${a[i + 1]}`); a = [...a.slice(0, i + 1), ...a.slice(i + 2)]; } // o número depois de -b é opcional: o laboratório guarda só a partida atual
  const { o } = opcoes(a, 'u:n:febrxp:o:g:kqS:U:t:', { boot: 'b', unit: 'u', lines: 'n', follow: 'f', since: 'S', until: 'U', priority: 'p', output: 'o', grep: 'g', reverse: 'r', 'no-pager': 'q', identifier: 't', 'disk-usage': 'D', 'vacuum-size': 'V' });
  if (!podeDiario(this)) { io.erro("Hint: You are currently not seeing messages from other users and the system.\n      Users in groups 'adm', 'systemd-journal' can see all messages.\n      Pass -q to turn off this notice."); io.erro('No journal files were opened due to insufficient permissions.'); return 1; }
  let L = (this.sis.diario || []).slice(); const us = (o['*'] || []).filter(x => x[0] === 'u').map(x => arqUnidade(x[1]));
  if (us.length) L = L.filter(l => us.includes(l.unidade)); if (o.t) L = L.filter(l => l.ident === o.t);
  if (o.p) { const P = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'], n = P.indexOf(o.p) >= 0 ? P.indexOf(o.p) : o.p === 'error' ? 3 : Number(o.p); if (!(n >= 0)) return io.erro(`Unknown log level ${o.p}`); L = L.filter(l => l.prio <= n); }
  for (const [k, f] of [['S', x => l => l.t >= x], ['U', x => l => l.t <= x]]) if (o[k]) { const t = tempoDiario(o[k], this.agora); if (t == null) return io.erro(`Failed to parse timestamp: ${o[k]}`); L = L.filter(f(t)); }
  if (o.g) { const re = regexPosix(o.g, { ext: true, i: o.g === o.g.toLowerCase() }); L = L.filter(l => re.test(l.msg)); }
  if (o.n != null || o.e) L = L.slice(-Number(o.n ?? 1000)); if (o.r) L.reverse(); if (o.f && o.n == null) L = L.slice(-10);
  if (!L.length) { io.sai('-- No entries --'); return 0; }
  L.forEach(l => io.sai(mostraLinha(this, l, o.o), l.prio <= 3 ? 'sai' : ''));
  if (o.f) this.nota('(journalctl -f would keep waiting for new lines until Ctrl+C. The lab shows what is there now and stops.)');
}

// ---------- web ----------
// quem responde numa porta desta máquina
export function pedirHttp(sh, porta, caminho, { metodo = 'GET', corpo = '', host = 'localhost', fora = false } = {}) {
  const p = sh.sis.procs.find(x => x.escuta === porta && x.estado !== 'T' && !(fora && x.ip === '127.0.0.1')); if (!p) return null;
  if (p.encaminha) return null;
  if (!p.web) return { codigo: 0, vazio: true };
  const [rota, q = ''] = caminho.split('?'), nada = (c, t, x) => ({ codigo: c, texto: t, tipo: 'text/html', corpo: `<HTML><HEAD><TITLE>${c} ${t}</TITLE></HEAD>\n<BODY><H1>${c} ${t}</H1>\n${x}\n</BODY></HTML>\n` });
  const abs = normalizar('.' + decodeURIComponent(rota), p.web.raiz); if (!abs.startsWith(p.web.raiz === '/' ? '/' : p.web.raiz)) return nada(400, 'Bad Request', 'Unsupported method');
  if (rota.startsWith('/cgi-bin/')) {
    let prog = abs, info = ''; while (prog.length > p.web.raiz.length + 8 && !sh.fs.has(prog)) { info = '/' + nomeDe(prog) + info; prog = pai(prog); }
    const no = sh.fs.get(prog); if (!no || no.tipo === 'd') return nada(404, 'Not Found', 'The requested URL was not found'); if (!sh.pode(no, 'x', p.usuario)) return nada(403, 'Forbidden', 'The requested URL is not allowed');
    const r = (() => { const s = { f: sh.fds, u: sh.usuario, c: sh.cwd, v: sh.vars, e: sh.exportadas, m: sh.mudo, g: sh.registrar_, s: sh.script, l: sh.linha, n: sh.semE }; const o = new Balde(), e = new Balde(); sh.usuario = p.usuario; sh.cwd = pai(prog); sh.mudo = true; sh.registrar_ = false; sh.script = null; sh.semE = 0; sh.vars = { PATH: '/usr/local/bin:/usr/bin:/bin', ...p.web.env, PWD: pai(prog), REQUEST_METHOD: metodo, QUERY_STRING: q, PATH_INFO: info, SCRIPT_NAME: rota.slice(0, rota.length - info.length), CONTENT_LENGTH: String(corpo.length), HTTP_HOST: host, '?': '0', PIPESTATUS: ['0'] }; sh.exportadas = new Set(Object.keys(sh.vars).filter(k => /^[A-Za-z_]\w*$/.test(k) && k !== 'PIPESTATUS')); let c; try { c = sh.subshell(() => sh.rodarArquivo(prog, [], { 0: new Texto(corpo), 1: o, 2: e }, true)); } catch (x) { if (!(x instanceof Limite || x instanceof Servindo)) throw x; c = 1; } finally { Object.assign(sh, { fds: s.f, usuario: s.u, cwd: s.c, vars: s.v, exportadas: s.e, mudo: s.m, registrar_: s.g, script: s.s, linha: s.l, semE: s.n }); } return { o: o.t, e: e.t, c }; })();
    if (r.e) { if (p.logs) p.logs.push(...linhasDe(r.e)); else sh.anotar(comm(p), r.e.replaceAll(prog + ':', prog + ':'), { unidade: p.unidade, pid: p.pid }); }
    if (!r.o) return { codigo: 0, vazio: true };
    let codigo = 200, texto = 'OK', tipo = 'text/plain', resto = r.o; for (;;) { const m = /^([^\n]*)\n/.exec(resto); if (!m) break; const l = m[1].replace(/\r$/, ''); if (l && !/^[\w-]+:/.test(l)) break; resto = resto.slice(m[0].length); if (!l) break; const h = /^([\w-]+):\s*(.*)$/.exec(l); if (/^status$/i.test(h[1])) { codigo = Number(h[2].slice(0, 3)); texto = h[2].slice(4); } if (/^content-type$/i.test(h[1])) tipo = h[2]; }
    return { codigo, texto, tipo, corpo: resto };
  }
  let no = sh.fs.get(abs), arq = abs; if (no?.tipo === 'd') { arq = normalizar('index.html', abs); no = sh.fs.get(arq); }
  if (!no) return nada(404, 'Not Found', 'The requested URL was not found'); if (!sh.pode(no, 'r', p.usuario) || !sh.alcanca(arq, p.usuario)) return nada(403, 'Forbidden', 'The requested URL is not allowed');
  return { codigo: 200, texto: 'OK', tipo: /\.html$/.test(arq) ? 'text/html' : /\.json$/.test(arq) ? 'application/json' : 'text/plain', corpo: no.conteudo };
}
Lab.prototype.rede = function (host, porta, caminho, op) { // resolve o nome e entrega o pedido na máquina certa
  if (host === 'localhost' || host === '127.0.0.1' || host === this.host || host === '0.0.0.0') return pedirHttp(this, porta, caminho, { ...op, host: `${host}:${porta}` });
  const m = Object.keys(this.maquinas).find(k => this.maquinas[k].nomes.includes(host)); if (!m) return this.resolver?.(host, porta, caminho, op) ?? undefined;
  return this.naMaquina(m, 'root', () => pedirHttp(this, porta, caminho, { ...op, fora: true }));
};
function url(t) { const m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(t || ''); return m && { proto: m[1] || 'http', host: m[2], porta: Number(m[3] || (m[1] === 'https' ? 443 : 80)), caminho: m[4] || '/' }; }
function curl(a, io) {
  const { o, r } = opcoes(a, 'sSfiILo:w:X:d:H:m:vkO', { silent: 's', 'show-error': 'S', fail: 'f', include: 'i', head: 'I', location: 'L', output: 'o', 'write-out': 'w', request: 'X', data: 'd', header: 'H', 'max-time': 'm', 'connect-timeout': 'm', retry: 'm' }); let c = 0;
  if (!r.length) { io.erro("curl: (2) no URL specified"); return io.erro("curl: try 'curl --help' or 'curl --manual' for more information", 2); }
  const dizE = (n, t) => { if (!o.s || o.S) io.erro(`curl: (${n}) ${t}`); return n; };
  for (const x of r) {
    const u = url(x); if (!u) { c = dizE(3, 'URL rejected: Malformed input to a URL function'); continue; }
    const escreve = (cod, corpo) => { if (o.w) io.cru(o.w.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/%\{(\w+)\}/g, (m, k) => ({ http_code: String(cod).padStart(3, '0'), response_code: String(cod).padStart(3, '0'), size_download: String(corpo.length), time_total: '0.004312', url_effective: x })[k] ?? m)); };
    const q = this.rede(u.host, u.porta, u.caminho, { metodo: o.X || (o.d != null ? 'POST' : o.I ? 'HEAD' : 'GET'), corpo: o.d || '' });
    if (q === undefined) { c = dizE(6, `Could not resolve host: ${u.host}`); escreve(0, ''); continue; } if (q === null) { c = dizE(7, `Failed to connect to ${u.host} port ${u.porta} after 0 ms: Couldn't connect to server`); escreve(0, ''); continue; }
    if (q.vazio) { c = dizE(52, 'Empty reply from server'); escreve(0, ''); continue; }
    const cab = `HTTP/1.1 ${q.codigo} ${q.texto}\nContent-Type: ${q.tipo}\n\n`; const falhou = o.f && q.codigo >= 400;
    const t = (o.i || o.I ? cab : '') + (o.I || falhou ? '' : q.corpo);
    if (o.o || o.O) { const w = this.abrir(o.o || nomeDe(u.caminho.split('?')[0]), false); if (w.erro) { c = dizE(23, `Failure writing output to destination`); continue; } w.w.w(t); } else io.cru(t);
    escreve(q.codigo, q.corpo); if (falhou) c = dizE(22, `The requested URL returned error: ${q.codigo}`);
  }
  return c;
}
function wget(a, io) { // o do busybox, como no alpine
  const { o, r } = opcoes(a, 'qO:T:S', { spider: 'P' }), u = url(r[0]); if (!u) return io.erro('BusyBox v1.36.1 multi-call binary.\n\nUsage: wget [-qS] [-O FILE] URL');
  const q = this.rede(u.host, u.porta, u.caminho, {}); if (!o.q) io.erro(`Connecting to ${u.host}${u.porta === 80 ? '' : ':' + u.porta}`, 0, 'prog');
  if (q === undefined) return io.erro(`wget: bad address '${u.host}${/:\d+/.test(r[0].replace(/^\w+:\/\//, '').split('/')[0]) ? ':' + u.porta : ''}'`); if (q === null) return io.erro(`wget: can't connect to remote host (${u.host === 'localhost' ? '127.0.0.1' : this.ipDe?.(u.host) || '10.0.0.12'}): Connection refused`); if (q.vazio) return io.erro('wget: error getting response'); if (q.codigo >= 400) return io.erro(`wget: server returned error: HTTP/1.1 ${q.codigo} ${q.texto}`);
  if (o.P) return 0; if (o.O && o.O !== '-') { const w = this.abrir(o.O, false); if (w.erro) return io.erro(`wget: can't open '${o.O}': ${w.erro}`); w.w?.w(q.corpo); } else if (o.O) io.cru(q.corpo); else this.escrever(nomeDe(u.caminho) || 'index.html', q.corpo);
}
function busybox(a, io) {
  if (a[0] !== 'httpd') { if (this.comandos[a[0]]) return this.chamar(a, io.fds); return io.erro(`${a[0]}: applet not found`, 127); }
  const { o } = opcoes(a.slice(1), 'fp:h:vu:'); let [ip, porta] = (o.p || '80').includes(':') ? o.p.split(':') : ['0.0.0.0', o.p || '80'];
  if (!/^\d+$/.test(porta) || Number(porta) > 65535) return io.erro(`httpd: bad port '${porta}'`.replace('bad port', 'invalid number')); porta = Number(porta);
  const raiz = this.caminho(o.h || '.'), no = this.fs.get(raiz); if (no?.tipo !== 'd') return io.erro(`httpd: can't change directory to '${o.h}': ${no ? 'Not a directory' : 'No such file or directory'}`);
  if (porta < 1024 && this.usuario !== 'root' && !this.caixa) return io.erro('httpd: bind: Permission denied'); if (this.sis.procs.some(p => p.escuta === porta)) return io.erro('httpd: bind: Address already in use');
  const cmd = 'busybox ' + a.join(' '), info = { cmd, aviso: '(the server would hold this terminal until Ctrl+C. The lab stopped it: a server that must stay up needs a service.)', proc: { escuta: porta, ip, web: { raiz, env: this.ambiente() } } };
  if (!o.f) { this.novoProc({ cmd, ...info.proc }); return 0; } throw new Servindo(info);
}
Lab.prototype.aoServir = function (info) { this.novoProc({ pid: Number(this.ultimoFundo), ppid: 4001, tty: 'pts/0', cmd: info.cmd, ...info.proc }); };

// ---------- portas e arquivos abertos ----------
function ss(a, io) {
  const { o } = opcoes(a, 'ltunpaH', { listening: 'l', tcp: 't', numeric: 'n', processes: 'p' }); if (!o.l && !o.a) { io.sai('State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess'); return 0; }
  const L = this.sis.procs.filter(p => p.escuta).sort((x, y) => x.escuta - y.escuta), NOMES = { 22: 'ssh', 80: 'http', 443: 'https', 5432: 'postgresql', 8080: 'http-alt' };
  if (!o.H) io.sai('State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess');
  for (const p of L) { const ve = o.p && (this.usuario === 'root' || p.usuario === this.usuario); io.sai(`LISTEN 0      ${p.web ? '9  ' : '128'} ${`${(p.ip || '0.0.0.0')}:${o.n ? p.escuta : NOMES[p.escuta] || p.escuta}`.padStart(21)}      0.0.0.0:*${ve ? `    users:(("${comm(p)}",pid=${p.pid},fd=3))` : ''}`); }
}
function lsof(a, io) {
  const L = [], vis = p => this.usuario === 'root' || p.usuario === this.usuario; let porta = null, morto = false, arq = null, fp = null;
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '+L1') morto = true; else if (x === '-i' || /^-i/.test(x)) { const v = x === '-i' ? a[++i] : x.slice(2); porta = v ? Number(/:(\d+)/.exec(v)?.[1] ?? NaN) : 0; } else if (x === '-p') fp = Number(a[++i]); else if (/^-[nP]+$/.test(x)) continue; else if (x[0] !== '-') arq = this.caminho(x); else throw new SemOpcao(x); }
  for (const p of this.sis.procs) { if (!vis(p) || (fp && p.pid !== fp)) continue; const linha = (fd, tipo, dev, tam, nl, nome) => L.push([comm(p).slice(0, 9), String(p.pid), p.usuario, fd, tipo, dev, tam, nl, nome]); if (porta != null) { if (p.escuta && (!porta || p.escuta === porta)) linha('3u', 'IPv4', String(21000 + p.pid), '0t0', 'TCP', `*:${p.escuta} (LISTEN)`); continue; } let k = 3; for (const f of p.abertos || []) { const no = this.fs.get(f), fan = this.fantasmas.find(z => z.pid === p.pid && z.caminho === f); if (morto && !fan) { k++; continue; } if (arq && !(f === arq || f.startsWith(arq + '/'))) { k++; continue; } if (no || fan) linha(`${k++}w`, 'REG', '8,1', String(fan ? fan.tam : this.tamanho(no)), fan ? '0' : '1', f + (fan ? ' (deleted)' : '')); } }
  if (!L.length) return 1; const cab = ['COMMAND', 'PID', 'USER', 'FD', 'TYPE', 'DEVICE', 'SIZE/OFF', porta != null ? 'NODE' : 'NLINK', 'NAME'], w = cab.map((c, i) => Math.max(c.length, ...L.map(l => l[i].length)));
  for (const l of [cab, ...L]) io.sai(l.map((x, i) => i === 8 ? x : i === 0 || i === 2 ? x.padEnd(w[i]) : x.padStart(w[i])).join(' '));
}
function ps(a, io) {
  const op = a.join(' ').replace(/-/g, ''), P = [...this.sis.procs], hr = p => this.agora - p.inicio > 864e5 ? formatarData(p.inicio, '%b%d') : formatarData(p.inicio, '%H:%M'), tm = p => { const s = Math.round((this.agora - p.inicio) / 1000 * p.cpu / 100); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const eu = { pid: 4001, ppid: 4000, usuario: this.usuario, cpu: 0, mem: 0.1, estado: 'Ss', tty: 'pts/0', inicio: this.agora - 6e5, cmd: '-bash' }, este = { ...eu, pid: 4999, ppid: 4001, estado: 'R+', inicio: this.agora, cmd: `ps ${a.join(' ')}`.trim() };
  if (/^(aux|auxf|auxww)$/.test(op)) { io.sai('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND'); for (const p of [...P, eu, este].sort((x, y) => x.pid - y.pid)) io.sai(`${p.usuario.slice(0, 8).padEnd(8)} ${String(p.pid).padStart(7)} ${p.cpu.toFixed(1).padStart(4)} ${p.mem.toFixed(1).padStart(4)} ${String(p.vsz || 7200 + Math.round(p.mem * 9000)).padStart(6)} ${String(p.rss || Math.round(p.mem * 40000)).padStart(5)} ${p.tty.padEnd(8)} ${p.estado.padEnd(4)} ${hr(p)} ${tm(p).padStart(6)} ${p.cmd}`); return 0; }
  if (/^(ef|eF)$/.test(op)) { io.sai('UID          PID    PPID  C STIME TTY          TIME CMD'); for (const p of [...P, eu, este].sort((x, y) => x.pid - y.pid)) io.sai(`${p.usuario.slice(0, 8).padEnd(8)} ${String(p.pid).padStart(7)} ${String(p.ppid).padStart(7)} ${String(Math.round(p.cpu)).padStart(2)} ${hr(p)} ${p.tty.padEnd(8)} ${('00:0' + tm(p)).slice(-8).padStart(8, '0')} ${p.cmd}`); return 0; }
  const m = /^(?:p ?)(\d+)/.exec(op); if (m) { const p = P.find(x => x.pid === Number(m[1])); io.sai('    PID TTY      STAT   TIME COMMAND'); if (!p) return 1; io.sai(`${String(p.pid).padStart(7)} ${p.tty.padEnd(8)} ${p.estado.padEnd(4)} ${tm(p).padStart(6)} ${p.cmd}`); return 0; }
  if (op) throw new SemOpcao(a.join(' ')); io.sai('    PID TTY          TIME CMD'); for (const p of [eu, ...P.filter(x => x.tty === 'pts/0'), este]) io.sai(`${String(p.pid).padStart(7)} ${p.tty.padEnd(8)} 00:00:00 ${comm(p).replace(/^-/, '')}`);
}
function kill(a, io) {
  let s = 15; const pids = []; for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-l') { io.sai(Object.entries(SINAIS).map(([k, v]) => `${k}) SIG${v}`).join('  ')); return 0; } if (x === '-s') { s = Number(Object.keys(SINAIS).find(k => SINAIS[k] === a[i + 1].replace(/^SIG/, '')) || a[++i]); i++; continue; } const m = /^-(\w+)$/.exec(x); if (m && !pids.length) { s = /^\d+$/.test(m[1]) ? Number(m[1]) : Number(Object.keys(SINAIS).find(k => SINAIS[k] === m[1].replace(/^SIG/i, '').toUpperCase()) || NaN); if (Number.isNaN(s)) { this.reclamar(io.fds, `kill: ${m[1]}: invalid signal specification`); return 1; } continue; } if (/^%\d+$/.test(x)) { pids.push(5000 + Number(x.slice(1))); continue; } if (!/^\d+$/.test(x)) { this.reclamar(io.fds, `kill: ${x}: arguments must be process or job IDs`); return 1; } pids.push(Number(x)); }
  if (!pids.length) { this.reclamar(io.fds, 'kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]'); return 2; } let c = 0;
  for (const pid of pids) { const p = this.sis.procs.find(x => x.pid === pid); if (!p) { this.reclamar(io.fds, `kill: (${pid}) - No such process`); c = 1; continue; } if (this.usuario !== 'root' && p.usuario !== this.usuario) { this.reclamar(io.fds, `kill: (${pid}) - Operation not permitted`); c = 1; continue; } if (s === 0 || s === 18) continue; if (s !== 9 && p.ignoraTerm) continue; encerrar(this, p, s); }
  return c;
}
const casaProc = (sh, o, pad) => { const re = regexPosix(pad, { ext: true }); return sh.sis.procs.filter(p => re.test(o.f ? p.cmd : comm(p)) && (!o.u || p.usuario === o.u)); };

// ---------- cron ----------
const MESN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DIAN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function lerCrontab(t) { // { tarefas, vars } ou { erro, linha }
  const tarefas = [], vars = {}, LIM = [[0, 59, 'minute'], [0, 23, 'hour'], [1, 31, 'day-of-month'], [1, 12, 'month'], [0, 7, 'day-of-week']], ls = linhasDe(t);
  for (let k = 0; k < ls.length; k++) {
    const l = ls[k].trim(); if (!l || l[0] === '#') continue; const v = /^([A-Za-z_]\w*)\s*=\s*(.*)$/.exec(l); if (v) { vars[v[1]] = v[2].replace(/^(["'])(.*)\1$/, '$2'); continue; }
    const at = /^@(\w+)\s+(.+)$/.exec(l), x = at ? ({ hourly: '0 * * * *', daily: '0 0 * * *', midnight: '0 0 * * *', weekly: '0 0 * * 0', monthly: '0 0 1 * *', yearly: '0 0 1 1 *', reboot: 'reboot' })[at[1]] : null; if (at && !x) return { erro: 'bad time specifier', linha: k + 1 }; if (x === 'reboot') continue;
    const m = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/.exec(at ? `${x} ${at[2]}` : l); const cs = (at ? `${x} ${at[2]}` : l).split(/\s+/);
    const campos = []; for (let i = 0; i < 5; i++) { const [a, b, n] = LIM[i], S = new Set(); let ok = cs[i] != null; for (const p of (cs[i] || '').split(',')) { const q = /^(\*|\w+)(?:-(\w+))?(?:\/(\d+))?$/.exec(p); if (!q) { ok = false; break; } const num = z => i === 3 && MESN.includes(z.toLowerCase()) ? MESN.indexOf(z.toLowerCase()) + 1 : i === 4 && DIAN.includes(z.toLowerCase()) ? DIAN.indexOf(z.toLowerCase()) : /^\d+$/.test(z) ? Number(z) : NaN; let d = q[1] === '*' ? a : num(q[1]), f = q[1] === '*' ? (i === 4 ? 6 : b) : q[2] ? num(q[2]) : q[3] ? NaN : d; if (!(d >= a && f <= b && d <= f)) { ok = false; break; } for (let y = d; y <= f; y += Number(q[3] || 1)) S.add(i === 4 ? y % 7 : y); } if (!ok) return { erro: `bad ${n}`, linha: k + 1 }; campos.push({ S, estrela: cs[i][0] === '*' }); }
    if (!m) return { erro: 'bad command', linha: k + 1 };
    tarefas.push({ campos, cmd: m[6].replace(/^((?:\\.|[^\\%])*)%.*$/, '$1').replace(/\\%/g, '%'), vars: { ...vars } });
  }
  return { tarefas, vars };
}
const hojeSim = (c, d) => { const [mi, h, dm, me, ds] = c; if (!mi.S.has(d.getUTCMinutes()) || !h.S.has(d.getUTCHours()) || !me.S.has(d.getUTCMonth() + 1)) return false; const a = dm.S.has(d.getUTCDate()), b = ds.S.has(d.getUTCDay()); return dm.estrela || ds.estrela ? a && b : a || b; };
function crontab(a, io) {
  let u = this.usuario; a = a.slice(); if (a[0] === '-u') { if (this.usuario !== 'root') return io.erro('must be privileged to use -u'); u = a[1]; a = a.slice(2); } const C = (this.sis.cron ??= {});
  const instala = (t, onde) => { if (t && !t.endsWith('\n')) return io.erro('new crontab file is missing newline before EOF, can\'t install.'); const r = lerCrontab(t); if (r.erro) { io.erro(`"${onde}":${r.linha}: ${r.erro}\nerrors in crontab file, can't install.`); return 1; } C[u] = t; this.anotar('crontab', `(${u}) REPLACE (${u})`, { pid: this.novoPid() }); return 0; };
  if (a[0] === '-l') { if (C[u] == null) return io.erro(`no crontab for ${u}`); io.cru(C[u]); return 0; } if (a[0] === '-r') { if (C[u] == null) return io.erro(`no crontab for ${u}`); delete C[u]; return 0; }
  if (a[0] === '-e') { const p = `/tmp/crontab.${u}/crontab`; if (C[u] == null) io.erro(`no crontab for ${u} - using an empty one`); this.mkdirp(pai(p)); this.fs.set(p, this.novoNo('f', { conteudo: C[u] ?? '# m h  dom mon dow   command\n', modo: 0o600 })); this.editorPedido = p; this.nota('opening your crontab in the editor…'); return 0; }
  if (!a[0]) return io.erro('usage: crontab [-u user] file | -l | -r | -e'); const t = a[0] === '-' ? io.entrada() : abrirTexto(this, 'crontab', a[0], io); if (t == null) return 1; return instala(t, a[0]);
}
Lab.prototype.aoSalvar = function (p) { // depois do editor: a crontab só vale se passar na conferência
  const m = /^\/tmp\/crontab\.(\w+)\/crontab$/.exec(p); if (!m) return null; const r = this.rodar(`crontab ${p}`, { silencioso: true }); if (!r.codigo) r.linhas.unshift({ t: 'out', s: 'crontab: installing new crontab' }); this.fs.delete(p); this.fs.delete(pai(p)); return r;
};
Lab.prototype.passarTempo = function (ms) {
  const fim = this.agora + ms; let n = 0; const C = this.sis.cron || {}, T = Object.entries(C).flatMap(([u, t]) => (lerCrontab(t).tarefas || []).map(x => ({ ...x, u })));
  if (T.length) for (let t = Math.ceil((this.agora + 1) / 6e4) * 6e4; t <= fim; t += 6e4) { const d = new Date(t); for (const x of T) if (hojeSim(x.campos, d)) { if (++n > 200) break; this.agora = t; this.passos = 0; rodarCron(this, x); } }
  this.agora = fim; return n;
};
function rodarCron(sh, x) {
  const pid = sh.novoPid(), [cmd, ...ent] = x.cmd.replace(/\\%/g, '\0').split('%').map(s => s.replace(/\0/g, '%')), casa = x.u === 'root' ? '/root' : '/home/' + x.u; sh.anotar('CRON', `(${x.u}) CMD (${cmd})`, { pid });
  const s = { fds: sh.fds, usuario: sh.usuario, cwd: sh.cwd, vars: sh.vars, exportadas: sh.exportadas, mudo: sh.mudo, registrar_: sh.registrar_, script: sh.script, pilha: sh.pilha, funcoes: sh.funcoes, opc: sh.opc, semE: sh.semE }, b = new Balde(); let c = 0;
  Object.assign(sh, { usuario: x.u, cwd: casa, mudo: true, registrar_: false, script: null, funcoes: {}, opc: {}, semE: 0, vars: { HOME: casa, LOGNAME: x.u, SHELL: '/bin/sh', PATH: '/usr/bin:/bin', PWD: casa, '?': '0', PIPESTATUS: ['0'], ...x.vars } }); sh.exportadas = new Set(['HOME', 'LOGNAME', 'SHELL', 'PATH', 'PWD', ...Object.keys(x.vars)]);
  try { c = sh.subshell(() => { sh.script = '/bin/sh'; sh.linha = 1; return sh.rodarTexto(cmd + '\n', { 0: new Texto(ent.join('\n')), 1: b, 2: b }); }); } catch (e) { if (!(e instanceof Limite || e instanceof Servindo)) throw e; } finally { Object.assign(sh, s); }
  (sh.sis.cronFeitos ??= []).push({ t: sh.agora, u: x.u, cmd, codigo: c, saida: b.t });
  const para = x.vars.MAILTO ?? x.u; if (b.t && para) { const p = `/var/mail/${para}`; sh.mkdirp('/var/mail', 'root'); const corpo = `From root@${sh.host}  ${formatarData(sh.agora, '%a %b %d %H:%M:%S %Y')}\nFrom: root@${sh.host} (Cron Daemon)\nTo: ${para}\nSubject: Cron <${x.u}@${sh.host}> ${cmd}\n\n${b.t.replace(/^\/bin\/sh: line (\d+): /gm, '/bin/sh: $1: ').replace(/command not found$/gm, 'not found')}\n`; const no = sh.fs.get(p); if (no) no.conteudo += corpo; else sh.fs.set(p, sh.novoNo('f', { conteudo: corpo, dono: sh.contas[para] ? para : 'root', grupo: 'mail', modo: 0o660 })); }
}

registrar({
  comandos: {
    systemctl, journalctl, curl, wget, busybox, ss, lsof, ps, kill, crontab, httpd(a, io) { return busybox.call(this, ['httpd', ...a], io); },
    pgrep(a, io) { const { o, r } = opcoes(a, 'fau:lx', { full: 'f' }), L = casaProc(this, o, r[0] || '.'); L.forEach(p => io.sai(o.a ? `${p.pid} ${p.cmd}` : o.l ? `${p.pid} ${comm(p)}` : String(p.pid))); return L.length ? 0 : 1; },
    pkill(a, io) { const s = a.find(x => /^-(\d+|[A-Z]+)$/.test(x)), { o, r } = opcoes(a.filter(x => x !== s), 'fu:x'), L = casaProc(this, o, r[0] || '.'); if (!L.length) return 1; let c = 1; for (const p of L) { if (this.usuario !== 'root' && p.usuario !== this.usuario) { io.erro(`pkill: killing pid ${p.pid} failed: Operation not permitted`); continue; } c = 0; const n = s ? Number(s.slice(1)) || Number(Object.keys(SINAIS).find(k => SINAIS[k] === s.slice(1))) : 15; if (n !== 9 && p.ignoraTerm) continue; encerrar(this, p, n); } return c; },
    top(a, io) { io.sai(`top - ${formatarData(this.agora, '%H:%M:%S')} up 41 days,  3:12,  1 user,  load average: ${(this.sis.procs.reduce((s, p) => s + p.cpu, 0) / 100).toFixed(2)}, 0.41, 0.35`); io.sai('    PID USER      %CPU  %MEM COMMAND'); for (const p of [...this.sis.procs].sort((x, y) => y.cpu - x.cpu).slice(0, 12)) io.sai(`${String(p.pid).padStart(7)} ${p.usuario.padEnd(8)} ${p.cpu.toFixed(1).padStart(5)} ${p.mem.toFixed(1).padStart(5)} ${comm(p)}`); this.nota('(top keeps refreshing until you press q; the lab shows one frame)'); },
    logger(a, io) { const { o, r } = opcoes(a, 't:p:', { tag: 't' }); this.anotar(o.t || this.usuario, r.length ? r.join(' ') : io.entrada(), {}); },
    uptime(a, io) { io.sai(` ${formatarData(this.agora, '%H:%M:%S')} up 41 days,  3:12,  1 user,  load average: ${(this.sis.procs.reduce((s, p) => s + p.cpu, 0) / 100).toFixed(2)}, 0.41, 0.35`); },
    jobs(a, io) { this.sis.procs.filter(p => p.tty === 'pts/0').forEach((p, i) => io.sai(`[${i + 1}]+  Running                 ${p.cmd} &`)); },
    // só do laboratório: faz o relógio andar
    'lab-wait'(a) { const m = /^(\d+)(m|h|d)$/.exec(a[0] || ''); if (!m || Number(m[1]) * { m: 1, h: 60, d: 1440 }[m[2]] > 45000) return { linhas: [{ t: 'err', s: 'usage: lab-wait 30m | 24h | 7d (moves the lab clock; the limit is 31d)' }], codigo: 1 }; const n = this.passarTempo(Number(m[1]) * { m: 6e4, h: 36e5, d: 864e5 }[m[2]]); this.nota(`(lab clock: ${formatarData(this.agora, '%a %b %d %H:%M %Y')}; cron ran ${n} job${n === 1 ? '' : 's'} meanwhile)`); return 0; },
  },
  iniciar(sh, c) {
    for (const p of c.processos || []) sh.sis.procs.push({ ppid: 1, usuario: 'root', cpu: 0, mem: 0.1, estado: 'S', tty: '?', ...p, inicio: p.inicio ? Date.parse(p.inicio + 'Z') : sh.agora - 36e5 * 30 });
    for (const [n, x] of Object.entries(c.fantasmas || {})) { const k = /^([\d.]+)([KMG])$/.exec(x.tam); sh.fantasmas.push({ caminho: n, pid: x.pid, tam: k[1] * { K: 1024, M: 2 ** 20, G: 2 ** 30 }[k[2]] }); const p = sh.sis.procs.find(y => y.pid === x.pid); (p.abertos ??= []).push(n); }
    for (const l of c.diario || []) { const m = /^(\S+) (\S+?)(?:\[(\d+)\])?(?:@(\S+))?(?:!(\d))?: (.*)$/.exec(l); (sh.sis.diario ??= []).push({ t: Date.parse(m[1] + 'Z'), ident: m[2], pid: m[3] ? Number(m[3]) : null, unidade: m[4] || null, prio: Number(m[5] || 6), msg: m[6] }); }
    if (c.crontabs) sh.sis.cron = Object.fromEntries(Object.entries(c.crontabs).map(([u, t]) => [u, [t].flat().join('\n') + '\n']));
    for (const n of c.servicos || []) { const [nm, op = ''] = n.split(':'); const v = sh.usuario; sh.usuario = 'root'; const u = unidade(sh, arqUnidade(nm)); if (!u) throw new Error(`cenário: serviço ${nm} sem arquivo`); u.habilitada = !op.includes('d'); if (!op.includes('p')) iniciar(sh, arqUnidade(nm)); sh.usuario = v; }
  },
  painel(sh, o) { o.procs = sh.sis.procs.map(p => ({ pid: p.pid, usuario: p.usuario, cpu: p.cpu, cmd: p.cmd, porta: p.escuta })); o.unidades = Object.values(sh.sis.unidades).map(u => ({ nome: u.nome, estado: u.estado, sub: u.sub })); o.discos = sh.discos.map(d => { const u = Math.min(d.total, sh.usado(d)); return { ponto: d.ponto, total: d.total, usado: u, pct: Math.ceil(u / d.total * 100), txt: `${humano(u)} / ${humano(d.total)}` }; }); },
});

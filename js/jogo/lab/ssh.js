// Raven.sh: ssh, scp e ssh-keygen entre as máquinas do laboratório. As recusas são as do OpenSSH 9.6: chave aberta demais,
// chave que o servidor não conhece, pasta .ssh frouxa do outro lado, impressão digital nova ou trocada.
import { opcoes, SemOpcao, Saida, Servindo, normalizar, pai, nome as nomeDe, linhasDe } from './nucleo.js';
import { padraoRegex } from './bash.js';
import { registrar, Lab } from './lab.js';
import { sha1 } from './git.js';

const enc = new TextEncoder(), b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }, deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export function sha256(m) {
  const K = [], H = []; let n = 2; const fr = x => ((x - Math.floor(x)) * 2 ** 32) | 0; while (K.length < 64) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H.length < 8) H.push(fr(n ** (1 / 2))); K.push(fr(n ** (1 / 3))); } n++; }
  const t = ((m.length + 8 >> 6) + 1) << 6, b = new Uint8Array(t); b.set(m); b[m.length] = 0x80; const dv = new DataView(b.buffer); dv.setUint32(t - 4, m.length << 3); const R = (x, k) => x >>> k | x << 32 - k; let h = H.slice();
  for (let p = 0; p < t; p += 64) { const w = []; for (let i = 0; i < 64; i++) w[i] = i < 16 ? dv.getInt32(p + i * 4) : (w[i - 16] + (R(w[i - 15], 7) ^ R(w[i - 15], 18) ^ w[i - 15] >>> 3) + w[i - 7] + (R(w[i - 2], 17) ^ R(w[i - 2], 19) ^ w[i - 2] >>> 10)) | 0; let [a, x, c, d, e, f, g, y] = h; for (let i = 0; i < 64; i++) { const t1 = (y + (R(e, 6) ^ R(e, 11) ^ R(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i]) | 0, t2 = ((R(a, 2) ^ R(a, 13) ^ R(a, 22)) + (a & x ^ a & c ^ x & c)) | 0; y = g; g = f; f = e; e = d + t1 | 0; d = c; c = x; x = a; a = t1 + t2 | 0; } h = [a, x, c, d, e, f, g, y].map((v, i) => v + h[i] | 0); }
  return Uint8Array.from(h.flatMap(v => [v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255]));
}
// chaves com o miolo no formato do OpenSSH, sem o cabeçalho de chave privada: nenhum arquivo do repositório ou do jogo se passa por chave de verdade.
// Os números são de brinquedo (saem de um texto): servem para o laboratório, não para o mundo.
const s4 = x => { const b = typeof x === 'string' ? enc.encode(x) : x, r = new Uint8Array(4 + b.length); new DataView(r.buffer).setUint32(0, b.length); r.set(b, 4); return r; }, junta = (...p) => { const r = new Uint8Array(p.reduce((s, x) => s + x.length, 0)); let k = 0; for (const x of p) { r.set(x, k); k += x.length; } return r; };
export function parDeChaves(semente, coment) {
  const h = t => Uint8Array.from((sha1(enc.encode(t)) + sha1(enc.encode(t + '.'))).slice(0, 64).match(/../g).map(x => parseInt(x, 16))), priv = h('p' + semente), pub = h('P' + semente), blob = junta(s4('ssh-ed25519'), s4(pub));
  const chk = h('c' + semente).slice(0, 4); let dentro = junta(chk, chk, s4('ssh-ed25519'), s4(pub), s4(junta(priv, pub)), s4(coment)); for (let i = 1; dentro.length % 8; i++) dentro = junta(dentro, Uint8Array.of(i));
  const tudo = junta(enc.encode('openssh-key-v1\0'), s4('none'), s4('none'), s4(''), Uint8Array.of(0, 0, 0, 1), s4(blob), s4(dentro));
  return { privada: `# chave de brinquedo do Raven.sh: so vale neste laboratorio\n${b64(tudo).match(/.{1,70}/g).join('\n')}\n`, publica: `ssh-ed25519 ${b64(blob)} ${coment}\n` };
}
export function publicaDe(privada) { try { const b = deB64(privada.replace(/^#.*$/gm, '').replace(/\s/g, '')), t = b64(b.slice(15 + 8 + 8 + 4 + 4 + 4, 15 + 8 + 8 + 4 + 4 + 4 + 51)); return b.length > 100 ? 'ssh-ed25519 ' + t : null; } catch { return null; } }
const digital = l => { const p = l.trim().split(/\s+/); try { return 'SHA256:' + b64(sha256(deB64(p[1]))).replace(/=+$/, ''); } catch { return null; } };
const ABERTA = (p, m) => `@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions ${m} for '${p}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${p}": bad permissions`;
function config(sh, alvo) { // ~/.ssh/config: o primeiro valor encontrado vale
  const t = sh.fs.get(sh.casa + '/.ssh/config')?.conteudo || '', o = { IdentityFile: [] }; let vale = true;
  for (const l of linhasDe(t)) { const m = /^\s*(\w+)[\s=]+(.+?)\s*$/.exec(l); if (!m || /^\s*#/.test(l)) continue; const k = m[1].toLowerCase(), v = m[2]; if (k === 'host') { const ps = v.split(/\s+/), casa = p => new RegExp('^' + padraoRegex([{ l: p, q: false }]) + '$').test(alvo); vale = ps.some(p => p[0] !== '!' && casa(p)) && !ps.some(p => p[0] === '!' && casa(p.slice(1))); continue; } if (!vale) continue; if (k === 'identityfile') o.IdentityFile.push(v); else o[k] ??= v; }
  return o;
}
const chaveServidor = (sh, m) => sh.maquinas[m].fs.get('/etc/ssh/ssh_host_ed25519_key.pub')?.conteudo.trim();
// negocia a entrada; chama segue(maquina, usuario) se deu certo
function conectar(sh, io, { alvo, usuario, porta, chaves = [], v, op = {} }, segue) {
  const c = config(sh, alvo), host = c.hostname || alvo, us = usuario || c.user || sh.usuario, pt = Number(porta || c.port || 22), diz = t => v && io.erro('debug1: ' + t);
  const m = Object.keys(sh.maquinas).find(k => sh.maquinas[k].nomes.includes(host)); if (!m) return io.erro(`ssh: Could not resolve hostname ${host}: Name or service not known`, 255);
  const M = sh.maquinas[m], S = M.sis.sshd || { porta: 22 }, ip = M.nomes.find(n => /^\d+\./.test(n)) || '10.0.0.12'; diz(`Connecting to ${host} [${ip}] port ${pt}.`); if (S.fora) return io.erro(`ssh: connect to host ${host} port ${pt}: Connection timed out`, 255); if (S.porta !== pt) return io.erro(`ssh: connect to host ${host} port ${pt}: Connection refused`, 255);
  const kh = sh.casa + '/.ssh/known_hosts', rot = pt === 22 ? host : `[${host}]:${pt}`, k = chaveServidor(sh, m), conhecidas = linhasDe(sh.fs.get(kh)?.conteudo || ''), n = conhecidas.findIndex(l => l.split(' ')[0].split(',').includes(rot)), fp = digital(k), par = k.split(' ').slice(0, 2).join(' ');
  if (n >= 0 && conhecidas[n].split(' ').slice(1, 3).join(' ') !== par) return io.erro(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nIT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!\nSomeone could be eavesdropping on you right now (man-in-the-middle attack)!\nIt is also possible that a host key has just been changed.\nThe fingerprint for the ED25519 key sent by the remote host is\n${fp}.\nPlease contact your system administrator.\nAdd correct host key in ${kh} to get rid of this message.\nOffending ED25519 key in ${kh}:${n + 1}\n  remove with:\n  ssh-keygen -f '${kh}' -R '${rot}'\nHost key for ${rot} has changed and you have requested strict checking.\nHost key verification failed.`, 255);
  const autentica = io2 => {
    const pads = ['id_rsa', 'id_ecdsa', 'id_ed25519'].map(x => `${sh.casa}/.ssh/${x}`), lista = [...chaves, ...(c.IdentityFile.length ? c.IdentityFile.map(x => x.replace(/^~/, sh.casa)) : chaves.length && c.identitiesonly === 'yes' ? [] : chaves.length ? [] : pads)], F = M.fs, casa = us === 'root' ? '/root' : '/home/' + us;
    const reg = (t, prio = 6) => { const s = sh.sis; sh.sis = M.sis; const h = sh.agora; sh.anotar('sshd', t, { pid: 3310 + (M.sis.pid = (M.sis.pid || 0) + 1), unidade: 'ssh.service', prio }); sh.sis = s; sh.agora = h; };
    const frouxa = [casa, casa + '/.ssh', casa + '/.ssh/authorized_keys'].map(p => [p, F.get(p)]).find(([, x]) => x && (x.modo & 0o022 || (x.dono !== us && x.dono !== 'root')));
    const aceitas = M.contas[us] && !frouxa ? linhasDe(F.get(casa + '/.ssh/authorized_keys')?.conteudo || '').map(l => /ssh-ed25519 \S+/.exec(l)?.[0]).filter(Boolean) : [];
    let tentou = false;
    for (const p of lista) {
      const abs = sh.caminho(p), no = sh.fs.get(abs); if (!no) { if (chaves.includes(p)) io2.erro(`Warning: Identity file ${p} not accessible: No such file or directory.`); diz(`identity file ${p} type -1`); continue; }
      diz(`identity file ${p} type 3`); if (no.dono === sh.usuario && no.modo & 0o077) { io2.erro(ABERTA(p, '0' + (no.modo & 0o777).toString(8))); continue; } if (!sh.pode(no, 'r')) { io2.erro(`Load key "${p}": Permission denied`); continue; }
      const pub = publicaDe(no.conteudo); if (!pub) { io2.erro(`Load key "${p}": error in libcrypto`); continue; }
      tentou = true; diz(`Offering public key: ${p} ED25519 ${digital(pub)}${chaves.includes(p) ? ' explicit' : ''}`);
      if (aceitas.includes(pub)) { diz(`Server accepts key: ${p} ED25519 ${digital(pub)}${chaves.includes(p) ? ' explicit' : ''}`); if (v) io2.erro(`Authenticated to ${host} ([${ip}]:${pt}) using "publickey".`); reg(`Accepted publickey for ${us} from 10.0.0.5 port 51422 ssh2: ED25519 ${digital(pub)}`); return segue(m, us, io2, host); }
      diz('Authentications that can continue: publickey');
    }
    if (tentou && frouxa) reg(`Authentication refused: bad ownership or modes for ${frouxa[1].tipo === 'd' ? 'directory' : 'file'} ${frouxa[0]}`); if (!M.contas[us]) reg(`Invalid user ${us} from 10.0.0.5 port 51422`); reg(`Connection closed by ${M.contas[us] ? 'authenticating' : 'invalid'} user ${us} 10.0.0.5 port 51422 [preauth]`);
    return io2.erro(`${us}@${host}: Permission denied (publickey).`, 255);
  };
  const guardar = io2 => { sh.mkdirp(pai(kh)); const no = sh.fs.get(kh), l = `${rot} ${par}\n`; if (no) no.conteudo += l; else sh.fs.set(kh, sh.novoNo('f', { conteudo: l, modo: 0o600 })); io2.erro(`Warning: Permanently added '${rot}' (ED25519) to the list of known hosts.`); };
  if (n >= 0) return autentica(io); if (/^(no|accept-new)$/.test(op.StrictHostKeyChecking || c.stricthostkeychecking || '')) { guardar(io); return autentica(io); }
  if (!io.tela || sh.mudo) return io.erro('Host key verification failed.', 255);
  const pede = t => { io.erro(t); sh.pergunta = resp => { const io2 = sh.ioTela(); if (resp === 'yes' || resp === fp) { guardar(io2); return autentica(io2); } if (resp === 'no') return io2.erro('Host key verification failed.', 255); pede("Please type 'yes', 'no' or the fingerprint: "); return 0; }; return 0; };
  return pede(`The authenticity of host '${pt === 22 ? `${host} (${ip})` : `${rot} ([${ip}]:${pt})`}' can't be established.\nED25519 key fingerprint is ${fp}.\nThis key is not known by any other names.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? `);
}
Lab.prototype.ioTela = function () { const f = this.telas(), sh = this; return { fds: f, tela: true, tty: true, sai(t, c) { f[1].w(t + '\n', c); }, cru(t) { f[1].w(t); }, erro(t, c = 1) { f[2].w(t + '\n'); return c; }, nota(t) { sh.nota(t); }, entrada: () => '' }; };
const comTela = io => { const g = Object.create(io); g.tela = !!io.fds[2].tela && !!io.fds[1].tela && !io.fds[0]; return g; };
const alvoDe = t => { const i = t.lastIndexOf('@'); return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : [null, t]; };
function ssh(a, io) {
  let { o, r } = opcoes(a, 'i:p:l:o:vtTNqF:A', {}, { ate: true });
  if (r[1]?.[0] === '-') { const d = opcoes(r.slice(1), 'i:p:l:o:vtTNqF:A', {}, { ate: true }); o = { ...o, ...d.o, '*': [...(o['*'] || []), ...(d.o['*'] || [])] }; r = [r[0], ...d.r]; } // ssh máquina -p 2222 também vale
  if (!r.length) return io.erro('usage: ssh [-i identity_file] [-p port] [-l login_name] [user@]host [command]', 255);
  const op = Object.fromEntries((o['*'] || []).filter(x => x[0] === 'o').map(x => x[1].split('='))), [us, alvo] = alvoDe(r[0]), cmd = r.slice(1), ent = io.fds[0];
  return conectar(this, comTela(io), { alvo, usuario: us || o.l, porta: o.p, chaves: (o['*'] || []).filter(x => x[0] === 'i').map(x => x[1]), v: o.v, op }, (m, u, io2) => {
    if (!cmd.length) { if (!io2.tela && !io2.fds[0]) return 0; if (io2.fds[0]) return this.naMaquina(m, u, () => this.processo(() => this.rodarTexto(io2.fds[0].resto(), io2.fds), { nome: 'bash', fds: io2.fds })); io2.sai(`Welcome to Ubuntu 24.04.2 LTS (${this.maquinas[m].host})\n`); this.entrar(m, u); return 0; }
    return this.naMaquina(m, u, () => { try { return this.processo(() => this.rodarTexto(cmd.join(' ') + '\n', { ...io2.fds, 0: ent || io2.fds[0] }), { nome: 'bash', script: 'bash', fds: io2.fds }); } catch (e) { if (e instanceof Saida) return e.codigo; if (e instanceof Servindo) return 130; throw e; } });
  });
}
function scp(a, io) {
  const { o, r } = opcoes(a, 'i:P:rpqo:vC'); if (r.length < 2) return io.erro('usage: scp [-r] [-i identity_file] [-P port] source ... target'); const parte = t => { const m = /^([^/:]+):(.*)$/.exec(t); return m ? { host: m[1], p: m[2] || '.' } : { p: t }; }, dest = parte(r.pop()), os = r.map(parte), rem = dest.host || os[0].host;
  if (!rem) return this.semErrexit(() => this.chamar(['cp', ...(o.r ? ['-r'] : []), ...r, dest.p], io.fds));
  if (dest.host) for (const x of os) if (!this.achar(x.p).no) return io.erro(`scp: stat local "${x.p}": No such file or directory`);
  const [us, alvo] = alvoDe(rem), op = Object.fromEntries((o['*'] || []).filter(x => x[0] === 'o').map(x => x[1].split('=')));
  const c = conectar(this, comTela(io), { alvo, usuario: us, porta: o.P, chaves: (o['*'] || []).filter(x => x[0] === 'i').map(x => x[1]), op }, (m, u, io2) => {
    const ler = (sh, x) => { const { abs, no, erro } = sh.achar(x.p); if (erro) return { erro: x.host ? `scp: ${x.p}: ${erro}` : `scp: ${x.p}: ${erro}` }; if (no.tipo === 'd') { if (!o.r) return { erro: x.host ? `scp: download "${x.p}": not a regular file` : `scp: local "${x.p}" is not a regular file\nscp: failed to upload file ${x.p} to ${dest.p}` }; return { nome: nomeDe(abs), itens: [...sh.fs].filter(([p]) => p === abs || p.startsWith(abs + '/')).map(([p, n]) => [p.slice(abs.length), { ...n }]) }; } if (!sh.pode(no, 'r')) return { erro: `scp: open${x.host ? '' : ' local'} "${x.p}": Permission denied` }; return { nome: nomeDe(abs), itens: [['', { ...no }]] }; };
    const gravar = (sh, L) => { const { abs, no } = sh.achar(dest.p), base = no?.tipo === 'd' ? normalizar(L.nome, abs) : abs; if (!no && (dest.p.endsWith('/') || !sh.fs.has(pai(base)))) return `scp: ${dest.host ? 'dest open' : 'open local'} "${dest.p}": No such file or directory`; for (const [q, n] of L.itens) { const p = base + q, v = sh.fs.get(p), e = v ? (v.tipo === 'f' && !sh.pode(v, 'w') ? 'Permission denied' : null) : sh.podeCriarEm(p); if (e) return `scp: ${dest.host ? 'dest open' : 'open local'} "${dest.p}": ${e}${dest.host ? `\nscp: failed to upload file ${os[0].p} to ${dest.p}` : ''}`; if (v?.tipo === 'f') { v.conteudo = n.conteudo; v.mtime = sh.agora; if (n.tam) v.tam = n.tam; } else if (!v) sh.fs.set(p, { ...sh.novoNo(n.tipo), ...(n.tipo === 'f' ? { conteudo: n.conteudo } : {}), modo: n.modo & 0o755, ...(n.tam ? { tam: n.tam } : {}) }); if (n.tipo === 'f' && io2.fds[1].tela && !o.q) avisos.push(`${nomeDe(p).padEnd(48)} 100% ${String(sh.tamanho(n)).padStart(4)}     1.2MB/s   00:00`); } };
    const avisos = []; let c2 = 0; const la = f => this.naMaquina(m, u, f);
    for (const x of os) { const L = x.host ? la(() => ler(this, x)) : ler(this, x); const e = L.erro || (dest.host ? la(() => gravar(this, L)) : gravar(this, L)); if (e) c2 = io2.erro(e); } avisos.forEach(t => io2.sai(t)); return c2;
  });
  if (c === 255) return io.erro('scp: Connection closed', 255); return c;
}
function keygen(a, io) {
  const { o, r } = opcoes(a, 't:f:N:C:lyR:b:qF:'), dono = () => `${this.usuario}@${this.host}`;
  if (o.R) { const p = this.caminho(o.f || '~/.ssh/known_hosts'), no = this.fs.get(p); if (!no) return io.erro(`Cannot stat ${p}: No such file or directory`, 255); const ls = linhasDe(no.conteudo), i = ls.findIndex(l => l.split(' ')[0].split(',').includes(o.R)); if (i < 0) return io.erro(`Host ${o.R} not found in ${p}`); io.sai(`# Host ${o.R} found: line ${i + 1}`); this.fs.set(p + '.old', { ...no }); no.conteudo = ls.filter((_, k) => k !== i).map(l => l + '\n').join(''); io.sai(`${p} updated.\nOriginal contents retained as ${p}.old`); return 0; }
  if (o.F) { const L = linhasDe(this.ler('~/.ssh/known_hosts') || ''), i = L.findIndex(l => l.split(' ')[0] === o.F); if (i < 0) return 1; io.sai(`# Host ${o.F} found: line ${i + 1}\n${L[i]}`); return 0; }
  if (o.l || o.y) { const p = o.f || `${this.casa}/.ssh/id_ed25519`, { no, erro } = this.achar(p); if (erro) return io.erro(o.l ? `ssh-keygen: ${p}: ${erro}` : `${p}: ${erro}`, 255); if (!this.pode(no, 'r')) return io.erro(`${p}: Permission denied`, 255); if (o.y) { if (no.modo & 0o077) return io.erro(ABERTA(p, '0' + (no.modo & 0o777).toString(8)), 255); const pub = publicaDe(no.conteudo); if (!pub) return io.erro(`Load key "${p}": error in libcrypto`, 255); io.sai(pub); return 0; } const L = linhasDe(no.conteudo).map(l => /ssh-ed25519 (\S+)\s*(.*)/.exec(l)).filter(Boolean); if (!L.length) { const pub = publicaDe(no.conteudo); if (!pub) return io.erro(`${p} is not a public key file.`, 255); L.push([pub, pub.split(' ')[1], 'no comment']); } for (const l of L) io.sai(`256 ${digital('x ' + l[1])} ${l[2] || 'no comment'} (ED25519)`); return 0; }
  if (o.t && o.t !== 'ed25519') throw new SemOpcao(`-t ${o.t}`);
  const cria = (io2, p) => { const abs = this.caminho(p), e = this.podeCriarEm(abs); if (e) return io2.erro(`Saving key "${p}" failed: ${e}`); const par = parDeChaves(`${abs}${this.host}${this.agora}`, o.C ?? dono()); this.fs.set(abs, this.novoNo('f', { conteudo: par.privada, modo: 0o600 })); this.fs.set(abs + '.pub', this.novoNo('f', { conteudo: par.publica })); if (!o.q) io2.sai(`Your identification has been saved in ${p}\nYour public key has been saved in ${p}.pub\nThe key fingerprint is:\n${digital(par.publica)} ${o.C ?? dono()}`); return 0; };
  const senha = (io2, p) => { if (o.N != null || !io.fds[1].tela || this.mudo) { return cria(io2, p); } io2.sai('Enter passphrase (empty for no passphrase): '); this.pergunta = () => { this.ioTela().sai('Enter same passphrase again: '); this.pergunta = () => cria(this.ioTela(), p); return 0; }; return 0; };
  const existe = (io2, p) => { if (!this.fs.has(this.caminho(p))) { const d = pai(this.caminho(p)); if (!this.fs.has(d) && d === this.casa + '/.ssh') { this.mkdirp(d); this.fs.get(d).modo = 0o700; } return senha(io2, p); } io2.sai(`${p} already exists.`); if (!io.fds[1].tela || this.mudo) { io2.sai('Overwrite (y/n)? '); return 1; } io2.sai('Overwrite (y/n)? '); this.pergunta = x => /^y/i.test(x) ? senha(this.ioTela(), p) : 1; return 0; };
  if (!o.q) io.sai('Generating public/private ed25519 key pair.'); const pad = `${this.casa}/.ssh/id_ed25519`; if (o.f) return existe(io, o.f); if (!io.fds[1].tela || this.mudo) return existe(io, pad); io.sai(`Enter file in which to save the key (${pad}): `); this.pergunta = x => existe(this.ioTela(), x || pad); return 0;
}
registrar({
  comandos: {
    ssh, scp, 'ssh-keygen': keygen,
    'ssh-copy-id'(a, io) { const { o, r } = opcoes(a, 'i:p:'), p = (o.i || '~/.ssh/id_ed25519').replace(/(\.pub)?$/, '.pub'), t = this.ler(p); if (!t) return io.erro(`/usr/bin/ssh-copy-id: ERROR: failed to open ID file '${p}': No such file`); const c = this.semErrexit(() => this.chamar(['ssh', ...(o.p ? ['-p', o.p] : []), r[0], `umask 077 2>/dev/null; mkdir -p .ssh; echo '${t.trim()}' >> .ssh/authorized_keys`], io.fds)); if (c) return 1; io.sai(`\nNumber of key(s) added: 1\n\nNow try logging into the machine, with: "ssh '${r[0]}'"\nand check to make sure that only the key(s) you wanted were added.\n`); return 0; },
  },
  iniciar(sh, c) { // chaves: { "~/.ssh/id_ed25519": "comentário" }; sshd: { porta }
    if (c.sshd) { sh.sis.sshd = { porta: 22, ...c.sshd }; const k = parDeChaves('servidor ' + (c.sshd.chave || c.host), 'root@' + c.host); sh.mkdirp('/etc/ssh', 'root'); sh.fs.set('/etc/ssh/ssh_host_ed25519_key.pub', sh.novoNo('f', { conteudo: k.publica, dono: 'root' })); sh.fs.set('/etc/ssh/ssh_host_ed25519_key', sh.novoNo('f', { conteudo: k.privada, dono: 'root', modo: 0o600 })); sh.sis.procs.push({ pid: 812, ppid: 1, usuario: 'root', cmd: 'sshd: /usr/sbin/sshd -D [listener]', cpu: 0, mem: 0.2, estado: 'Ss', tty: '?', inicio: sh.agora - 36e8, escuta: sh.sis.sshd.porta }); }
    for (const [p, com] of Object.entries(c.chaves || {})) { const abs = sh.caminho(p), k = parDeChaves(com, com); sh.mkdirp(pai(abs)); const d = sh.fs.get(pai(abs)); if (/\/\.ssh$/.test(pai(abs))) d.modo = 0o700; sh.fs.set(abs, sh.novoNo('f', { conteudo: k.privada, modo: 0o600 })); sh.fs.set(abs + '.pub', sh.novoNo('f', { conteudo: k.publica })); }
  },
  // aceita: ["raven@centro"] em authorized_keys, pelo comentário da chave; conhece: máquinas já em known_hosts ("nome" ou "nome=chave antiga")
  mundo(sh, c) {
    for (const [n, m] of Object.entries(c.maquinas || {})) for (const [us, L] of Object.entries(m.aceita || {})) { const F = sh.maquinas[n].fs, casa = us === 'root' ? '/root' : '/home/' + us; for (const p of [casa, casa + '/.ssh']) if (!F.has(p)) F.set(p, { tipo: 'd', modo: p.endsWith('.ssh') ? 0o700 : 0o755, dono: us, grupo: us, mtime: sh.agora }); F.set(casa + '/.ssh/authorized_keys', { tipo: 'f', conteudo: L.map(x => parDeChaves(x, x).publica).join(''), modo: 0o600, dono: us, grupo: us, mtime: sh.agora }); }
    if (c.conhece) { const t = c.conhece.map(x => { const [h, velha] = x.split('='); const m = Object.keys(sh.maquinas).find(k => sh.maquinas[k].nomes.includes(h)); const pub = velha ? parDeChaves('servidor ' + velha, '').publica : chaveServidor(sh, m); return `${h} ${pub.split(' ').slice(0, 2).join(' ')}\n`; }).join(''); sh.mkdirp(sh.casa + '/.ssh'); sh.fs.get(sh.casa + '/.ssh').modo = 0o700; sh.fs.set(sh.casa + '/.ssh/known_hosts', sh.novoNo('f', { conteudo: t, modo: 0o600 })); }
  },
});

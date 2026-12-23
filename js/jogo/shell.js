// Raven.sh: o laboratório isolado. Um terminal simulado, sem DOM, que roda no navegador e no Node
// (testes/shell.test.mjs). Nada aqui toca a máquina de quem joga: arquivos, usuários, processos,
// repositórios Git, esteira de testes, entregas, containers e o cluster são só dados em memória.
//
// Uso: const sh = new Shell(cenario); const r = sh.rodar('ls -l'); r.linhas = [{ t: 'out'|'err'|'ok'|'info', s }]
// O cenário (conteudo/cenarios.json) descreve arquivos, permissões, processos e comandos de preparação.

const HOME = '/home/raven';
const GRUPOS = { equipe: ['raven', 'patch', 'relay'] };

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
const pai = p => p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/';
const nome = p => p.slice(p.lastIndexOf('/') + 1);
const rel = (p, base) => p === base ? '.' : p.startsWith(base === '/' ? '/' : base + '/') ? p.slice(base === '/' ? 1 : base.length + 1) : p;

// rwxr-xr-x <-> 755
export function modoTexto(m) {
  return [6, 3, 0].map(s => ((m >> s) & 4 ? 'r' : '-') + ((m >> s) & 2 ? 'w' : '-') + ((m >> s) & 1 ? 'x' : '-')).join('');
}
function aplicarChmod(modo, atual) {
  if (/^[0-7]{3}$/.test(modo)) return parseInt(modo, 8);
  let m = atual;
  for (const parte of modo.split(',')) {
    const r = parte.match(/^([ugoa]*)([+\-=])([rwx]*)$/);
    if (!r) return null;
    const quem = r[1] || 'a';
    const bits = (r[3].includes('r') ? 4 : 0) | (r[3].includes('w') ? 2 : 0) | (r[3].includes('x') ? 1 : 0);
    for (const [c, s] of [['u', 6], ['g', 3], ['o', 0]]) {
      if (!quem.includes(c) && !quem.includes('a')) continue;
      if (r[2] === '+') m |= bits << s;
      else if (r[2] === '-') m &= ~(bits << s);
      else m = (m & ~(7 << s)) | (bits << s);
    }
  }
  return m;
}

// ---------- palavras: aspas, variáveis, operadores ----------
// executar(comando): devolve a saída de $( ... ); sem ela, o trecho fica vazio.
export function separar(linha, vars = {}, executar = () => '') {
  const toks = [];
  let atual = '', tem = false, i = 0;
  const empurra = () => { if (tem) toks.push(atual); atual = ''; tem = false; };
  const expandir = (s, j) => {
    if (s.startsWith('$((', j)) {
      const f = s.indexOf('))', j);
      if (f > 0) return [String(conta(s.slice(j + 3, f), vars)), f + 2 - j];
    }
    if (s.startsWith('$(', j)) {
      let prof = 0, k = j + 1;
      for (; k < s.length; k++) { if (s[k] === '(') prof++; else if (s[k] === ')' && --prof === 0) break; }
      if (prof) throw new Error('syntax error: missing )');
      return [executar(s.slice(j + 2, k)).replace(/\n+$/, ''), k + 1 - j];
    }
    const m = s.slice(j).match(/^\$(\{(\w+)\}|([A-Za-z_]\w*|[?#@0-9]))/);
    if (!m) return [null, 0];
    const k = m[2] || m[3];
    return [vars[k] ?? '', m[0].length];
  };
  while (i < linha.length) {
    const c = linha[i];
    if (c === '\\' && i + 1 < linha.length) { atual += linha[i + 1]; tem = true; i += 2; continue; }
    if (c === "'") { const f = linha.indexOf("'", i + 1); const fim = f < 0 ? linha.length : f; atual += linha.slice(i + 1, fim); tem = true; i = fim + 1; continue; }
    if (c === '"') {
      let j = i + 1;
      while (j < linha.length && linha[j] !== '"') {
        // dentro de aspas duplas, a barra só escapa $ ` " \\ (em "a\\nb" ela fica, como no bash)
        if (linha[j] === '\\' && /[$`"\\]/.test(linha[j + 1] || '')) { atual += linha[j + 1]; j += 2; continue; }
        if (linha[j] === '$') { const [v, n] = expandir(linha, j); if (n) { atual += v; j += n; continue; } }
        atual += linha[j++];
      }
      tem = true; i = j + 1; continue;
    }
    if (c === '$') {
      const [v, n] = expandir(linha, i);
      // sem aspas, o valor é partido nos espaços, como no bash
      if (n) { String(v).split(/\s+/).forEach((x, k, l) => { if (k) empurra(); if (x) { atual += x; tem = true; } else if (l.length > 1) empurra(); }); i += n; continue; }
    }
    if (c === '#' && !tem) break;
    if (/\s/.test(c)) { empurra(); i++; continue; }
    const op = linha.slice(i).match(/^(&&|\|\||2>&1|&>|2>>|2>|>>|[|;><])/);
    if (op && !(/^2>/.test(op[1]) && tem)) { empurra(); toks.push({ op: op[1] }); i += op[1].length; continue; }
    atual += c; tem = true; i++;
  }
  empurra();
  return toks;
}

// Corta uma linha nos ; && || que estão fora de aspas e de $( ).
function cortarComandos(texto) {
  const out = [];
  let ini = 0, conector = ';', aspas = null, prof = 0;
  for (let i = 0; i <= texto.length; i++) {
    const c = texto[i];
    if (c === '\\' && aspas !== "'") { i++; continue; }
    if (aspas === "'") { if (c === "'") aspas = null; continue; }
    if (c === '(' && (texto[i - 1] === '$' || prof)) { prof++; continue; }
    if (c === ')' && prof) { prof--; continue; }
    if (prof) continue;
    if (aspas) { if (c === '"') aspas = null; continue; }
    if (c === '"' || c === "'") { aspas = c; continue; }
    if (c === '#' && (i === 0 || /\s/.test(texto[i - 1]))) { out.push({ conector, trecho: texto.slice(ini, i) }); return out; }
    const op = c === ';' ? ';' : ['&&', '||'].find(o => texto.startsWith(o, i));
    if (op || i === texto.length) { out.push({ conector, trecho: texto.slice(ini, i) }); conector = op; ini = i + (op || '').length; i = ini - 1; if (!op) break; }
  }
  if (aspas || prof) out.push({ conector, trecho: texto.slice(ini) }); // aspas sem fechar: o resto vai junto
  return out;
}

// Contas inteiras de $(( ... )): + - * / % e parênteses, com nomes de variáveis.
function conta(expr, vars) {
  const t = expr.match(/\d+|[A-Za-z_]\w*|[-+*/%()]/g) || [];
  let i = 0;
  const fator = () => {
    const x = t[i++];
    if (x === '(') { const v = soma(); i++; return v; }
    if (x === '-') return -fator();
    return /^\d/.test(x) ? Number(x) : Number(vars[x] || 0);
  };
  const produto = () => {
    let v = fator();
    while (/^[*/%]$/.test(t[i] || '')) {
      const op = t[i++], b = fator();
      if (op !== '*' && b === 0) throw new Error('division by 0');
      v = op === '*' ? v * b : op === '/' ? Math.trunc(v / b) : v % b;
    }
    return v;
  };
  const soma = () => { let v = produto(); while (/^[-+]$/.test(t[i] || '')) v = t[i++] === '+' ? v + produto() : v - produto(); return v; };
  return soma();
}

// Expressão regular básica do grep (BRE), traduzida para a do JavaScript. Com ext = true, a estendida (grep -E).
export function regexDoGrep(padrao, { ext = false, i = false } = {}) {
  const classes = { alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', punct: '!-\\/:-@\\[-`{-~' };
  let out = '';
  for (let k = 0; k < padrao.length; k++) {
    const c = padrao[k], n = padrao[k + 1];
    if (c === '[') {
      let f = k + 1;
      if (padrao[f] === '^') f++;
      if (padrao[f] === ']') f++;
      while (f < padrao.length && padrao[f] !== ']') f += padrao.startsWith('[:', f) ? Math.max(1, padrao.indexOf(':]', f) + 2 - f) : 1;
      if (f >= padrao.length) throw new Error('grep: Unmatched [, [^, [:, [., or [=');
      out += padrao.slice(k, f + 1).replace(/\\/g, '\\\\').replace(/^\[(\^?)\]/, '[$1\\]').replace(/\[:(\w+):\]/g, (_, x) => classes[x] || '');
      k = f;
    } else if (c === '\\' && n != null) {
      out += !ext && '+?|(){}'.includes(n) ? n : n === '<' || n === '>' ? '\\b' : '\\' + n;
      k++;
    } else if (!ext && ('+?|(){}'.includes(c) || (c === '*' && !out))) out += '\\' + c;
    else out += c;
  }
  return new RegExp(out, i ? 'i' : '');
}

// ---------- diferença linha a linha (LCS) ----------
export function diferenca(a, b) {
  const x = a === '' ? [] : a.replace(/\n$/, '').split('\n'), y = b === '' ? [] : b.replace(/\n$/, '').split('\n');
  const n = x.length, m = y.length;
  const t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { out.push([' ', x[i]]); i++; j++; }
    else if (j < m && (i >= n || t[i][j + 1] >= t[i + 1][j])) { out.push(['+', y[j]]); j++; }
    else { out.push(['-', x[i]]); i++; }
  }
  return out;
}

function hash(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}

const AJUDA = [
  'pwd  ls [-l] [-a]  cd  tree  cat  head  tail  wc [-l]  grep [-i -v -n -c -E]  echo  touch  mkdir [-p]  mv  cp [-r]  rm [-r]  chmod',
  'whoami  id  sudo -u <usuário> <comando>  ps [aux]  top  kill [-15|-9] <pid>  sh/bash <script>  ./script',
  'git init|status|add|commit -m|log|diff|branch|switch [-c]|merge|restore|tag',
  'ci test|run   deploy <versão>   status   rollback <versão>   docker build|run|ps|images|exec|stop|rm|volume ls',
  'kubectl apply -f|get pods|get deployments|delete pod   nano <arquivo> (editor)   clear   history   reset-lab',
];

// Separa em linhas o que veio junto com ; (if x; then y; fi), respeitando aspas, para o leitor de scripts.
function partirLinhas(texto, sempre = false) {
  const out = [];
  for (const linha of String(texto).replace(/\n$/, '').split('\n')) {
    if (!sempre && !/^\s*(if|for|while|elif|else|then|do)\b/.test(linha) || /;\s*(then|do)\s*$/.test(linha) || !linha.includes(';')) { out.push(linha); continue; }
    let atual = '', aspas = null;
    const partes = [];
    for (const c of linha) {
      if (aspas) { if (c === aspas) aspas = null; } else if (c === '"' || c === "'") aspas = c;
      if (c === ';' && !aspas) { partes.push(atual.trim()); atual = ''; } else atual += c;
    }
    partes.push(atual.trim());
    for (const p of partes) {
      const m = p.match(/^(then|do|else)\s+(.+)$/);
      if (m) out.push(m[1], m[2]); else if (p) out.push(p);
    }
  }
  return out;
}

export class Shell {
  constructor(cenario = {}) {
    this.cenario = cenario;
    this.reiniciar();
  }

  reiniciar() {
    const c = this.cenario;
    this.fs = new Map();
    this.usuario = c.usuario || 'raven';
    this.cwd = HOME;
    this.vars = { HOME, USER: this.usuario, '?': '0' };
    this.historico = [];
    this.usados = [];
    this.repos = new Map();
    this.relogio = 0;
    this.procs = (c.processos || []).map(p => ({ estado: 'S', ...p }));
    this.mortos = [];
    this.servico = c.servico ? { versao: null, historico: [], ...structuredClone(c.servico) } : null;
    this.ci = { execucoes: [] };
    this.docker = { imagens: [], containers: [], volumes: {} };
    this.k8s = { deployments: {}, seq: 0, eventos: [] };
    for (const d of ['/', '/home', HOME, '/tmp', '/srv', '/etc']) this.fs.set(d, { tipo: 'd', modo: d === '/tmp' ? 0o777 : 0o755, dono: d === HOME ? 'raven' : 'root' });
    for (const d of c.dirs || []) this.mkdirp(normalizar(d), 'raven');
    for (const [p, cont] of Object.entries(c.arquivos || {})) {
      const abs = normalizar(p);
      this.mkdirp(pai(abs), 'raven');
      this.fs.set(abs, { tipo: 'f', conteudo: String(cont), modo: 0o644, dono: 'raven' });
    }
    for (const [p, m] of Object.entries(c.modos || {})) { const n = this.fs.get(normalizar(p)); if (n) n.modo = parseInt(m, 8); }
    for (const [p, d] of Object.entries(c.donos || {})) { const n = this.fs.get(normalizar(p)); if (n) n.dono = d; }
    for (const cmd of c.preparar || []) this.rodar(cmd, { silencioso: true });
    this.cwd = c.cwd ? normalizar(c.cwd) : HOME;
    this.historico = []; this.usados = []; this.vars['?'] = '0';
    this.ultima = null;
  }

  mkdirp(p, dono = this.usuario) {
    const partes = p.split('/').filter(Boolean);
    let atual = '';
    for (const s of partes) {
      atual += '/' + s;
      if (!this.fs.has(atual)) this.fs.set(atual, { tipo: 'd', modo: 0o755, dono });
    }
  }

  filhos(dir, ocultos = false) {
    const pref = dir === '/' ? '/' : dir + '/';
    const out = [];
    for (const p of this.fs.keys()) {
      if (p !== dir && p.startsWith(pref) && !p.slice(pref.length).includes('/')) {
        if (!ocultos && nome(p).startsWith('.')) continue;
        out.push(p);
      }
    }
    return out.sort((a, b) => nome(a).localeCompare(nome(b)));
  }

  // permissões: dono, grupo "equipe", outros. root (via sudo sem -u) ignora.
  pode(no, acao, usuario = this.usuario) {
    if (usuario === 'root' || !no) return true;
    const bit = acao === 'r' ? 4 : acao === 'w' ? 2 : 1;
    if (no.dono === usuario) return !!((no.modo >> 6) & bit);
    if ((GRUPOS.equipe.includes(usuario)) && GRUPOS.equipe.includes(no.dono)) return !!((no.modo >> 3) & bit);
    return !!(no.modo & bit);
  }

  ler(p) { const n = this.fs.get(normalizar(p, this.cwd)); return n && n.tipo === 'f' ? n.conteudo : null; }
  escrever(p, conteudo) {
    const abs = normalizar(p, this.cwd);
    this.mkdirp(pai(abs));
    const n = this.fs.get(abs);
    if (n && n.tipo === 'f') n.conteudo = conteudo;
    else this.fs.set(abs, { tipo: 'f', conteudo, modo: 0o644, dono: this.usuario });
  }
  existe(p) { return this.fs.has(normalizar(p, this.cwd)); }

  glob(padrao) {
    if (!/[*?]/.test(padrao)) return [padrao];
    const abs = normalizar(padrao, this.cwd);
    const dir = pai(abs), pad = nome(abs);
    const re = new RegExp('^' + pad.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    const achados = this.filhos(dir).filter(p => re.test(nome(p)));
    if (!achados.length) return [padrao];
    const relativo = !padrao.startsWith('/') && !padrao.startsWith('~');
    return achados.map(p => relativo ? rel(p, this.cwd) : p);
  }

  // ---------- execução ----------
  rodar(linha, { silencioso = false, stdin = null } = {}) {
    const texto = String(linha || '').trim();
    const linhas = [];
    if (!texto) return { linhas, codigo: 0 };
    if (!silencioso) this.historico.push(texto);
    if (/(^|;\s*)(if|for|while)\s/.test(texto)) { // if, for ou while numa linha só
      const r = { linhas, codigo: 0 };
      const passos = partirLinhas(texto, true);
      try { this.blocoScript(passos, 0, passos.length, r, { e: false }); } catch (e) { if (e?.sair == null) { linhas.push({ t: 'err', s: `bash: ${e.message}` }); r.codigo = 2; } else r.codigo = e.sair; }
      this.vars['?'] = String(r.codigo);
      this.ultima = { texto, codigo: r.codigo, linhas };
      this.relogio++;
      return r;
    }
    let codigo = 0;
    for (const { conector, trecho } of cortarComandos(texto)) {
      if (conector === '&&' && codigo !== 0) continue;
      if (conector === '||' && codigo === 0) continue;
      let r;
      try { // cada comando só é lido na hora de rodar, para enxergar as variáveis que o anterior mudou
        const toks = this.palavras(trecho);
        if (!toks.length) continue;
        r = this.pipeline(toks, stdin, silencioso);
      } catch (e) { r = this.erro(`bash: ${e.message}`, 2); }
      linhas.push(...r.linhas);
      codigo = r.codigo;
      this.vars['?'] = String(codigo);
      if (r.editor) this.ultimoEditor = r.editor;
    }
    this.ultima = { texto, codigo, linhas };
    this.relogio++;
    return { linhas, codigo, editor: this.ultimoEditor ? (() => { const e = this.ultimoEditor; this.ultimoEditor = null; return e; })() : null };
  }

  palavras(texto) {
    return separar(texto, this.vars, cmd => this.rodar(cmd, { silencioso: true }).linhas.filter(l => l.t !== 'err').map(l => l.s).join('\n'));
  }

  pipeline(toks, stdin, silencioso) {
    const partes = [[]];
    for (const t of toks) { if (t.op === '|') partes.push([]); else partes[partes.length - 1].push(t); }
    let entrada = stdin, res = { linhas: [], codigo: 0 };
    for (let k = 0; k < partes.length; k++) {
      let args = [], saida = null, erroPara = null, juntar = false, sintaxe = null, falta = null;
      const p = partes[k];
      for (let i = 0; i < p.length; i++) {
        const op = p[i].op;
        if (!op) { args.push(p[i]); continue; }
        if (op === '2>&1') { juntar = !saida; if (saida) erroPara = { modo: '>>', alvo: saida.alvo }; continue; }
        const alvo = typeof p[i + 1] === 'string' ? p[++i] : null;
        if (alvo == null) { sintaxe = 'bash: syntax error near unexpected token `newline\''; break; }
        if (op === '<') { const [c, e] = this.lerArquivo('bash', alvo); if (e) falta = e; else entrada = c; continue; }
        const r = this.abrirSaida(alvo, op.endsWith('>>'));
        if (r) { falta = r; break; }
        if (op === '&>') { saida = { modo: '>>', alvo }; erroPara = { modo: '>>', alvo }; }
        else if (op.startsWith('2')) erroPara = { modo: '>>', alvo }; else saida = { modo: '>>', alvo };
      }
      if (sintaxe) return this.erro(sintaxe, 2);
      if (falta) { res = falta; entrada = ''; continue; }
      args = args.flatMap(a => this.glob(a));
      if (!args.length) { if (saida || erroPara) { res = this.ok(); continue; } if (partes.length === 1) return res; return this.erro('bash: syntax error near unexpected token `|\'', 2); }
      if (!silencioso) this.usados.push(args[0] === 'sudo' ? args.slice(0, 4).join(' ') : args[0] === 'git' || args[0] === 'docker' || args[0] === 'kubectl' || args[0] === 'ci' ? `${args[0]} ${args[1] || ''}`.trim() : args[0]);
      res = this.comando(args, entrada);
      const ultimo = k === partes.length - 1;
      if (juntar) res = { ...res, linhas: res.linhas.map(l => l.t === 'err' ? { ...l, t: 'out' } : l) };
      let normais = res.linhas.filter(l => l.t !== 'err'), erros = res.linhas.filter(l => l.t === 'err');
      const texto = ls => ls.map(l => l.s + '\n').join('');
      if (saida) { this.acrescentar(saida.alvo, texto(normais)); normais = []; }
      if (erroPara) { this.acrescentar(erroPara.alvo, texto(erros)); erros = []; }
      if (!ultimo) { entrada = texto(normais); normais = []; }
      if (saida || erroPara || !ultimo) res = { ...res, linhas: [...normais, ...erros] };
    }
    return res;
  }

  // Prepara o arquivo de um > ou >> (cria ou esvazia). Devolve o erro, se houver.
  abrirSaida(alvo, somar) {
    const abs = normalizar(alvo, this.cwd);
    if (abs === '/dev/null') return null;
    const no = this.fs.get(abs), dir = this.fs.get(pai(abs));
    if (no?.tipo === 'd') return this.erro(`bash: ${alvo}: Is a directory`);
    if (!dir) return this.erro(`bash: ${alvo}: No such file or directory`);
    if (!this.pode(no || dir, 'w')) return this.erro(`bash: ${alvo}: Permission denied`);
    if (!no || !somar) this.escrever(abs, '');
    return null;
  }
  acrescentar(alvo, texto) {
    const abs = normalizar(alvo, this.cwd);
    if (abs !== '/dev/null') this.escrever(abs, (this.ler(abs) ?? '') + texto);
  }
  // Opção que o laboratório não faz: avisar é melhor que fingir que funcionou.
  semOpcao(cmd, op) { return this.erro(`${cmd}: option '${op}' is not available in the lab`, 2); }

  erro(s, codigo = 1) { return { linhas: [{ t: 'err', s }], codigo }; }
  ok(...ls) { return { linhas: ls.flat().map(s => typeof s === 'string' ? { t: 'out', s } : s), codigo: 0 }; }

  comando(args, stdin) {
    const [cmd, ...a] = args;
    if (cmd === '[') return this.c_test(a);
    if (/^\w+=/.test(cmd) && a.length === 0) { const [k, ...v] = cmd.split('='); this.vars[k] = v.join('='); return this.ok(); }
    if (cmd.startsWith('./') || (cmd.includes('/') && !cmd.startsWith('-'))) return this.executarScript(cmd, a, true);
    const f = this['c_' + cmd.replace(/-/g, '_')];
    if (typeof f === 'function' && !['c_'].includes(cmd)) return f.call(this, a, stdin);
    return this.erro(`${cmd}: command not found`, 127);
  }

  // ----- navegação -----
  c_pwd() { return this.ok(this.cwd); }
  c_whoami() { return this.ok(this.usuario); }
  c_id() { return this.ok(`uid=1000(${this.usuario}) groups=${GRUPOS.equipe.includes(this.usuario) ? 'equipe' : this.usuario}`); }
  c_clear() { return { linhas: [{ t: 'limpar', s: '' }], codigo: 0 }; }
  c_history() { return this.ok(this.historico.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`)); }
  c_help() { return this.ok(AJUDA); }
  c_ajuda() { return this.ok(AJUDA); }
  c_reset_lab() { this.reiniciar(); return { linhas: [{ t: 'info', s: 'lab reset: everything is back to the start of this step.' }], codigo: 0 }; }
  c_echo(a) {
    let e = false;
    while (/^-[neE]+$/.test(a[0] || '')) { if (/e/.test(a[0])) e = true; a = a.slice(1); }
    const t = a.join(' ');
    return this.ok(e ? t.replace(/\\([nt\\])/g, (_, c) => ({ n: '\n', t: '\t' }[c] || '\\')).split('\n') : t);
  }
  c_true() { return this.ok(); }
  c_false() { return { linhas: [], codigo: 1 }; }
  c_exit(a) { return { linhas: [], codigo: Number(a[0] || 0), sair: true }; }

  c_cd(a) {
    const alvo = normalizar(a[0] ?? '~', this.cwd);
    const n = this.fs.get(alvo);
    if (!n) return this.erro(`bash: cd: ${a[0]}: No such file or directory`);
    if (n.tipo !== 'd') return this.erro(`bash: cd: ${a[0]}: Not a directory`);
    if (!this.pode(n, 'x')) return this.erro(`bash: cd: ${a[0]}: Permission denied`);
    this.cwd = alvo;
    return this.ok();
  }

  c_ls(a) {
    const flags = a.filter(x => x.startsWith('-')).join('');
    const alvos = a.filter(x => !x.startsWith('-'));
    const longo = flags.includes('l'), todos = flags.includes('a');
    const out = [];
    for (const alvo of alvos.length ? alvos : ['.']) {
      const abs = normalizar(alvo, this.cwd);
      const n = this.fs.get(abs);
      if (!n) { out.push({ t: 'err', s: `ls: cannot access '${alvo}': No such file or directory` }); continue; }
      if (n.tipo === 'd' && !this.pode(n, 'r')) { out.push({ t: 'err', s: `ls: cannot open directory '${alvo}': Permission denied` }); continue; }
      const itens = n.tipo === 'd' ? this.filhos(abs, todos) : [abs];
      if (alvos.length > 1) out.push({ t: 'out', s: `${alvo}:` });
      if (longo) {
        for (const p of itens) {
          const m = this.fs.get(p);
          const tam = m.tipo === 'f' ? m.conteudo.length : 4096;
          out.push({ t: 'out', s: `${m.tipo === 'd' ? 'd' : '-'}${modoTexto(m.modo)} ${m.dono.padEnd(6)} ${String(tam).padStart(5)} ${nome(p)}${m.tipo === 'd' ? '/' : ''}`, cls: m.tipo === 'd' ? 'dir' : (m.modo & 0o111 ? 'exe' : '') });
        }
      } else if (itens.length) {
        out.push({ t: 'out', s: itens.map(p => nome(p) + (this.fs.get(p).tipo === 'd' ? '/' : '')).join('  ') });
      }
    }
    return { linhas: out, codigo: out.some(l => l.t === 'err') ? 2 : 0 };
  }

  arvore(dir, prefixo = '', out = [], prof = 0) {
    const fs = this.filhos(dir);
    fs.forEach((p, i) => {
      const ult = i === fs.length - 1;
      const d = this.fs.get(p).tipo === 'd';
      out.push(prefixo + (ult ? '└── ' : '├── ') + nome(p) + (d ? '/' : ''));
      if (d && prof < 6) this.arvore(p, prefixo + (ult ? '    ' : '│   '), out, prof + 1);
    });
    return out;
  }
  c_tree(a) {
    const alvo = normalizar(a.find(x => !x.startsWith('-')) || '.', this.cwd);
    if (!this.fs.has(alvo)) return this.erro(`${a[0]} [error opening dir]`);
    return this.ok([a[0] || '.', ...this.arvore(alvo)]);
  }

  lerArquivo(cmd, alvo) {
    const abs = normalizar(alvo, this.cwd);
    const n = this.fs.get(abs);
    if (!n) return [null, this.erro(`${cmd}: ${alvo}: No such file or directory`)];
    if (n.tipo === 'd') return [null, this.erro(`${cmd}: ${alvo}: Is a directory`)];
    if (!this.pode(n, 'r')) return [null, this.erro(`${cmd}: ${alvo}: Permission denied`)];
    return [n.conteudo, null];
  }
  linhasDe(texto) { return texto === '' ? [] : texto.replace(/\n$/, '').split('\n'); }

  c_cat(a, stdin) {
    if (!a.length) return this.ok(this.linhasDe(stdin ?? ''));
    const out = [];
    for (const f of a) { const [c, e] = this.lerArquivo('cat', f); if (e) return { linhas: [...out, ...e.linhas], codigo: 1 }; out.push(...this.linhasDe(c)); }
    return this.ok(out);
  }
  cabecaCauda(cmd, a, stdin, fim) {
    let n = 10; const arqs = [];
    for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = Number(a[++i]); else if (/^-\d+$/.test(a[i])) n = Number(a[i].slice(1)); else arqs.push(a[i]); }
    let texto = stdin ?? '';
    if (arqs.length) { const [c, e] = this.lerArquivo(cmd, arqs[0]); if (e) return e; texto = c; }
    const ls = this.linhasDe(texto);
    return this.ok(fim ? ls.slice(-n) : ls.slice(0, n));
  }
  c_head(a, s) { return this.cabecaCauda('head', a, s, false); }
  c_tail(a, s) { return this.cabecaCauda('tail', a, s, true); }
  c_wc(a, stdin) {
    const flags = a.filter(x => /^-./.test(x)).join('').replace(/-/g, ''), arqs = a.filter(x => !/^-./.test(x));
    const ruim = [...flags].find(c => !'lwcm'.includes(c));
    if (ruim) return this.semOpcao('wc', '-' + ruim);
    const quais = flags || 'lwc', out = [], tot = [0, 0, 0, 0];
    const medir = t => [t.split('\n').length - 1, t.split(/\s+/).filter(Boolean).length, [...t].length, new TextEncoder().encode(t).length];
    const itens = [];
    let codigo = 0;
    if (!arqs.length) itens.push([medir(stdin ?? ''), '']);
    for (const f of arqs) {
      const [c, e] = this.lerArquivo('wc', f);
      if (e) { itens.push(e.linhas[0]); codigo = 1; continue; }
      const m = medir(c); m.forEach((x, i) => { tot[i] += x; });
      itens.push([m, f]);
    }
    if (arqs.length > 1) itens.push([tot, 'total']);
    const cols = [...'lwmc'].filter(c => quais.includes(c)).map(c => 'lwmc'.indexOf(c));
    const larg = cols.length === 1 && arqs.length < 2 ? 1 : arqs.length ? String(tot[3]).length : 7;
    for (const it of itens) out.push(Array.isArray(it) ? cols.map(i => String(it[0][i]).padStart(larg)).join(' ') + (it[1] ? ' ' + it[1] : '') : it);
    return { linhas: out.map(s => typeof s === 'string' ? { t: 'out', s } : s), codigo };
  }
  c_grep(a, stdin) {
    const flags = a.filter(x => /^-[A-Za-z]+$/.test(x)).join('').replace(/-/g, '');
    const [pad, ...arqs] = a.filter(x => !/^-[A-Za-z]+$/.test(x));
    const ruim = [...flags].find(c => !'invcEFlqhH'.includes(c));
    if (ruim) return this.semOpcao('grep', '-' + ruim);
    if (pad == null) return this.erro('Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
    const tem = c => flags.includes(c);
    let re;
    try { re = regexDoGrep(tem('F') ? pad.replace(/[.*[\]^$\\]/g, '\\$&') : pad, { ext: tem('E'), i: tem('i') }); }
    catch (e) { return this.erro(/^grep/.test(e.message) ? e.message : 'grep: Invalid regular expression', 2); }
    const rotulo = (arqs.length > 1 || tem('H')) && !tem('h');
    const out = [];
    let achou = false, erro = false;
    const procurar = (texto, nomeArq) => {
      const pre = rotulo ? `${nomeArq}:` : '';
      const casam = this.linhasDe(texto).map((l, i) => [l, i + 1]).filter(([l]) => re.test(l) !== tem('v'));
      if (casam.length) achou = true;
      if (tem('q')) return;
      if (tem('l')) { if (casam.length) out.push(nomeArq); }
      else if (tem('c')) out.push(pre + casam.length);
      else for (const [l, i] of casam) out.push(pre + (tem('n') ? `${i}:` : '') + l);
    };
    if (!arqs.length) procurar(stdin ?? '', '(standard input)');
    for (const f of arqs) {
      const [c, e] = this.lerArquivo('grep', f);
      if (e) { out.push(e.linhas[0]); erro = true; } else procurar(c, f);
    }
    return { linhas: out.map(s => typeof s === 'string' ? { t: 'out', s } : s), codigo: erro ? 2 : achou ? 0 : 1 };
  }

  // ----- arquivos -----
  podeEscreverEm(dir) { return this.pode(this.fs.get(dir), 'w'); }
  c_touch(a) {
    for (const f of a) {
      const abs = normalizar(f, this.cwd);
      if (!this.fs.has(pai(abs))) return this.erro(`touch: cannot touch '${f}': No such file or directory`);
      if (!this.fs.has(abs)) {
        if (!this.podeEscreverEm(pai(abs))) return this.erro(`touch: cannot touch '${f}': Permission denied`);
        this.fs.set(abs, { tipo: 'f', conteudo: '', modo: 0o644, dono: this.usuario });
      }
    }
    return this.ok();
  }
  c_mkdir(a) {
    const p = a.includes('-p');
    for (const d of a.filter(x => x !== '-p')) {
      const abs = normalizar(d, this.cwd);
      if (this.fs.has(abs)) { if (p) continue; return this.erro(`mkdir: cannot create directory '${d}': File exists`); }
      if (!p && !this.fs.has(pai(abs))) return this.erro(`mkdir: cannot create directory '${d}': No such file or directory`);
      if (this.fs.has(pai(abs)) && !this.podeEscreverEm(pai(abs))) return this.erro(`mkdir: cannot create directory '${d}': Permission denied`);
      this.mkdirp(abs);
    }
    return this.ok();
  }
  copiarArvore(de, para, mover) {
    const lista = [...this.fs.keys()].filter(p => p === de || p.startsWith(de + '/'));
    for (const p of lista) {
      const n = this.fs.get(p);
      this.fs.set(para + p.slice(de.length), { ...n });
      if (mover) this.fs.delete(p);
    }
  }
  moverOuCopiar(cmd, a) {
    const recursivo = a.some(x => /^-[a-z]*r/i.test(x));
    const args = a.filter(x => !x.startsWith('-'));
    if (args.length < 2) return this.erro(`${cmd}: missing destination file operand after '${args[0] || ''}'`);
    const destino = args.pop();
    const absDest = normalizar(destino, this.cwd);
    const destDir = this.fs.get(absDest)?.tipo === 'd';
    if (args.length > 1 && !destDir) return this.erro(`${cmd}: target '${destino}' is not a directory`);
    for (const o of args) {
      const abs = normalizar(o, this.cwd);
      const n = this.fs.get(abs);
      if (!n) return this.erro(`${cmd}: cannot stat '${o}': No such file or directory`);
      if (cmd === 'cp' && n.tipo === 'd' && !recursivo) return this.erro(`cp: -r not specified; omitting directory '${o}'`);
      const final = destDir ? normalizar(nome(abs), absDest) : absDest;
      if (!this.fs.has(pai(final))) return this.erro(`${cmd}: cannot create '${destino}': No such file or directory`);
      if (!this.podeEscreverEm(pai(final)) || (cmd === 'mv' && !this.podeEscreverEm(pai(abs)))) return this.erro(`${cmd}: cannot ${cmd === 'mv' ? 'move' : 'copy'} '${o}': Permission denied`);
      if (final === abs || final.startsWith(abs + '/')) return this.erro(`${cmd}: cannot move '${o}' to a subdirectory of itself`);
      this.copiarArvore(abs, final, cmd === 'mv');
    }
    return this.ok();
  }
  c_mv(a) { return this.moverOuCopiar('mv', a); }
  c_cp(a) { return this.moverOuCopiar('cp', a); }
  c_rm(a) {
    const recursivo = a.some(x => /^-[a-z]*r/i.test(x));
    for (const f of a.filter(x => !x.startsWith('-'))) {
      const abs = normalizar(f, this.cwd);
      const n = this.fs.get(abs);
      if (!n) return this.erro(`rm: cannot remove '${f}': No such file or directory`);
      if (abs === '/' || abs === HOME) return this.erro(`rm: refusing to remove '${f}' (protected in the lab)`);
      if (n.tipo === 'd' && !recursivo) return this.erro(`rm: cannot remove '${f}': Is a directory`);
      if (!this.podeEscreverEm(pai(abs))) return this.erro(`rm: cannot remove '${f}': Permission denied`);
      for (const p of [...this.fs.keys()]) if (p === abs || p.startsWith(abs + '/')) this.fs.delete(p);
    }
    return this.ok();
  }
  c_rmdir(a) {
    for (const f of a) {
      const abs = normalizar(f, this.cwd);
      if (this.fs.get(abs)?.tipo !== 'd') return this.erro(`rmdir: failed to remove '${f}': Not a directory`);
      if (this.filhos(abs, true).length) return this.erro(`rmdir: failed to remove '${f}': Directory not empty`);
      this.fs.delete(abs);
    }
    return this.ok();
  }
  c_chmod(a) {
    const recursivo = a.includes('-R');
    const [modo, ...alvos] = a.filter(x => x !== '-R');
    if (!modo || !alvos.length) return this.erro("chmod: missing operand");
    const arqs = recursivo ? alvos.flatMap(f => { const base = normalizar(f, this.cwd); return [f, ...[...this.fs.keys()].filter(p => p.startsWith(base + '/'))]; }) : alvos;
    for (const f of arqs) {
      const n = this.fs.get(normalizar(f, this.cwd));
      if (!n) return this.erro(`chmod: cannot access '${f}': No such file or directory`);
      if (n.dono !== this.usuario && this.usuario !== 'root') return this.erro(`chmod: changing permissions of '${f}': Operation not permitted`);
      const novo = aplicarChmod(modo, n.modo);
      if (novo == null) return this.erro(`chmod: invalid mode: '${modo}'`);
      n.modo = novo;
    }
    return this.ok();
  }
  c_nano(a) {
    if (!a[0]) return this.erro('nano: which file? e.g. nano notes.txt');
    const abs = normalizar(a[0], this.cwd);
    const n = this.fs.get(abs);
    if (n && n.tipo === 'd') return this.erro(`nano: ${a[0]}: Is a directory`);
    if (!n && !this.fs.has(pai(abs))) return this.erro(`nano: ${a[0]}: No such file or directory`);
    if (n && !this.pode(n, 'r')) return this.erro(`nano: ${a[0]}: Permission denied`);
    return { linhas: [{ t: 'info', s: `opening ${a[0]} in the editor…` }], codigo: 0, editor: abs };
  }
  c_vim(a) { return this.c_nano(a); }
  c_editar(a) { return this.c_nano(a); }

  c_sudo(a) {
    let usuario = 'root', resto = a;
    if (a[0] === '-u') { usuario = a[1]; resto = a.slice(2); }
    if (!resto.length) return this.erro('usage: sudo [-u user] command');
    if (!['root', 'raven', 'patch', 'relay', 'visitante'].includes(usuario)) return this.erro(`sudo: unknown user ${usuario}`);
    const antes = this.usuario;
    this.usuario = usuario;
    try { return this.comando(resto); } finally { this.usuario = antes; }
  }

  // ----- processos -----
  c_ps(a) {
    const out = ['  PID USER     %CPU %MEM STAT COMMAND'];
    for (const p of this.procs) out.push(`${String(p.pid).padStart(5)} ${p.usuario.padEnd(8)} ${String(p.cpu.toFixed(1)).padStart(4)} ${String(p.mem.toFixed(1)).padStart(4)} ${p.estado.padEnd(4)} ${p.cmd}`);
    if (!a.length) out.push({ t: 'info', s: 'lab shortcut: on a real Linux, plain ps shows only this terminal. Use ps aux to see everyone\'s.' });
    return this.ok(out);
  }
  c_top() {
    const total = this.procs.reduce((s, p) => s + p.cpu, 0);
    const out = [`load: ${(total / 100).toFixed(2)}   tasks: ${this.procs.length}   (snapshot: top in the lab shows one frame)`, '  PID USER     %CPU %MEM COMMAND'];
    for (const p of [...this.procs].sort((x, y) => y.cpu - x.cpu)) out.push(`${String(p.pid).padStart(5)} ${p.usuario.padEnd(8)} ${String(p.cpu.toFixed(1)).padStart(4)} ${String(p.mem.toFixed(1)).padStart(4)} ${p.cmd}`);
    return this.ok(out);
  }
  c_kill(a) {
    let sinal = 15;
    const pids = [];
    for (const x of a) {
      if (/^-(9|KILL|SIGKILL)$/i.test(x)) sinal = 9;
      else if (/^-(15|TERM|SIGTERM)$/i.test(x)) sinal = 15;
      else if (/^-(2|INT|SIGINT)$/i.test(x)) sinal = 2;
      else if (/^\d+$/.test(x)) pids.push(Number(x));
      else return this.erro(`kill: ${x}: invalid signal or pid`);
    }
    if (!pids.length) return this.erro('kill: usage: kill [-15|-9] pid');
    const out = [];
    for (const pid of pids) {
      const i = this.procs.findIndex(p => p.pid === pid);
      if (i < 0) { out.push({ t: 'err', s: `kill: (${pid}) - No such process` }); continue; }
      const p = this.procs[i];
      if (p.usuario !== this.usuario && this.usuario !== 'root') { out.push({ t: 'err', s: `kill: (${pid}) - Operation not permitted` }); continue; }
      if (sinal !== 9 && p.ignoraTerm) { out.push({ t: 'info', s: `(${pid} received SIGTERM but is stuck and ignored it)` }); p.ignorouTerm = true; continue; }
      this.procs.splice(i, 1);
      this.mortos.push({ ...p, sinal });
      if (sinal === 9 && p.salvaAoSair) out.push({ t: 'info', s: `(${p.cmd} was killed with SIGKILL and could not save its work)` });
    }
    return { linhas: out, codigo: out.some(l => l.t === 'err') ? 1 : 0 };
  }

  // ----- scripts -----
  c_sh(a) { return a[0] ? this.executarScript(a[0], a.slice(1), false) : this.erro('sh: which script? e.g. sh backup.sh'); }
  c_bash(a) { return this.c_sh(a); }
  c_test(a) { return { linhas: [], codigo: this.testar(a) ? 0 : 1 }; }
  testar(a) {
    if (a[a.length - 1] === ']') a = a.slice(0, -1);
    if (a[0] === '!') return !this.testar(a.slice(1));
    if (a.length === 2) {
      const [op, x] = a;
      const n = this.fs.get(normalizar(x, this.cwd));
      if (op === '-f') return n?.tipo === 'f';
      if (op === '-d') return n?.tipo === 'd';
      if (op === '-e') return !!n;
      if (op === '-x') return !!n && this.pode(n, 'x');
      if (op === '-z') return x === '';
      if (op === '-n') return x !== '';
    }
    if (a.length === 3) {
      const [x, op, y] = a;
      if (op === '=' || op === '==') return x === y;
      if (op === '!=') return x !== y;
      const nx = Number(x), ny = Number(y);
      if (op === '-eq') return nx === ny; if (op === '-ne') return nx !== ny;
      if (op === '-gt') return nx > ny; if (op === '-lt') return nx < ny;
      if (op === '-ge') return nx >= ny; if (op === '-le') return nx <= ny;
    }
    if (a.length === 1) return a[0] !== '';
    return false;
  }

  executarScript(caminho, args, direto) {
    const abs = normalizar(caminho, this.cwd);
    const n = this.fs.get(abs);
    if (!n) return this.erro(`bash: ${caminho}: No such file or directory`, 127);
    if (n.tipo === 'd') return this.erro(`bash: ${caminho}: Is a directory`, 126);
    if (direto && !this.pode(n, 'x')) return this.erro(`bash: ${caminho}: Permission denied`, 126);
    if (!this.pode(n, 'r')) return this.erro(`bash: ${caminho}: Permission denied`, 126);
    const salvos = { ...this.vars };
    args.forEach((v, i) => { this.vars[String(i + 1)] = v; });
    for (let i = args.length + 1; i <= 9; i++) delete this.vars[String(i)];
    this.vars['#'] = String(args.length);
    this.vars['0'] = caminho;
    const linhas = partirLinhas(n.conteudo);
    const r = { linhas: [], codigo: 0 };
    try { this.blocoScript(linhas, 0, linhas.length, r, { e: false }); }
    catch (e) { if (e && e.sair != null) r.codigo = e.sair; else { r.linhas.push({ t: 'err', s: `${caminho}: ${e.message || e}` }); r.codigo = 2; } }
    const posicionais = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '#', '0'];
    for (const k of posicionais) { if (k in salvos) this.vars[k] = salvos[k]; else delete this.vars[k]; }
    return r;
  }

  // interpreta linhas [ini, fim) com if/elif/else/fi, for e while/do/done e exit
  blocoScript(ls, ini, fim, r, opc, guarda = { n: 0 }) {
    let i = ini;
    while (i < fim) {
      if (++guarda.n > 500) throw new Error('script too long for the lab (possible endless loop)');
      const linha = ls[i].trim();
      if (!linha || linha.startsWith('#')) { i++; continue; }
      if (/^set\s+-e\b/.test(linha)) { opc.e = true; i++; continue; }
      if (/^if\s/.test(linha)) {
        const fiAt = this.acharFim(ls, i, fim, /^if\s/, /^fi\b/);
        const ramos = [];
        let cond = linha.replace(/^if\s+/, '').replace(/;\s*then\s*$/, '');
        let inicio = i + 1, k = i + 1, prof = 0;
        if (!/then\s*$/.test(linha)) { if (/^then\b/.test(ls[k]?.trim())) { inicio = ++k; } }
        for (; k < fiAt; k++) {
          const l = ls[k].trim();
          if (/^if\s/.test(l)) prof++;
          else if (/^fi\b/.test(l)) prof--;
          else if (prof === 0 && /^(elif\s|else\b)/.test(l)) {
            ramos.push({ cond, ini: inicio, fim: k });
            cond = /^else/.test(l) ? null : l.replace(/^elif\s+/, '').replace(/;\s*then\s*$/, '');
            inicio = k + 1;
          }
        }
        ramos.push({ cond, ini: inicio, fim: fiAt });
        for (const ramo of ramos) {
          const passa = ramo.cond == null || this.rodar(ramo.cond, { silencioso: true }).codigo === 0;
          if (passa) { this.blocoScript(ls, ramo.ini, ramo.fim, r, opc, guarda); break; }
        }
        i = fiAt + 1; continue;
      }
      const mFor = linha.match(/^for\s+(\w+)\s+in\s+(.*?);?\s*(do)?\s*$/);
      if (mFor) {
        const doneAt = this.acharFim(ls, i, fim, /^(for|while)\s/, /^done\b/);
        const corpoIni = mFor[3] ? i + 1 : i + 2;
        const itens = this.palavras(mFor[2]).filter(x => typeof x === 'string').flatMap(x => this.glob(x));
        for (const it of itens) { this.vars[mFor[1]] = it; this.blocoScript(ls, corpoIni, doneAt, r, opc, guarda); }
        i = doneAt + 1; continue;
      }
      const mWhile = linha.match(/^while\s+(.*?)\s*;?\s*(do)?\s*$/);
      if (mWhile) {
        const doneAt = this.acharFim(ls, i, fim, /^(for|while)\s/, /^done\b/);
        const corpoIni = mWhile[2] ? i + 1 : i + 2;
        // while read x; do ... done < arquivo: uma linha por volta
        const le = mWhile[1].match(/^(?:IFS=\s*)?read\s+(?:-r\s+)?(\w+)$/), de = ls[doneAt].trim().match(/^done\s*<\s*(\S+)$/);
        if (le) {
          if (!de) throw new Error("'while read' needs 'done < file' in the lab");
          const [c, e] = this.lerArquivo('bash', this.palavras(de[1])[0] || '');
          if (e) { r.linhas.push(...e.linhas); r.codigo = 1; } else for (const l of this.linhasDe(c)) { this.vars[le[1]] = l.trim(); this.blocoScript(ls, corpoIni, doneAt, r, opc, guarda); }
        } else while (this.rodar(mWhile[1], { silencioso: true }).codigo === 0) { guarda.n++; this.blocoScript(ls, corpoIni, doneAt, r, opc, guarda); }
        i = doneAt + 1; continue;
      }
      const mExit = linha.match(/^exit(?:\s+(\d+))?\s*$/);
      if (mExit) { r.codigo = Number(mExit[1] || 0); throw { sair: r.codigo }; }
      const res = this.rodar(linha, { silencioso: true });
      this.vars['?'] = String(res.codigo);
      r.linhas.push(...res.linhas);
      r.codigo = res.codigo;
      if (opc.e && res.codigo !== 0) throw { sair: res.codigo };
      i++;
    }
  }
  acharFim(ls, i, fim, abre, fecha) {
    let prof = 0;
    for (let k = i; k < fim; k++) {
      const l = ls[k].trim();
      if (abre.test(l)) prof++;
      if (fecha.test(l)) { prof--; if (prof === 0) return k; }
    }
    throw new Error(`syntax error: missing ${String(fecha).includes('fi') ? 'fi' : 'done'}`);
  }

  // ----- git -----
  repoDe(dir = this.cwd) {
    let d = dir;
    while (true) { if (this.repos.has(d)) return d; if (d === '/') return null; d = pai(d); }
  }
  arvoreTrabalho(raiz) {
    const t = {};
    for (const [p, n] of this.fs) if (n.tipo === 'f' && p.startsWith(raiz + '/') && !p.slice(raiz.length).startsWith('/.git')) t[p.slice(raiz.length + 1)] = n.conteudo;
    return t;
  }
  arvoreCommit(repo, h) { return h ? { ...repo.commits[h].arvore } : {}; }
  headHash(repo) { return repo.HEAD.startsWith('@') ? repo.HEAD.slice(1) : repo.branches[repo.HEAD]; }
  ancestrais(repo, h) {
    const s = new Set(), fila = [h];
    while (fila.length) { const x = fila.pop(); if (!x || s.has(x)) continue; s.add(x); fila.push(...repo.commits[x].pais); }
    return s;
  }
  escreverArvore(raiz, arv) {
    for (const p of Object.keys(this.arvoreTrabalho(raiz))) this.fs.delete(raiz + '/' + p);
    for (const [p, c] of Object.entries(arv)) { this.mkdirp(pai(raiz + '/' + p)); this.fs.set(raiz + '/' + p, { tipo: 'f', conteudo: c, modo: 0o644, dono: this.usuario }); }
  }
  mudancas(raiz, repo) {
    const head = this.arvoreCommit(repo, this.headHash(repo)), idx = repo.index, trab = this.arvoreTrabalho(raiz);
    const prep = [], naoPrep = [], novos = [];
    for (const p of new Set([...Object.keys(head), ...Object.keys(idx)])) {
      if (!(p in head)) prep.push(['new file', p]); else if (!(p in idx)) prep.push(['deleted', p]); else if (head[p] !== idx[p]) prep.push(['modified', p]);
    }
    for (const p of new Set([...Object.keys(idx), ...Object.keys(trab)])) {
      if (!(p in idx)) novos.push(p); else if (!(p in trab)) naoPrep.push(['deleted', p]); else if (idx[p] !== trab[p]) naoPrep.push(['modified', p]);
    }
    return { prep: prep.sort(), naoPrep: naoPrep.sort(), novos: novos.sort() };
  }

  c_git(a) {
    const [sub, ...r] = a;
    if (!sub) return this.ok('usage: git <command>  (init, status, add, commit, log, diff, branch, switch, merge, restore, tag)');
    if (sub === 'init') {
      if (this.repos.has(this.cwd)) return this.ok(`Reinitialized existing Git repository in ${this.cwd}/.git/`);
      this.repos.set(this.cwd, { commits: {}, branches: { main: null }, HEAD: 'main', index: {}, tags: {}, merge: null, n: 0 });
      this.fs.set(this.cwd + '/.git', { tipo: 'd', modo: 0o755, dono: this.usuario });
      return this.ok(`Initialized empty Git repository in ${this.cwd}/.git/`);
    }
    const raiz = this.repoDe();
    if (!raiz) return this.erro('fatal: not a git repository (or any of the parent directories): .git', 128);
    const repo = this.repos.get(raiz);
    const f = this['git_' + sub];
    if (!f) return this.erro(`git: '${sub}' is not a git command in the lab. See 'help'.`);
    return f.call(this, r, raiz, repo);
  }
  git_status(_, raiz, repo) {
    const m = this.mudancas(raiz, repo);
    const out = [repo.HEAD.startsWith('@') ? `HEAD detached at ${repo.HEAD.slice(1)}` : `On branch ${repo.HEAD}`];
    if (repo.merge) out.push(repo.merge.conflitos.length ? 'You have unmerged paths.\n  (fix conflicts and run "git commit")' : 'All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)');
    if (repo.merge?.conflitos.length) { out.push('Unmerged paths:'); repo.merge.conflitos.forEach(p => out.push({ t: 'err', s: `\tboth modified:   ${p}` })); }
    if (!this.headHash(repo)) out.push('\nNo commits yet');
    if (m.prep.length) { out.push('Changes to be committed:'); m.prep.forEach(([k, p]) => out.push({ t: 'ok', s: `\t${(k + ':').padEnd(12)} ${p}` })); }
    const emConflito = new Set(repo.merge?.conflitos || []);
    m.naoPrep = m.naoPrep.filter(([, p]) => !emConflito.has(p));
    if (m.naoPrep.length) { out.push('Changes not staged for commit:'); m.naoPrep.forEach(([k, p]) => out.push({ t: 'err', s: `\t${(k + ':').padEnd(12)} ${p}` })); }
    if (m.novos.length) { out.push('Untracked files:'); m.novos.forEach(p => out.push({ t: 'err', s: `\t${p}` })); }
    if (!m.prep.length && !m.naoPrep.length && !m.novos.length && !repo.merge) out.push('nothing to commit, working tree clean');
    return this.ok(out.flatMap(x => typeof x === 'string' ? x.split('\n') : [x]));
  }
  git_add(r, raiz, repo) {
    const alvos = r.filter(x => !x.startsWith('-'));
    if (!alvos.length) return this.erro('Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?');
    const trab = this.arvoreTrabalho(raiz);
    for (const alvo of alvos) {
      const abs = normalizar(alvo, this.cwd);
      const prefixo = abs === raiz ? '' : abs.slice(raiz.length + 1);
      const casa = p => !prefixo || p === prefixo || p.startsWith(prefixo + '/');
      const lista = new Set([...Object.keys(trab), ...Object.keys(repo.index)].filter(casa));
      if (!lista.size) return this.erro(`fatal: pathspec '${alvo}' did not match any files`, 128);
      for (const p of lista) { if (p in trab) repo.index[p] = trab[p]; else delete repo.index[p]; }
      if (repo.merge) repo.merge.conflitos = repo.merge.conflitos.filter(p => !lista.has(p) || /^(<{7}|>{7})/m.test(repo.index[p] || ''));
    }
    return this.ok();
  }
  git_commit(r, raiz, repo) {
    const i = r.indexOf('-m');
    const tudo = r.includes('-a') || r.includes('-am');
    let msg = i >= 0 ? r[i + 1] : r.includes('-am') ? r[r.indexOf('-am') + 1] : null;
    if (tudo) { const trab = this.arvoreTrabalho(raiz); for (const p of Object.keys(repo.index)) { if (p in trab) repo.index[p] = trab[p]; else delete repo.index[p]; } }
    if (repo.merge?.conflitos.length) return this.erro('error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add <file>\'');
    if (Object.values(repo.index).some(c => /^<{7} /m.test(c))) return this.erro('error: a staged file still has conflict markers (<<<<<<< ======= >>>>>>>). Edit it before committing.');
    if (!msg && repo.merge) msg = `Merge branch '${repo.merge.outro}'`;
    if (!msg) return this.erro('error: the lab needs a message: git commit -m "what changed"');
    const h0 = this.headHash(repo);
    const head = this.arvoreCommit(repo, h0);
    const igual = JSON.stringify(Object.entries(head).sort()) === JSON.stringify(Object.entries(repo.index).sort());
    if (igual && !repo.merge) {
      const m = this.mudancas(raiz, repo);
      return { linhas: [{ t: 'out', s: `On branch ${repo.HEAD}` }, { t: 'err', s: m.naoPrep.length || m.novos.length ? 'no changes added to commit (use "git add")' : 'nothing to commit, working tree clean' }], codigo: 1 };
    }
    repo.n++;
    const h = hash(`${repo.n}:${msg}:${raiz}`);
    const pais = [h0, repo.merge?.hash].filter(Boolean);
    repo.commits[h] = { msg, pais, arvore: { ...repo.index }, n: repo.n, autor: this.usuario };
    if (repo.HEAD.startsWith('@')) repo.HEAD = '@' + h; else repo.branches[repo.HEAD] = h;
    repo.merge = null;
    const mudou = [...new Set([...Object.keys(head), ...Object.keys(repo.index)])].filter(p => head[p] !== repo.index[p]).length;
    return this.ok(`[${repo.HEAD} ${h}] ${msg}`, ` ${mudou} file${mudou === 1 ? '' : 's'} changed`);
  }
  git_log(r, raiz, repo) {
    let h = this.headHash(repo);
    if (!h) return this.erro(`fatal: your current branch '${repo.HEAD}' does not have any commits yet`, 128);
    const todos = r.includes('--all');
    const vistos = todos ? Object.keys(repo.commits).sort((x, y) => repo.commits[y].n - repo.commits[x].n) : [...this.ancestrais(repo, h)].sort((x, y) => repo.commits[y].n - repo.commits[x].n);
    const rotulos = x => {
      const bs = Object.entries(repo.branches).filter(([, v]) => v === x).map(([k]) => (k === repo.HEAD ? `HEAD -> ${k}` : k));
      const ts = Object.entries(repo.tags).filter(([, v]) => v === x).map(([k]) => `tag: ${k}`);
      const l = [...bs, ...ts];
      return l.length ? ` (${l.join(', ')})` : '';
    };
    const curto = r.includes('--oneline');
    const graf = r.includes('--graph');
    const out = [];
    for (const x of vistos) {
      const c = repo.commits[x];
      const marca = graf ? (c.pais.length > 1 ? '*   ' : '* ') : '';
      if (curto) out.push({ t: 'out', s: `${marca}${x}${rotulos(x)} ${c.msg}`, cls: 'git' });
      else out.push({ t: 'out', s: `${marca}commit ${x}${rotulos(x)}`, cls: 'git' }, `Author: ${c.autor}`, '', `    ${c.msg}`, '');
    }
    return this.ok(out);
  }
  git_diff(r, raiz, repo) {
    const prep = r.includes('--staged') || r.includes('--cached');
    const de = prep ? this.arvoreCommit(repo, this.headHash(repo)) : repo.index;
    const para = prep ? repo.index : this.arvoreTrabalho(raiz);
    const out = [];
    const arquivos = [...new Set([...Object.keys(de), ...Object.keys(para)])].filter(p => prep || p in de).sort();
    for (const p of arquivos) {
      if (de[p] === para[p]) continue;
      out.push({ t: 'out', s: `diff --git a/${p} b/${p}`, cls: 'git' });
      for (const [k, l] of diferenca(de[p] ?? '', para[p] ?? '')) if (k !== ' ') out.push({ t: k === '+' ? 'ok' : 'err', s: `${k}${l}` }); else out.push({ t: 'out', s: ` ${l}`, cls: 'apagado' });
    }
    return this.ok(out);
  }
  git_branch(r, raiz, repo) {
    if (!r.length) return this.ok(Object.keys(repo.branches).map(b => ({ t: b === repo.HEAD ? 'ok' : 'out', s: `${b === repo.HEAD ? '* ' : '  '}${b}` })));
    if (r[0] === '-d' || r[0] === '-D') { if (r[1] === repo.HEAD) return this.erro(`error: Cannot delete branch '${r[1]}' checked out`); delete repo.branches[r[1]]; return this.ok(`Deleted branch ${r[1]}.`); }
    if (r[0] in repo.branches) return this.erro(`fatal: a branch named '${r[0]}' already exists`, 128);
    const h = this.headHash(repo);
    if (!h) return this.erro(`fatal: not a valid object name: '${repo.HEAD}' (make a first commit)`, 128);
    repo.branches[r[0]] = h;
    return this.ok();
  }
  git_switch(r, raiz, repo) {
    const criar = r[0] === '-c' || r[0] === '-b';
    const alvo = criar ? r[1] : r[0];
    if (!alvo) return this.erro('fatal: missing branch name');
    if (criar) { const e = this.git_branch([alvo], raiz, repo); if (e.codigo) return e; }
    if (!(alvo in repo.branches)) return this.erro(`fatal: invalid reference: ${alvo}\nhint: to create it, use git switch -c ${alvo}`, 128);
    const m = this.mudancas(raiz, repo);
    const arv = this.arvoreCommit(repo, repo.branches[alvo]), head = this.arvoreCommit(repo, this.headHash(repo)), trab = this.arvoreTrabalho(raiz);
    // como o Git: a mudança local acompanha a troca, menos quando o arquivo é diferente na outra branch
    const mexidos = [...new Set([...m.prep, ...m.naoPrep].map(([, p]) => p))];
    const perde = [...mexidos.filter(p => arv[p] !== head[p]), ...m.novos.filter(p => p in arv && arv[p] !== trab[p])];
    if (perde.length) return this.erro(`error: Your local changes to the following files would be overwritten by checkout:\n${perde.map(p => '\t' + p).join('\n')}\nPlease commit your changes or stash them before you switch branches.\nAborting`);
    const index = { ...arv }, pasta = { ...arv };
    for (const p of mexidos) { if (p in repo.index) index[p] = repo.index[p]; else delete index[p]; if (p in trab) pasta[p] = trab[p]; else delete pasta[p]; }
    for (const p of m.novos) pasta[p] = trab[p];
    repo.HEAD = alvo;
    repo.index = index;
    this.escreverArvore(raiz, pasta);
    return this.ok(criar ? `Switched to a new branch '${alvo}'` : `Switched to branch '${alvo}'`);
  }
  git_checkout(r, raiz, repo) { return this.git_switch(r[0] === '-b' ? ['-c', r[1]] : r, raiz, repo); }
  git_restore(r, raiz, repo) {
    const prep = r.includes('--staged');
    const head = this.arvoreCommit(repo, this.headHash(repo));
    for (const f of r.filter(x => !x.startsWith('-'))) {
      const p = normalizar(f, this.cwd).slice(raiz.length + 1);
      if (prep) { if (p in head) repo.index[p] = head[p]; else delete repo.index[p]; }
      else if (p in repo.index) this.escrever(raiz + '/' + p, repo.index[p]);
      else return this.erro(`error: pathspec '${f}' did not match any file(s) known to git`);
    }
    return this.ok();
  }
  git_tag(r, raiz, repo) {
    if (!r.length) return this.ok(Object.keys(repo.tags).sort());
    const h = this.headHash(repo);
    if (!h) return this.erro('fatal: no commits yet', 128);
    if (r[0] in repo.tags) return this.erro(`fatal: tag '${r[0]}' already exists`, 128);
    repo.tags[r[0]] = h;
    return this.ok();
  }
  git_merge(r, raiz, repo) {
    if (r[0] === '--abort') {
      if (!repo.merge) return this.erro('fatal: There is no merge to abort.', 128);
      repo.merge = null; repo.index = this.arvoreCommit(repo, this.headHash(repo)); this.escreverArvore(raiz, repo.index);
      return this.ok('Merge aborted.');
    }
    const outro = r[0];
    if (!(outro in repo.branches)) return this.erro(`merge: ${outro} - not something we can merge`);
    const m = this.mudancas(raiz, repo);
    if (m.prep.length || m.naoPrep.length) return this.erro('error: Your local changes would be overwritten by merge. Commit them first.');
    const h1 = this.headHash(repo), h2 = repo.branches[outro];
    const anc1 = this.ancestrais(repo, h1);
    if (anc1.has(h2)) return this.ok('Already up to date.');
    if (this.ancestrais(repo, h2).has(h1)) {
      repo.branches[repo.HEAD] = h2; repo.index = this.arvoreCommit(repo, h2); this.escreverArvore(raiz, repo.index);
      return this.ok(`Updating ${h1}..${h2}`, 'Fast-forward');
    }
    const anc2 = this.ancestrais(repo, h2);
    const base = [...anc1].filter(x => anc2.has(x)).sort((x, y) => repo.commits[y].n - repo.commits[x].n)[0];
    const A = this.arvoreCommit(repo, base), O = this.arvoreCommit(repo, h1), T = this.arvoreCommit(repo, h2);
    const res = {}, conflitos = [];
    for (const p of new Set([...Object.keys(O), ...Object.keys(T)])) {
      const a = A[p], o = O[p], t = T[p];
      if (o === t) { if (o != null) res[p] = o; continue; }
      if (o === a) { if (t != null) res[p] = t; continue; }
      if (t === a) { if (o != null) res[p] = o; continue; }
      const juntado = this.juntarLinhas(a ?? '', o ?? '', t ?? '', outro);
      res[p] = juntado.texto;
      if (juntado.conflito) conflitos.push(p);
    }
    repo.index = Object.fromEntries(Object.entries(res).filter(([p]) => !conflitos.includes(p)).map(([p, c]) => [p, c]));
    for (const p of conflitos) repo.index[p] = O[p] ?? '';
    this.escreverArvore(raiz, res);
    repo.merge = { outro, hash: h2, conflitos };
    if (conflitos.length) return { linhas: [...conflitos.map(p => ({ t: 'err', s: `CONFLICT (content): Merge conflict in ${p}` })), { t: 'err', s: 'Automatic merge failed; fix conflicts and then commit the result.' }], codigo: 1 };
    return this.git_commit(['-m', `Merge branch '${outro}'`], raiz, repo);
  }
  // junção linha a linha quando os três lados têm o mesmo número de linhas; senão, o arquivo inteiro em conflito
  juntarLinhas(a, o, t, nomeT) {
    const A = a.split('\n'), O = o.split('\n'), T = t.split('\n');
    const bloco = (x, y) => [`<<<<<<< HEAD`, ...x, '=======', ...y, `>>>>>>> ${nomeT}`];
    if (A.length !== O.length || A.length !== T.length) return { texto: bloco(O.filter((l, i) => !(i === O.length - 1 && l === '')), T.filter((l, i) => !(i === T.length - 1 && l === ''))).join('\n') + '\n', conflito: true };
    const out = []; let conflito = false;
    for (let i = 0; i < A.length; i++) {
      if (O[i] === T[i] || T[i] === A[i]) out.push(O[i]);
      else if (O[i] === A[i]) out.push(T[i]);
      else { out.push(...bloco([O[i]], [T[i]])); conflito = true; }
    }
    return { texto: out.join('\n'), conflito };
  }

  // ----- esteira de testes (CI) -----
  testesDoProjeto() {
    const raiz = this.repoDe() || this.cwd;
    return (this.cenario.testes || []).map(t => {
      const c = this.fs.get(normalizar(t.arquivo, raiz))?.conteudo ?? '';
      const ok = new RegExp(t.regex, 'm').test(c) === (t.deve !== false);
      return { ...t, ok };
    });
  }
  c_ci(a) {
    const sub = a[0];
    if (sub === 'test') {
      const ts = this.testesDoProjeto();
      if (!ts.length) return this.ok('no tests found in this project');
      const out = ts.map(t => ({ t: t.ok ? 'ok' : 'err', s: `${t.ok ? 'PASS' : 'FAIL'}  ${t.nome}` }));
      const falhas = ts.filter(t => !t.ok).length;
      out.push({ t: falhas ? 'err' : 'ok', s: `${ts.length - falhas} passed, ${falhas} failed` });
      return { linhas: out, codigo: falhas ? 1 : 0 };
    }
    if (sub === 'run') {
      const raiz = this.repoDe() || this.cwd;
      const arq = this.fs.get(normalizar('esteira.yml', raiz));
      if (!arq) return this.erro('ci: esteira.yml not found in this project');
      const etapas = [...arq.conteudo.matchAll(/^\s*-\s*(\w+)/gm)].map(m => m[1]);
      const out = [{ t: 'info', s: `pipeline #${this.ci.execucoes.length + 1}: ${etapas.join(' → ')}` }];
      const exec = { etapas: [], ok: true, entregou: false, testou: false, versao: null };
      for (const e of etapas) {
        if (e === 'testar') {
          exec.testou = true;
          const r = this.c_ci(['test']);
          out.push(...r.linhas.map(l => ({ ...l, s: '    ' + l.s })));
          if (r.codigo) { exec.etapas.push([e, false]); exec.ok = false; out.push({ t: 'err', s: `✗ ${e}: tests failed, pipeline stopped. Nothing after this step runs.` }); break; }
        } else if (e === 'entregar') {
          exec.entregou = true;
          if (this.servico) { this.servico.versao = 'pipeline-' + (this.ci.execucoes.length + 1); }
        } else if (!['buscar', 'instalar', 'empacotar', 'verificar'].includes(e)) {
          exec.etapas.push([e, false]); exec.ok = false; out.push({ t: 'err', s: `✗ ${e}: unknown step` }); break;
        }
        exec.etapas.push([e, true]);
        out.push({ t: 'ok', s: `✓ ${e}` });
      }
      if (exec.entregou && !exec.testou) out.push({ t: 'err', s: '! delivered without running the tests first' });
      this.ci.execucoes.push(exec);
      if (exec.ok) out.push({ t: 'ok', s: 'pipeline passed' });
      return { linhas: out, codigo: exec.ok ? 0 : 1 };
    }
    return this.erro('usage: ci test | ci run');
  }

  // ----- entrega e recuperação -----
  c_deploy(a) {
    if (!this.servico) return this.erro('deploy: no service in this lab');
    const v = a[0];
    const raiz = this.repoDe();
    const repo = raiz && this.repos.get(raiz);
    if (!v) return this.erro('usage: deploy <tag>, e.g. deploy v1.1');
    if (!repo?.tags[v]) return this.erro(`deploy: tag '${v}' not found. Tag the approved commit first: git tag ${v}`);
    this.servico.historico.push(this.servico.versao);
    this.servico.versao = v;
    return this.ok({ t: 'info', s: `deploying ${v} (commit ${repo.tags[v]})…` }, { t: 'ok', s: `${v} is live` });
  }
  c_status() {
    if (!this.servico) return this.erro('status: no service in this lab');
    const v = this.servico.versao;
    const falha = (this.servico.quebradas || {})[v];
    if (!v) return this.ok('service: not deployed');
    const out = [`service: ${this.servico.nome || 'app'}   version: ${v}`];
    if (falha) { out.push({ t: 'err', s: `health check: FAIL  (${falha})` }); return { linhas: out.map(s => typeof s === 'string' ? { t: 'out', s } : s), codigo: 1 }; }
    out.push({ t: 'ok', s: 'health check: OK' });
    return this.ok(out);
  }
  c_rollback(a) {
    if (!this.servico) return this.erro('rollback: no service in this lab');
    const v = a[0];
    const raiz = this.repoDe(); const repo = raiz && this.repos.get(raiz);
    if (!v) return this.erro('usage: rollback <tag>, e.g. rollback v1.0');
    if (!repo?.tags[v]) return this.erro(`rollback: tag '${v}' not found`);
    this.servico.historico.push(this.servico.versao);
    this.servico.versao = v;
    this.servico.voltou = true;
    return this.ok({ t: 'info', s: `rolling back to ${v}…` }, { t: 'ok', s: `${v} is live again` });
  }

  // ----- containers -----
  c_docker(a) {
    const [sub, ...r] = a;
    const D = this.docker;
    const ref = s => (s && s.includes(':') ? s : `${s}:latest`);
    if (sub === 'build') {
      const ti = r.indexOf('-t'); const tag = ti >= 0 ? ref(r[ti + 1]) : null;
      const ctx = r.filter((x, i) => !x.startsWith('-') && r[i - 1] !== '-t')[0] || '.';
      const df = this.fs.get(normalizar(ctx + '/Dockerfile', this.cwd));
      if (!df) return this.erro('ERROR: failed to read Dockerfile: no such file in this folder');
      if (!tag) return this.erro('ERROR: the lab wants a name: docker build -t name:version .');
      const app = (df.conteudo.match(/^LABEL\s+app=(\S+)/m) || [])[1] || 'app';
      D.imagens = D.imagens.filter(i => i.tag !== tag);
      D.imagens.push({ tag, app, id: hash(tag + df.conteudo), receita: df.conteudo });
      return this.ok({ t: 'info', s: `[+] Building ${tag} from ${ctx}/Dockerfile` }, ...this.linhasDe(df.conteudo).filter(l => /^[A-Z]+\s/.test(l)).map((l, i) => `#${i + 1} ${l}`), { t: 'ok', s: `Successfully tagged ${tag}` });
    }
    if (sub === 'images') return this.ok(['REPOSITORY:TAG        IMAGE ID', ...D.imagens.map(i => `${i.tag.padEnd(21)} ${i.id}`)]);
    if (sub === 'run') {
      let nomeC = null, vol = null, img = null;
      for (let i = 0; i < r.length; i++) {
        if (r[i] === '--name') nomeC = r[++i]; else if (r[i] === '-v' || r[i] === '--volume') vol = r[++i]; else if (r[i] === '-d' || r[i] === '-p') { if (r[i] === '-p') i++; } else img = img || r[i];
      }
      const im = D.imagens.find(i => i.tag === ref(img));
      if (!im) return this.erro(`Unable to find image '${ref(img)}' locally. Build it first: docker build -t ${ref(img)} .`, 125);
      nomeC = nomeC || `${im.app}-${D.containers.length + 1}`;
      if (D.containers.some(c => c.nome === nomeC)) return this.erro(`docker: the container name "${nomeC}" is already in use.`, 125);
      let volume = null;
      if (vol) { const [vn, dest] = vol.split(':'); if (!dest) return this.erro('docker: volume must look like name:/path'); volume = { nome: vn, dest }; D.volumes[vn] = D.volumes[vn] || ['pedido #1001']; }
      D.containers.push({ nome: nomeC, imagem: im.tag, estado: 'running', volume, dados: volume ? null : ['pedido #1001'], id: hash(nomeC + im.tag + this.relogio) });
      return this.ok(hash(nomeC + 'c'));
    }
    if (sub === 'ps') {
      const todos = r.includes('-a');
      return this.ok(['NAME        IMAGE        STATUS', ...D.containers.filter(c => todos || c.estado === 'running').map(c => `${c.nome.padEnd(11)} ${c.imagem.padEnd(12)} ${c.estado === 'running' ? 'Up' : 'Exited'}`)]);
    }
    const achar = n => D.containers.find(c => c.nome === n);
    if (sub === 'stop' || sub === 'start') { const c = achar(r[0]); if (!c) return this.erro(`Error: No such container: ${r[0]}`); c.estado = sub === 'stop' ? 'exited' : 'running'; return this.ok(r[0]); }
    if (sub === 'rm') {
      const forca = r.includes('-f'); const n = r.find(x => !x.startsWith('-'));
      const c = achar(n); if (!c) return this.erro(`Error: No such container: ${n}`);
      if (c.estado === 'running' && !forca) return this.erro(`Error: cannot remove running container ${n}. Stop it first (docker stop ${n}).`);
      D.containers = D.containers.filter(x => x !== c);
      return this.ok(n);
    }
    if (sub === 'exec') {
      const c = achar(r[0]); if (!c) return this.erro(`Error: No such container: ${r[0]}`);
      if (c.estado !== 'running') return this.erro(`Error: container ${r[0]} is not running`);
      const dados = c.volume ? D.volumes[c.volume.nome] : c.dados;
      const cmd = r.slice(1).join(' ');
      if (/^novo-pedido/.test(cmd)) { dados.push(`pedido #${1001 + dados.length}`); return this.ok(`saved: ${dados[dados.length - 1]}`); }
      if (/^cat\s+\S*pedidos/.test(cmd)) return this.ok(dados);
      if (/^hostname/.test(cmd)) return this.ok(c.id);
      return this.erro(`exec: the lab's containers understand: novo-pedido, cat /dados/pedidos.txt, hostname`);
    }
    if (sub === 'volume') return this.ok(['VOLUME NAME', ...Object.keys(D.volumes)]);
    if (sub === 'rmi') { D.imagens = D.imagens.filter(i => i.tag !== ref(r[0])); return this.ok(`Untagged: ${ref(r[0])}`); }
    return this.erro('usage: docker build|images|run|ps|exec|stop|start|rm|volume ls');
  }

  // ----- cluster (estado desejado) -----
  lerManifesto(texto) {
    const v = k => (texto.match(new RegExp(`^\\s*${k}:\\s*(\\S+)`, 'm')) || [])[1];
    return { nome: v('name'), replicas: Number(v('replicas')), imagem: v('image'), depende: v('dependsOn') || null };
  }
  reconciliar(d) {
    const out = [];
    const vivos = d.pods.filter(p => p.imagem === d.imagem);
    const velhos = d.pods.filter(p => p.imagem !== d.imagem);
    for (const p of velhos) { out.push(`pod/${p.nome} terminated (old image ${p.imagem})`); }
    d.pods = vivos;
    while (d.pods.length < d.replicas) { const p = { nome: `${d.nome}-${hash(d.nome + (++this.k8s.seq)).slice(0, 5)}`, imagem: d.imagem }; d.pods.push(p); out.push(`pod/${p.nome} created`); }
    while (d.pods.length > d.replicas) { const p = d.pods.pop(); out.push(`pod/${p.nome} terminated (scale down)`); }
    return out;
  }
  c_kubectl(a) {
    const K = this.k8s;
    const [sub, ...r] = a;
    if (sub === 'apply') {
      const fi = r.indexOf('-f'); if (fi < 0) return this.erro('error: must specify -f <file>');
      const [txt, e] = this.lerArquivo('kubectl', r[fi + 1]); if (e) return e;
      const m = this.lerManifesto(txt);
      if (!m.nome || !m.imagem || !(m.replicas >= 0)) return this.erro('error: the manifest needs name, replicas and image');
      if (m.depende && !K.deployments[m.depende]) return this.erro(`error: ${m.nome} depends on '${m.depende}', which is not running. Apply ${m.depende} first.`);
      const d = K.deployments[m.nome] || (K.deployments[m.nome] = { nome: m.nome, pods: [] });
      const novo = !d.imagem;
      Object.assign(d, { replicas: m.replicas, imagem: m.imagem, depende: m.depende });
      const ev = this.reconciliar(d);
      K.eventos.push(...ev);
      return this.ok({ t: 'ok', s: `deployment.apps/${m.nome} ${novo ? 'created' : 'configured'}` }, ...ev.map(s => ({ t: 'info', s })));
    }
    if (sub === 'get') {
      if (/^(pods?|po)$/.test(r[0])) return this.ok(['NAME                 STATUS    IMAGE', ...Object.values(K.deployments).flatMap(d => d.pods.map(p => `${p.nome.padEnd(20)} Running   ${p.imagem}`))]);
      if (/^deploy/.test(r[0])) return this.ok(['NAME        READY   IMAGE', ...Object.values(K.deployments).map(d => `${d.nome.padEnd(11)} ${d.pods.length}/${d.replicas}     ${d.imagem}`)]);
      return this.erro('usage: kubectl get pods | kubectl get deployments');
    }
    if (sub === 'delete') {
      if (!/^(pods?|po)$/.test(r[0])) return this.erro('the lab only deletes pods: kubectl delete pod <name>');
      if (r[1] === '-l' || r[1]?.startsWith('-l=')) {
        const sel = r[1] === '-l' ? r[2] : r[1].slice(3);
        const app = (String(sel).match(/^app=(\S+)$/) || [])[1];
        const d = app && K.deployments[app];
        if (!d) return this.erro(`No resources found (selector ${sel || '?'}). Use -l app=<name>.`);
        const nomes = d.pods.map(p => p.nome);
        d.pods = [];
        const ev = this.reconciliar(d);
        K.eventos.push(...nomes.map(n => `pod/${n} deleted`), ...ev); K.recriou = true;
        return this.ok(...nomes.map(n => `pod "${n}" deleted`), ...ev.map(s => ({ t: 'info', s: `controller: ${s} (desired state is ${d.replicas})` })));
      }
      for (const d of Object.values(K.deployments)) {
        const i = d.pods.findIndex(p => p.nome === r[1]);
        if (i >= 0) { d.pods.splice(i, 1); const ev = this.reconciliar(d); K.eventos.push(`pod/${r[1]} deleted`, ...ev); K.recriou = true; return this.ok(`pod "${r[1]}" deleted`, ...ev.map(s => ({ t: 'info', s: `controller: ${s} (desired state is ${d.replicas})` }))); }
      }
      return this.erro(`Error from server (NotFound): pods "${r[1]}" not found`);
    }
    return this.erro('usage: kubectl apply -f <file> | get pods | get deployments | delete pod <name>');
  }

  // ---------- leitura de estado para o painel e os objetivos ----------
  instantaneo() {
    const raiz = this.repoDe();
    const repo = raiz ? this.repos.get(raiz) : null;
    return {
      cwd: this.cwd,
      raiz: raiz,
      repo: repo ? { HEAD: repo.HEAD, branches: { ...repo.branches }, tags: { ...repo.tags }, commits: Object.fromEntries(Object.entries(repo.commits).map(([h, c]) => [h, { msg: c.msg, pais: c.pais, n: c.n }])), merge: repo.merge, mudancas: this.mudancas(raiz, repo) } : null,
      procs: this.procs.map(p => ({ ...p })),
      servico: this.servico ? { ...this.servico } : null,
      docker: this.docker, k8s: this.k8s,
    };
  }
}

// ---------- objetivos: checagens declarativas usadas pelas etapas de terminal ----------
// Cada objetivo do conteúdo é { tipo, ...parâmetros, texto: {pt, en} }.
export function checar(sh, o) {
  const abs = p => normalizar(p, '/home/raven');
  const no = p => sh.fs.get(abs(p));
  const repo = () => { const r = sh.repoDe(o.repo ? abs(o.repo) : sh.cwd) ?? (o.repo ? abs(o.repo) : null); return r && sh.repos.get(r); };
  switch (o.tipo) {
    case 'cwd': return sh.cwd === abs(o.caminho);
    case 'usou': return sh.usados.some(u => u === o.comando || u.startsWith(o.comando + ' ') || (o.comando.includes(' ') && u.startsWith(o.comando)));
    case 'historicoTem': return sh.historico.some(h => new RegExp(o.re).test(h));
    case 'saidaTem': return !!sh.ultima && sh.ultima.linhas.some(l => new RegExp(o.re, 'i').test(l.s));
    case 'existe': return !!no(o.caminho) && (!o.dir || no(o.caminho).tipo === 'd');
    case 'naoExiste': return !no(o.caminho);
    case 'conteudo': { const n = no(o.caminho); return !!n && n.tipo === 'f' && new RegExp(o.re, 'm').test(n.conteudo) === (o.deve !== false); }
    case 'modo': { const n = no(o.caminho); return !!n && modoTexto(n.modo) === o.igual; }
    case 'modoBits': { const n = no(o.caminho); if (!n) return false; const m = modoTexto(n.modo); return [...o.padrao].every((c, i) => c === '?' || c === m[i]); }
    case 'processoFora': return !sh.procs.some(p => p.pid === o.pid);
    case 'processoVivo': return sh.procs.some(p => p.pid === o.pid);
    case 'mortoCom': return sh.mortos.some(p => p.pid === o.pid && p.sinal === o.sinal);
    case 'repo': return !!repo();
    case 'commits': { const r = repo(); return !!r && Object.keys(r.commits).length >= o.min; }
    case 'limpo': { const r = repo(); if (!r) return false; const raiz = [...sh.repos].find(([, v]) => v === r)[0]; const m = sh.mudancas(raiz, r); return !m.prep.length && !m.naoPrep.length && !m.novos.length && !r.merge; }
    case 'preparado': { const r = repo(); if (!r) return false; const raiz = [...sh.repos].find(([, v]) => v === r)[0]; const m = sh.mudancas(raiz, r); return m.prep.some(([, p]) => p === o.arquivo) === (o.deve !== false); }
    case 'commitTem': { const r = repo(); if (!r) return false; const h = sh.headHash(r); return !!h && new RegExp(o.re, 'm').test(r.commits[h].arvore[o.arquivo] ?? '') === (o.deve !== false); }
    case 'ultimoCommitArquivos': { const r = repo(); if (!r) return false; const h = sh.headHash(r); if (!h) return false; const c = r.commits[h], p0 = c.pais[0] ? r.commits[c.pais[0]].arvore : {}; const mud = [...new Set([...Object.keys(c.arvore), ...Object.keys(p0)])].filter(p => c.arvore[p] !== p0[p]).sort(); return JSON.stringify(mud) === JSON.stringify([...o.arquivos].sort()); }
    case 'branch': { const r = repo(); return !!r && o.nome in r.branches; }
    case 'naBranch': { const r = repo(); return !!r && r.HEAD === o.nome; }
    case 'mergeFeito': { const r = repo(); if (!r) return false; const h = sh.headHash(r); return !!h && !r.merge && sh.ancestrais(r, h).has(r.branches[o.branch]); }
    case 'commitDeMerge': { const r = repo(); if (!r) return false; const h = sh.headHash(r); return !!h && r.commits[h].pais.length > 1; }
    case 'tag': { const r = repo(); return !!r && o.nome in r.tags; }
    case 'testesPassam': return sh.testesDoProjeto().every(t => t.ok) && sh.historico.some(x => /^ci\s+(test|run)/.test(x)) && sh.ultima && sh.testesDoProjeto().length > 0;
    case 'esteiraOrdem': { const n = no(o.caminho); if (!n) return false; const e = [...n.conteudo.matchAll(/^\s*-\s*(\w+)/gm)].map(m => m[1]); const i = e.indexOf(o.antes), j = e.indexOf(o.depois); return i >= 0 && j >= 0 && i < j; }
    case 'esteiraVerde': return sh.ci.execucoes.some(x => x.ok && x.testou && x.entregou === (o.entrega !== false));
    case 'versao': return sh.servico?.versao === o.versao;
    case 'saudavel': return !!sh.servico?.versao && !(sh.servico.quebradas || {})[sh.servico.versao];
    case 'voltou': return !!sh.servico?.voltou;
    case 'imagem': return sh.docker.imagens.some(i => i.tag === o.tag);
    case 'containers': return sh.docker.containers.filter(c => c.estado === 'running' && (!o.imagem || c.imagem === o.imagem)).length >= o.min;
    case 'containerComVolume': return sh.docker.containers.some(c => c.volume && c.estado === 'running');
    case 'volumeComDados': return Object.values(sh.docker.volumes).some(v => v.length >= (o.min || 2)) && !sh.docker.containers.some(c => c.volume && c.nome === o.removido);
    case 'replicas': { const d = sh.k8s.deployments[o.nome]; return !!d && d.pods.length === o.n && d.replicas === o.n && (!o.imagem || d.pods.every(p => p.imagem === o.imagem)); }
    case 'recriou': return !!sh.k8s.recriou;
    case 'deployment': return !!sh.k8s.deployments[o.nome];
    default: return false;
  }
}

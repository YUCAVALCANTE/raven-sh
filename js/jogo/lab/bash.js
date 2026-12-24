// Raven.sh: a linguagem do bash, em miniatura e fiel ao original. Lê o texto e devolve uma árvore; não executa nada.
// Cobre o que o curso usa: listas (; && ||), pipes, redireções (> >> < 2> 2>&1 &> << <<<), aspas, $var, ${var:-x},
// $( ), $(( )), if, for, while, until, case, funções, ( ), { }, [[ ]] e listas simples (a=(x y)).
// Quem executa a árvore é executor.js. Testado contra o bash de verdade em testes/shell_real.test.mjs.

export class ErroSintaxe extends Error {}
const erroPerto = x => new ErroSintaxe(`syntax error near unexpected token \`${x}'`);
const erroFim = (falta) => new ErroSintaxe(falta ? `unexpected EOF while looking for matching \`${falta}'` : 'syntax error: unexpected end of file');

const OPS = ['&>>', '<<<', '<<-', '&&', '||', ';;', '&>', '>>', '<<', '>&', '<&', '>|', '|&', ';', '&', '|', '(', ')', '<', '>'];
const REDIR = new Set(['&>>', '<<<', '<<-', '&>', '>>', '<<', '>&', '<&', '>|', '<', '>']);
const FECHAM = new Set(['then', 'elif', 'else', 'fi', 'do', 'done', 'esac', '}']);

export class Leitor {
  constructor(texto, i = 0, ln = 1) { this.s = texto; this.i = i; this.ln = ln; this.tok = null; this.docs = []; }

  // ---------- palavras ----------
  // Uma palavra é uma lista de partes: { l: texto, q } literal, { v, op, arg, idx, q } variável, { c: árvore, q } $( ), { a: partes, q } $(( ))
  dolar(q) {
    const s = this.s, i = this.i;
    if (s.startsWith('$((', i)) {
      let prof = 0, k = i + 1;
      for (; k < s.length; k++) { if (s[k] === '(') prof++; else if (s[k] === ')' && --prof === 0) break; }
      if (k >= s.length) throw erroFim(')');
      if (s[k - 1] === ')') {
        const dentro = new Leitor(s.slice(i + 3, k - 1), 0, this.ln).dentroDeAspas(null);
        this.i = k + 1;
        return { a: dentro, q };
      }
    }
    if (s[i + 1] === '(') {
      const sub = new Leitor(s, i + 2, this.ln);
      const c = sub.lista(t => t.op === ')');
      if (sub.olhar().op !== ')') throw erroFim(')');
      this.i = sub.i; this.ln = sub.ln;
      return { c, q };
    }
    if (s[i + 1] === '{') return this.chave(q);
    const m = /^(?:[A-Za-z_]\w*|[0-9?#@*$!-])/.exec(s.slice(i + 1, i + 80));
    if (!m) { this.i++; return { l: '$', q }; }
    const nome = /^[A-Za-z_]/.test(m[0]) ? /^\w+/.exec(s.slice(i + 1))[0] : m[0];
    this.i += 1 + nome.length;
    return { v: nome, q };
  }
  chave(q) {
    const s = this.s;
    const m = /^\$\{(#(?=[\w@*]))?([A-Za-z_]\w*|\d+|[?#@*$!-])(?:\[([^\]]*)\])?/.exec(s.slice(this.i));
    if (!m) throw new ErroSintaxe(`${s.slice(this.i).split('\n')[0]}: bad substitution`);
    this.i += m[0].length;
    const p = { v: m[2], q };
    if (m[3] != null) p.idx = new Leitor(m[3], 0, this.ln).dentroDeAspas(null);
    if (m[1]) p.tam = true;
    if (s[this.i] !== '}') {
      const op = /^(:[-=?+]|[-=?+]|##?|%%?|\/\/|\/#|\/%|\/|\^\^?|,,?|:)/.exec(s.slice(this.i));
      if (!op) throw new ErroSintaxe('bad substitution');
      p.op = op[0]; this.i += p.op.length;
      p.arg = this.ateChave(q && !/^[#%\/^,]/.test(p.op), p.op[0] === '/'); // o padrão de ${x##*/} não herda as aspas de fora
      if (p.op[0] === '/' && s[this.i] === '/') { this.i++; p.arg2 = this.ateChave(q, false); }
    }
    if (s[this.i] !== '}') throw erroFim('}');
    this.i++;
    return p;
  }
  ateChave(q, paraNaBarra) {
    const partes = [];
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      if (c === '}' || (paraNaBarra && c === '/')) return partes;
      this.pedaco(partes, q);
    }
    throw erroFim('}');
  }
  // lê um pedaço (aspas, escape, $ ou um caractere) e põe em partes
  pedaco(partes, q = false) {
    const s = this.s, c = s[this.i];
    const lit = (t, qq) => { const u = partes[partes.length - 1]; if (u && 'l' in u && u.q === qq) u.l += t; else partes.push({ l: t, q: qq }); };
    if (c === '\\' && !q) {
      if (s[this.i + 1] === '\n') { this.i += 2; this.ln++; return; }
      if (this.i + 1 >= s.length) { this.i++; lit('\\', true); return; }
      lit(s[this.i + 1], true); this.i += 2; return;
    }
    if (c === '\\' && q) {
      const n = s[this.i + 1];
      if (n === '\n') { this.i += 2; this.ln++; return; }
      if ('$`"\\'.includes(n)) { lit(n, true); this.i += 2; return; }
      lit('\\', true); this.i++; return;
    }
    if (c === "'" && !q) {
      const f = s.indexOf("'", this.i + 1);
      if (f < 0) throw erroFim("'");
      const t = s.slice(this.i + 1, f); this.ln += t.split('\n').length - 1;
      partes.push({ l: t, q: true }); this.i = f + 1; return;
    }
    if (c === '"') {
      this.i++;
      if (q) return; // "${x:-"y"}"
      partes.push({ l: '', q: true });
      partes.push(...this.dentroDeAspas('"'));
      if (s[this.i] !== '"') throw erroFim('"');
      this.i++; return;
    }
    if (c === '$' && s[this.i + 1] === "'" && !q) {
      let k = this.i + 2, t = '';
      while (k < s.length && s[k] !== "'") { if (s[k] === '\\') { t += s[k] + s[k + 1]; k += 2; } else t += s[k++]; }
      if (k >= s.length) throw erroFim("'");
      partes.push({ l: escapes(t), q: true }); this.i = k + 1; return;
    }
    if (c === '$') { partes.push(this.dolar(q)); return; }
    if (c === '`') {
      let k = this.i + 1, t = '';
      while (k < s.length && s[k] !== '`') { if (s[k] === '\\' && '`$\\'.includes(s[k + 1])) k++; t += s[k++]; }
      if (k >= s.length) throw erroFim('`');
      partes.push({ c: new Leitor(t, 0, this.ln).tudo(), q }); this.i = k + 1; return;
    }
    if (c === '\n') this.ln++;
    lit(c, q); this.i++;
  }
  // texto com as regras das aspas duplas, até o caractere fim (ou até acabar, se fim for null)
  dentroDeAspas(fim) {
    const partes = [];
    while (this.i < this.s.length && this.s[this.i] !== fim) {
      if (this.s[this.i] === '"' && fim === null) { partes.push({ l: '"', q: true }); this.i++; continue; }
      this.pedaco(partes, true);
    }
    return partes;
  }

  // ---------- tokens ----------
  olhar() { if (!this.tok) this.tok = this.proximo(); return this.tok; }
  pegar() { const t = this.olhar(); this.tok = null; return t; }
  proximo() {
    const s = this.s;
    for (;;) {
      const c = s[this.i];
      if (c === ' ' || c === '\t') this.i++;
      else if (c === '\\' && s[this.i + 1] === '\n') { this.i += 2; this.ln++; }
      else if (c === '#') { while (this.i < s.length && s[this.i] !== '\n') this.i++; }
      else break;
    }
    const ini = this.i, ln = this.ln;
    if (ini >= s.length) { this.lerDocs(); return { fim: true, ln }; }
    if (s[ini] === '\n') { this.i++; this.ln++; this.lerDocs(); return { op: '\n', ln }; }
    const num = /^(\d+)(?=[<>])/.exec(s.slice(ini, ini + 6));
    if (num) { this.i += num[1].length; const op = OPS.find(o => s.startsWith(o, this.i)); this.i += op.length; return { op, fd: Number(num[1]), ln }; }
    if ((s[ini] === '<' || s[ini] === '>') && s[ini + 1] === '(') { // <( comando ): a saída vira um arquivo
      if (s[ini] === '>') throw new ErroSintaxe('>( ) is not available in the lab');
      const d = this.dolar(false);
      return { pal: [{ p: d.c, q: true }], cru: s.slice(ini, this.i), ln };
    }
    const op = OPS.find(o => s.startsWith(o, ini));
    if (op) { this.i += op.length; return { op, ln }; }
    const partes = [];
    while (this.i < s.length && !/[ \t\n;&|<>()]/.test(s[this.i])) this.pedaco(partes);
    // lista: a=(x y)
    if (s[this.i] === '(' && partes.length === 1 && partes[0].q === false && /^[A-Za-z_]\w*\+?=$/.test(partes[0].l)) {
      this.i++; const itens = [];
      for (;;) { const t = this.proximo(); if (t.op === ')') break; if (t.fim) throw erroFim(')'); if (t.pal) itens.push(t.pal); else if (t.op !== '\n') throw erroPerto(t.op); }
      return { pal: partes, lista: itens, cru: partes[0].l, ln };
    }
    return { pal: partes, cru: s.slice(ini, this.i), ln };
  }
  lerDocs() {
    for (const d of this.docs.splice(0)) {
      const linhas = [];
      for (;;) {
        if (this.i >= this.s.length) break;
        const f = this.s.indexOf('\n', this.i), fim = f < 0 ? this.s.length : f;
        let l = this.s.slice(this.i, fim); this.i = Math.min(fim + 1, this.s.length); this.ln++;
        if (d.tab) l = l.replace(/^\t+/, '');
        if (l === d.fim) break;
        linhas.push(l);
      }
      const texto = linhas.map(l => l + '\n').join('');
      d.no.palavra = d.puro ? [{ l: texto, q: true }] : new Leitor(texto, 0, d.ln).dentroDeAspas(null);
    }
  }
  pular() { while (this.olhar().op === '\n') this.pegar(); }
  // a palavra reservada, se o próximo token for uma (sem aspas)
  reservada() { const t = this.olhar(); return t.pal && t.pal.length === 1 && t.pal[0].q === false && !t.lista ? t.pal[0].l : null; }
  exigir(p) {
    this.pular();
    const t = this.olhar();
    if (this.reservada() === p) { this.pegar(); return; }
    if (t.fim) throw erroFim();
    throw erroPerto(nomeTok(t));
  }

  // ---------- gramática ----------
  tudo() { const l = this.lista(() => false); const t = this.olhar(); if (!t.fim) throw erroPerto(nomeTok(t)); return l; }
  // Um comando completo por vez, como o bash lê um script: o que vem antes de um erro de sintaxe já rodou.
  linhaCompleta() {
    this.pular();
    if (this.olhar().fim) return null;
    const l = this.lista(t => t.op === '\n');
    const t = this.olhar();
    if (!t.fim && t.op !== '\n') throw erroPerto(nomeTok(t));
    return l;
  }
  lista(para) {
    const itens = [];
    for (;;) {
      while (this.olhar().op === '\n' && !para(this.olhar())) this.pegar();
      const t = this.olhar();
      if (t.fim || para(t) || FECHAM.has(this.reservada()) || t.op === ';;') break;
      const cmd = this.eOu();
      const s = this.olhar();
      if (s.op === ';' || s.op === '&') { this.pegar(); itens.push(s.op === '&' ? { tipo: 'fundo', cmd } : cmd); if (para(this.olhar())) break; } else { itens.push(cmd); if (s.op !== '\n') break; if (para(s)) break; }
    }
    return { tipo: 'lista', itens };
  }
  eOu() {
    let esq = this.pipe();
    while (this.olhar().op === '&&' || this.olhar().op === '||') { const op = this.pegar().op; this.pular(); esq = { tipo: op === '&&' ? 'e' : 'ou', esq, dir: this.pipe() }; }
    return esq;
  }
  pipe() {
    let nega = false;
    while (this.reservada() === '!') { this.pegar(); nega = !nega; }
    const cmds = [this.comando()];
    while (this.olhar().op === '|' || this.olhar().op === '|&') {
      if (this.pegar().op === '|&') (cmds[cmds.length - 1].redir ??= []).push({ op: '>&', fd: 2, palavra: [{ l: '1', q: true }] });
      this.pular(); cmds.push(this.comando());
    }
    return cmds.length === 1 && !nega ? cmds[0] : { tipo: 'pipe', cmds, nega };
  }
  redirecoes(no) {
    while (REDIR.has(this.olhar().op)) no.redir.push(this.redirecao());
    return no;
  }
  redirecao() {
    const { op, fd, ln } = this.pegar(), t = this.pegar();
    if (!t.pal) throw erroPerto(nomeTok(t));
    const no = { op, fd, palavra: t.pal };
    if (op === '<<' || op === '<<-') {
      const puro = t.pal.some(p => p.q);
      this.docs.push({ no, fim: t.pal.map(p => p.l).join(''), puro, tab: op === '<<-', ln });
      no.op = '<<';
    }
    return no;
  }
  // (( conta )): o primeiro ( já foi lido
  contaDupla(tres) {
    const s = this.s; let prof = 2, k = this.i + 1;
    for (; k < s.length && prof; k++) { if (s[k] === '(') prof++; else if (s[k] === ')') prof--; }
    if (prof || s[k - 2] !== ')') return null;
    const t = s.slice(this.i + 1, k - 2); this.i = k; this.tok = null;
    const le = x => new Leitor(x, 0, this.ln).dentroDeAspas(null);
    return tres ? t.split(';').map(le) : le(t);
  }
  bloco(...fins) {
    const l = this.lista(() => false);
    const r = this.reservada();
    if (!l.itens.length || !fins.includes(r)) { const t = this.olhar(); if (t.fim) throw erroFim(); throw erroPerto(nomeTok(t)); }
    return l;
  }
  comando() {
    const t = this.olhar(), ln = t.ln, r = this.reservada();
    if (t.fim) throw erroFim();
    if (t.op === '(' && this.s[this.i] === '(') { const a = this.contaDupla(); if (a) return this.redirecoes({ tipo: 'conta', a, redir: [], ln }); }
    if (t.op === '(') {
      this.pegar();
      const corpo = this.lista(x => x.op === ')');
      if (this.olhar().op !== ')') { if (this.olhar().fim) throw erroFim(')'); throw erroPerto(nomeTok(this.olhar())); }
      this.pegar();
      return this.redirecoes({ tipo: 'sub', corpo, redir: [], ln });
    }
    if (t.op && !REDIR.has(t.op)) throw erroPerto(t.op === '\n' ? 'newline' : t.op);
    if (r === '{') { this.pegar(); const corpo = this.bloco('}'); this.pegar(); return this.redirecoes({ tipo: 'grupo', corpo, redir: [], ln }); }
    if (r === 'if') {
      this.pegar();
      const ramos = []; let senao = null;
      for (;;) {
        const cond = this.bloco('then'); this.pegar();
        ramos.push({ cond, corpo: this.bloco('elif', 'else', 'fi') });
        const f = this.reservada(); this.pegar();
        if (f === 'elif') continue;
        if (f === 'else') { senao = this.bloco('fi'); this.pegar(); }
        break;
      }
      return this.redirecoes({ tipo: 'se', ramos, senao, redir: [], ln });
    }
    if (r === 'while' || r === 'until') {
      this.pegar();
      const cond = this.bloco('do'); this.pegar();
      const corpo = this.bloco('done'); this.pegar();
      return this.redirecoes({ tipo: 'enquanto', ate: r === 'until', cond, corpo, redir: [], ln });
    }
    if (r === 'for') {
      this.pegar();
      if (this.olhar().op === '(' && this.s[this.i] === '(') { // for ((i=0; i<3; i++))
        const p = this.contaDupla(true);
        if (this.olhar().op === ';') this.pegar();
        this.exigir('do'); const corpo = this.bloco('done'); this.pegar();
        return this.redirecoes({ tipo: 'paraC', p, corpo, redir: [], ln });
      }
      const n = this.pegar();
      if (!n.pal) throw erroPerto(nomeTok(n));
      let itens = null;
      this.pular();
      if (this.reservada() === 'in') { this.pegar(); itens = []; while (this.olhar().pal) itens.push(this.pegar().pal); }
      if (this.olhar().op === ';') this.pegar();
      this.exigir('do');
      const corpo = this.bloco('done'); this.pegar();
      return this.redirecoes({ tipo: 'para', nome: n.cru, itens, corpo, redir: [], ln });
    }
    if (r === 'case') {
      this.pegar();
      const alvo = this.pegar().pal; this.exigir('in'); this.pular();
      const casos = [];
      while (this.reservada() !== 'esac') {
        if (this.olhar().op === '(') this.pegar();
        const padroes = [];
        for (;;) { const p = this.pegar(); if (!p.pal) { if (p.fim) throw erroFim(); throw erroPerto(nomeTok(p)); } padroes.push(p.pal); const s = this.pegar(); if (s.op === ')') break; if (s.op !== '|') throw erroPerto(nomeTok(s)); }
        const corpo = this.lista(x => x.op === ';;');
        casos.push({ padroes, corpo });
        if (this.olhar().op === ';;') this.pegar(); else if (this.reservada() !== 'esac') { if (this.olhar().fim) throw erroFim(); throw erroPerto(nomeTok(this.olhar())); }
        this.pular();
      }
      this.pegar();
      return this.redirecoes({ tipo: 'caso', alvo, casos, redir: [], ln });
    }
    if (r === '[[') { this.pegar(); const cond = this.condicao(); return this.redirecoes({ tipo: 'cond', cond, redir: [], ln }); }
    if (r === 'function') { this.pegar(); const n = this.pegar().cru; if (this.olhar().op === '(') { this.pegar(); this.pegar(); } this.pular(); return { tipo: 'funcao', nome: n, corpo: this.comando(), ln }; }
    if (FECHAM.has(r)) throw erroPerto(r);
    // simples: atribuições, palavras e redireções
    const no = { tipo: 'simples', atrib: [], palavras: [], redir: [], ln };
    for (;;) {
      const x = this.olhar();
      if (REDIR.has(x.op)) { no.redir.push(this.redirecao()); continue; }
      if (!x.pal) break;
      this.pegar();
      const m = !no.palavras.length && x.pal[0]?.q === false && /^([A-Za-z_]\w*)(?:\[([^\]]*)\])?(\+?=)/.exec(x.pal[0].l ?? '');
      if (m) no.atrib.push({ nome: m[1], idx: m[2], soma: m[3] === '+=', lista: x.lista, valor: [{ l: x.pal[0].l.slice(m[0].length), q: false }, ...x.pal.slice(1)] });
      else {
        if (x.lista) throw erroPerto('(');
        no.palavras.push(x.pal);
        if (no.palavras.length === 1 && this.olhar().op === '(' && !no.atrib.length) {
          this.pegar();
          if (this.olhar().op !== ')') throw erroPerto(nomeTok(this.olhar()));
          this.pegar(); this.pular();
          return { tipo: 'funcao', nome: x.cru, corpo: this.comando(), ln };
        }
      }
    }
    return no;
  }
  // dentro de [[ ]]
  condicao() {
    const ou = () => { let a = e(); while (this.olhar().op === '||') { this.pegar(); this.pular(); a = { ou: [a, e()] }; } return a; };
    const e = () => { let a = um(); while (this.olhar().op === '&&') { this.pegar(); this.pular(); a = { e: [a, um()] }; } return a; };
    const um = () => {
      if (this.reservada() === '!') { this.pegar(); return { nao: um() }; }
      if (this.olhar().op === '(') { this.pegar(); const a = ou(); if (this.pegar().op !== ')') throw erroPerto(')'); return a; }
      const p = [];
      for (;;) {
        const t = this.olhar();
        if (this.reservada() === ']]' || t.op === '&&' || t.op === '||' || t.op === ')') break;
        if (t.fim || t.op === '\n') throw erroFim(']]');
        this.pegar();
        if (t.op === '<' || t.op === '>') p.push([{ l: t.op, q: false }]);
        else if (t.pal) {
          p.push(t.pal);
          if (t.cru === '=~') { // a expressão regular vai até o espaço, com parênteses e |
            while (/[ \t]/.test(this.s[this.i])) this.i++;
            const partes = []; let prof = 0;
            while (this.i < this.s.length && (prof > 0 || !/\s/.test(this.s[this.i]))) { if (this.s[this.i] === '(') prof++; if (this.s[this.i] === ')') prof--; this.pedaco(partes); }
            p.push(partes);
          }
        } else throw erroPerto(nomeTok(t));
      }
      if (!p.length) throw erroPerto(nomeTok(this.olhar()));
      return { p };
    };
    const c = ou();
    this.exigir(']]');
    return c;
  }
}
const nomeTok = t => t.fim ? 'newline' : t.op === '\n' ? 'newline' : t.op ?? t.cru;

// Sequências de escape de echo -e, printf e $'...'
export function escapes(s) {
  return s.replace(/\\(n|t|r|a|b|e|f|v|\\|'|"|0?[0-7]{1,3}|x[0-9a-fA-F]{1,2})/g, (_, c) => ({ n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"' })[c]
    ?? String.fromCharCode(c[0] === 'x' ? parseInt(c.slice(1), 16) : parseInt(c, 8)));
}

// ---------- contas de $(( )) ----------
// ler(nome) e gravar(nome, valor) acessam as variáveis; o texto já chega com os $x trocados.
export function conta(texto, ler, gravar) {
  const t = texto.match(/\s+|\d+#\w+|\d\w*|[A-Za-z_]\w*|\*\*|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|[-+*/%]=|[-+*/%<>=!?:(),&|^~]/g)?.filter(x => x.trim()) || [];
  if (t.join('') !== texto.replace(/\s+/g, '')) throw new Error(`${texto}: syntax error: invalid arithmetic operator`);
  let i = 0;
  const num = x => {
    if (/^\d/.test(x)) {
      const b = /^(\d+)#(\w+)$/.exec(x); if (b) { const v = parseInt(b[2], b[1]); if (Number.isNaN(v) || [...b[2]].some(c => Number.isNaN(parseInt(c, b[1])))) throw new Error(`${x}: value too great for base (error token is "${x}")`); return v; } // 10#08
      if (/^0[xX][0-9a-fA-F]+$/.test(x)) return parseInt(x, 16);
      if (/^0\d+$/.test(x)) { if (/[89]/.test(x)) throw new Error(`${x}: value too great for base (error token is "${x}")`); return parseInt(x, 8); }
      if (!/^\d+$/.test(x)) throw new Error(`${x}: value too great for base (error token is "${x}")`);
      return Number(x);
    }
    const v = String(ler(x) ?? '').trim();
    return v === '' ? 0 : /^-?\d+$/.test(v) ? (v[0] === '-' ? -num(v.slice(1)) : num(v)) : conta(v, ler, gravar);
  };
  const NIVEIS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%'], ['**']];
  const faz = (op, a, b) => {
    switch (op) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b; case '**': return a ** b;
      case '/': case '%': if (b === 0) throw new Error(`${texto.trim()}: division by 0 (error token is "${b}")`); return op === '/' ? Math.trunc(a / b) : a % b;
      case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b);
      case '==': return +(a === b); case '!=': return +(a !== b); case '&&': return +(!!a && !!b); case '||': return +(!!a || !!b);
      case '&': return a & b; case '|': return a | b; case '^': return a ^ b; case '<<': return a << b; default: return a >> b;
    }
  };
  const bin = n => {
    if (n >= NIVEIS.length) return un();
    let a = bin(n + 1);
    while (NIVEIS[n].includes(t[i])) { const op = t[i++]; a = faz(op, a, n === 10 ? bin(n) : bin(n + 1)); }
    return a;
  };
  const un = () => {
    const x = t[i++];
    if (x === undefined) throw new Error(`${texto}: syntax error: operand expected`);
    if (x === '-') return -un(); if (x === '+') return un(); if (x === '!') return +!un(); if (x === '~') return ~un();
    if (x === '++' || x === '--') { const n = t[i++], v = num(n) + (x === '++' ? 1 : -1); gravar(n, v); return v; }
    if (x === '(') { const v = tudo(); if (t[i++] !== ')') throw new Error(`${texto}: syntax error: missing \`)'`); return v; }
    if (!/^\w/.test(x)) throw new Error(`${texto}: syntax error: operand expected (error token is "${x}")`);
    if (t[i] === '++' || t[i] === '--') { const v = num(x); gravar(x, v + (t[i++] === '++' ? 1 : -1)); return v; }
    return num(x);
  };
  const tern = () => { const a = bin(0); if (t[i] !== '?') return a; i++; const s = atr(); i++; const n = atr(); return a ? s : n; };
  const atr = () => {
    if (/^[A-Za-z_]/.test(t[i] || '') && /^([-+*/%])?=$/.test(t[i + 1] || '')) { const n = t[i], op = t[i + 1]; i += 2; const v = op === '=' ? atr() : faz(op[0], num(n), atr()); gravar(n, v); return v; }
    return tern();
  };
  const tudo = () => { let v = atr(); while (t[i] === ',') { i++; v = atr(); } return v; };
  if (!t.length) return 0;
  const v = tudo();
  if (i < t.length) throw new Error(`${texto}: syntax error in expression (error token is "${t.slice(i).join(' ')}")`);
  return v;
}

// ---------- padrões do shell (* ? [ ]) ----------
// partes: [{ l, q }]; o que está entre aspas vale como texto. Devolve a expressão regular sem as âncoras.
export function padraoRegex(partes, { ponto = '[^/]' } = {}) {
  let out = '';
  for (const { l, q } of partes) {
    if (q) { out += l.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'); continue; }
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '*') out += ponto + '*'; else if (c === '?') out += ponto;
      else if (c === '[' && l.indexOf(']', i + 2) > 0) { const f = l.indexOf(']', i + 2); out += '[' + classesPosix(l.slice(i + 1, f).replace(/^!/, '^').replace(/\\/g, '\\\\')) + ']'; i = f; }
      else out += c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    }
  }
  return out;
}
export const classesPosix = s => s.replace(/\[:(\w+):\]/g, (_, x) => ({ alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f' })[x] || '');

// Raven.sh: leitor de YAML do laboratório (compose, manifesto do Kubernetes, GitHub Actions). Cobre o que esses arquivos
// usam: mapas, listas, texto em bloco (| e >), aspas, { } e [ ], comentários e vários documentos separados por ---.
// Não cobre âncoras (&, *) nem tipos (!!): avisa em vez de adivinhar.
export class ErroYaml extends Error { constructor(m, linha) { super(m); this.linha = linha; } }

const escalar = (t, ln) => {
  if (t === '' || t === '~' || /^null$/i.test(t)) return null;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^[-+]?\d+$/.test(t) && !/^[-+]?0\d/.test(t)) return Number(t);
  if (/^[-+]?(\d+\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return Number(t);
  if (/^[&*!]/.test(t)) throw new ErroYaml(`anchors, aliases and tags (${t.split(' ')[0]}) are not available in the lab`, ln);
  if (/^[@`%]/.test(t)) throw new ErroYaml('found character that cannot start any token', ln);
  return t;
};
const ESC = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', 0: '\0', r: '\r', e: '\x1b', ' ': ' ' };

// corta o comentário e devolve o texto sem ele (o # só vale no começo ou depois de espaço, fora das aspas)
function semComentario(l) { let q = null; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (q === '"' && c === '\\') i++; else if (c === q) q = null; continue; } if ((c === '"' || c === "'") && (i === 0 || /[\s[{,:-]/.test(l[i - 1]))) q = c; else if (c === '#' && (i === 0 || /\s/.test(l[i - 1]))) return l.slice(0, i); } return l; }

class Fluxo { // { a: 1, b: [x, y] } e textos entre aspas
  constructor(t, ln) { this.t = t; this.i = 0; this.ln = ln; }
  pula() { while (/\s/.test(this.t[this.i] || '')) this.i++; }
  aspas() {
    const q = this.t[this.i++]; let r = '';
    for (;;) {
      const c = this.t[this.i++]; if (c === undefined) throw new ErroYaml('found unexpected end of stream', this.ln);
      if (c === q) { if (q === "'" && this.t[this.i] === "'") { r += "'"; this.i++; continue; } return r; }
      if (q === '"' && c === '\\') { const e = this.t[this.i++]; if (e === 'x' || e === 'u') { const n = e === 'x' ? 2 : 4; r += String.fromCharCode(parseInt(this.t.slice(this.i, this.i + n), 16)); this.i += n; } else if (e in ESC) r += ESC[e]; else throw new ErroYaml('found unknown escape character', this.ln); } else r += c;
    }
  }
  valor(chave) {
    this.pula(); const c = this.t[this.i];
    if (c === '"' || c === "'") return this.aspas();
    if (c === '[') { this.i++; const r = []; for (;;) { this.pula(); if (this.t[this.i] === ']') { this.i++; return r; } if (this.t[this.i] === undefined) throw new ErroYaml("did not find expected ',' or ']'", this.ln); r.push(this.valor()); this.pula(); if (this.t[this.i] === ',') this.i++; else if (this.t[this.i] !== ']') throw new ErroYaml("did not find expected ',' or ']'", this.ln); } }
    if (c === '{') { this.i++; const r = {}; for (;;) { this.pula(); if (this.t[this.i] === '}') { this.i++; return r; } if (this.t[this.i] === undefined) throw new ErroYaml("did not find expected ',' or '}'", this.ln); const k = this.valor(true); this.pula(); if (this.t[this.i] === ':') { this.i++; r[k] = this.valor(); } else r[k] = null; this.pula(); if (this.t[this.i] === ',') this.i++; else if (this.t[this.i] !== '}') throw new ErroYaml("did not find expected ',' or '}'", this.ln); } }
    const s = this.i; while (this.i < this.t.length && !/[,\]}]/.test(this.t[this.i]) && !(this.t[this.i] === ':' && (chave || /[\s,}\]]/.test(this.t[this.i + 1] || ' ')))) this.i++;
    const v = this.t.slice(s, this.i).trim(); return chave ? v : escalar(v, this.ln);
  }
}

export function lerYaml(texto) { // devolve a lista de documentos
  const docs = []; let atual = []; const brutas = texto.replace(/\r\n/g, '\n').split('\n'), temFim = [];
  brutas.forEach((l, i) => { if (/^---(\s|$)/.test(l)) { docs.push(atual); atual = []; const r = l.slice(3).trim(); if (r && r[0] !== '#') atual.push({ ln: i + 1, b: r }); } else if (/^\.\.\.\s*$/.test(l)) { docs.push(atual); atual = []; } else atual.push({ ln: i + 1, b: l }); });
  docs.push(atual); void temFim;
  return docs.map(umDocumento).filter(d => d !== undefined);
}
export const lerUm = t => lerYaml(t)[0] ?? null;

function umDocumento(ls) {
  let p = 0; const vazia = l => /^\s*(#.*)?$/.test(l.b);
  const prox = () => { while (p < ls.length && vazia(ls[p])) p++; if (p >= ls.length) return null; const l = ls[p], m = /^( *)(\t?)/.exec(l.b); if (m[2]) throw new ErroYaml('found character that cannot start any token', l.ln); return { ln: l.ln, n: m[1].length, t: semComentario(l.b.slice(m[1].length)).trimEnd() }; };
  const comeca = prox(); if (!comeca) return undefined;
  const chaveDe = t => { // separa "chave: valor"; devolve null se a linha não for de mapa
    if (t[0] === '"' || t[0] === "'") { const f = new Fluxo(t, 0); let k; try { k = f.aspas(); } catch { return null; } const r = t.slice(f.i); return /^\s*:(\s|$)/.test(r) ? [k, r.replace(/^\s*:/, '').trim()] : null; }
    if (/^[[{]/.test(t)) return null; const m = /^(.+?)\s*:(?:\s+(.*)|$)/.exec(t); return m ? [m[1], (m[2] || '').trim()] : null;
  };
  const bloco = (op, n0) => { // | e >
    const m = /^([|>])([-+]?)(\d?)([-+]?)$/.exec(op); const corte = m[2] || m[4]; let n = m[3] ? n0 + Number(m[3]) : null; const out = [];
    for (; p < ls.length; p++) { const b = ls[p].b, q = /^ */.exec(b)[0].length; if (!b.trim()) { out.push(n != null && q > n ? b.slice(n) : ''); continue; } if (n == null) { if (q <= n0) break; n = q; } if (q < n) break; out.push(b.slice(n)); }
    let fim = out.length; while (fim && !out[fim - 1]) fim--; const cauda = out.length - fim, corpo = out.slice(0, fim); let t;
    if (m[1] === '|') t = corpo.join('\n'); else { t = ''; corpo.forEach((l, i) => { if (!i) { t = l; return; } const ant = corpo[i - 1]; if (!l) t += '\n'; else if (!ant) t += l; else t += (/^\s/.test(l) || /^\s/.test(ant) ? '\n' : ' ') + l; }); }
    return t + (corte === '-' || !corpo.length ? '' : corte === '+' ? '\n'.repeat(cauda + 1) : '\n');
  };
  const emLinha = (t, ln, n) => { // valor escrito na mesma linha
    if (/^[|>][-+\d]*$/.test(t)) return bloco(t, n);
    if (/^["'[{]/.test(t)) { // pode continuar nas linhas de baixo
      for (;;) { const f = new Fluxo(t, ln); try { const v = f.valor(); f.pula(); if (f.i < t.length) throw new ErroYaml(t[0] === '"' || t[0] === "'" ? 'did not find expected key' : "did not find expected <document start>", ln); return v; } catch (e) { if (!(e instanceof ErroYaml) || !/stream|',' or/.test(e.message) || p >= ls.length || f.i < t.length) throw e; t += ' ' + semComentario(ls[p++].b).trim(); } }
    }
    if (/:\s/.test(t) || /:$/.test(t)) throw new ErroYaml('mapping values are not allowed in this context', ln);
    for (let x; (x = prox()) && x.n > n && !chaveDe(x.t) && !/^- /.test(x.t); p++) t += ' ' + x.t; // texto simples em várias linhas
    if (prox() && prox().n > n) throw new ErroYaml('mapping values are not allowed in this context', prox().ln);
    return escalar(t, ln);
  };
  const no = n => { const l = prox(); if (/^-(\s|$)/.test(l.t)) return lista(l.n); if (chaveDe(l.t)) return mapa(l.n); p++; return emLinha(l.t, l.ln, n); };
  const lista = n => {
    const r = [];
    for (let l; (l = prox()) && l.n >= n;) {
      if (l.n > n) throw new ErroYaml("did not find expected '-' indicator", l.ln); if (!/^-(\s|$)/.test(l.t)) break;
      const resto = l.t.slice(1), dentro = resto.trim(), col = n + 1 + (resto.length - resto.trimStart().length);
      if (!dentro) { p++; const x = prox(); r.push(x && x.n > n ? no(n) : null); continue; }
      if (/^-(\s|$)/.test(dentro) || chaveDe(dentro)) { ls[p] = { ln: l.ln, b: ' '.repeat(col) + dentro }; r.push(no(n)); } else { p++; r.push(emLinha(dentro, l.ln, n)); }
    } return r;
  };
  const mapa = n => {
    const r = {}, linhas = {};
    for (let l; (l = prox()) && l.n >= n;) {
      if (l.n > n) throw new ErroYaml('did not find expected key', l.ln);
      const c = chaveDe(l.t); if (!c) { if (/^-(\s|$)/.test(l.t)) { throw new ErroYaml('did not find expected key', l.ln); } throw new ErroYaml("could not find expected ':'", l.ln + 1); }
      const [k, v] = c; if (Object.hasOwn(r, k)) throw new ErroYaml(`mapping key "${k}" already defined at line ${linhas[k]}`, l.ln); linhas[k] = l.ln; p++;
      if (v) { r[k] = emLinha(v, l.ln, n); continue; }
      const x = prox(); r[k] = x && (x.n > n || (x.n === n && /^-(\s|$)/.test(x.t))) ? (x.n === n ? lista(n) : no(n)) : null;
    } return r;
  };
  const v = no(-1); const sobra = prox(); if (sobra) throw new ErroYaml('did not find expected <document start>', sobra.ln); return v;
}

// escreve de volta, com as chaves na ordem dada (kubectl e compose ordenam antes de chamar)
export function escreverYaml(v, n = 0, recuo = 0) { // recuo 2: listas um nível para dentro, como o docker compose
  const e = ' '.repeat(n), t = x => { if (typeof x !== 'string') return String(x); if (x.includes('\n')) return null; return x === '' || /^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(x) && !/^-\w/.test(x) || /^\d{4}-\d\d-\d\d|: |\s#|:$|\s$/.test(x) || escalarSeguro(x) !== x ? (/^[^"\\]*$/.test(x) ? `"${x}"` : `'${x.replace(/'/g, "''")}'`) : x; };
  const val = (x, r) => { if (x && typeof x === 'object') { if (!Object.keys(x).length) return Array.isArray(x) ? ' []' : ' {}'; return Array.isArray(x) ? '\n' + escreverYaml(x, r + recuo, recuo) : '\n' + escreverYaml(x, r + 2, recuo); } const s = t(x); return s != null ? ' ' + s : ` |${x.endsWith('\n') ? '' : '-'}\n` + x.replace(/\n$/, '').split('\n').map(l => l ? ' '.repeat(r + 2) + l : '').join('\n'); };
  if (Array.isArray(v)) return v.map(x => { if (x && typeof x === 'object' && Object.keys(x).length) { const c = escreverYaml(x, n + 2, recuo); return e + '- ' + c.slice(n + 2); } return e + '-' + val(x, n); }).join('\n');
  return Object.entries(v).map(([k, x]) => e + k + ':' + val(x, n)).join('\n');
}
const escalarSeguro = x => { try { const v = escalar(x, 0); return /^(yes|no|on|off|y|n)$/i.test(x) || /^0\d/.test(x) ? null : v; } catch { return null; } };

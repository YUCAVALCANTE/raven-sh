// Raven.sh: peças de tela. Todo texto entra no DOM como texto (nunca innerHTML).
import { tx, L } from './i18n.js';
import { retratoVivo, personagem, prepararPersonagem } from './mascote.js';

export function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) if (f != null && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...filhos) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) el.setAttribute(k, v);
  for (const f of filhos.flat(Infinity)) if (f != null && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}

// Ícones de traço pontilhado em grade de 16, como os de um sistema antigo.
const ICONES = {
  fechar: 'M3 3h3v2H3zM10 3h3v2h-3zM5 5h6v2H5zM6 7h4v2H6zM5 9h6v2H5zM3 11h3v2H3zM10 11h3v2h-3z',
  lampada: 'M5 1h6v1h1v1h1v5h-1v1h-1v2H5V9H4V8H3V3h1V2h1zM6 3v3h1V4h2V3zM5 12h6v1H5zM6 14h4v1H6z',
  ajustes: 'M2 3h7v2H2zM13 3h1v2h-1zM10 2h2v4h-2zM2 7h2v2H2zM8 7h6v2H8zM5 6h2v4H5zM2 11h7v2H2zM13 11h1v2h-1zM10 10h2v4h-2z',
  som: 'M1 6h3v4H1zM4 5h1v6H4zM5 4h1v8H5zM6 3h2v10H6zM10 6h1v4h-1zM12 4h1v8h-1zM14 2h1v12h-1z',
  mudo: 'M1 6h3v4H1zM4 5h1v6H4zM5 4h1v8H5zM6 3h2v10H6zM10 5h1v1h-1zM11 6h1v1h-1zM12 7h1v2h-1zM13 6h1v1h-1zM14 5h1v1h-1zM11 9h1v1h-1zM10 10h1v1h-1zM13 9h1v1h-1zM14 10h1v1h-1z',
};
export const icone = nome => s('svg', { class: 'icone', viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true', focusable: 'false', 'shape-rendering': 'crispEdges' }, s('path', { d: ICONES[nome] }));

let vivo;
export function anunciar(msg) {
  vivo = vivo || document.getElementById('anuncio');
  if (!vivo) return;
  vivo.textContent = '';
  setTimeout(() => { vivo.textContent = msg; }, 50);
}

// Ação sem volta: o primeiro clique só pergunta e quem confirma é outro clique, separado.
// Duplo clique, toque duplo e tecla segurada contam como um clique só.
export function cliqueSeparado() {
  let ultimo = -1e9;
  return e => { const colado = e.detail > 1 || e.timeStamp - ultimo < 600; ultimo = e.timeStamp; return !colado; };
}
export const limpar = el => { el.replaceChildren(); return el; };

export const NOMES = {
  raven: { pt: 'Raven, corvo curador do centro', en: 'Raven, keeper of the centre' },
  patch: { pt: 'Patch, colaboradora', en: 'Patch, collaborator' },
  relay: { pt: 'Relay, operador de entregas', en: 'Relay, delivery operator' },
};
export const nomeQuem = q => tx(NOMES[q] || NOMES.raven);
export const retrato = (quem, classe = '') => retratoVivo(quem, classe);

export function fala(quem, ...conteudo) {
  return h('div', { class: `fala fala-${quem}` }, retrato(quem),
    h('div', { class: 'fala-balao' }, h('p', { class: 'fala-quem' }, nomeQuem(quem)), ...conteudo.map(c => typeof c === 'string' ? h('p', {}, rico(c)) : c)));
}

export function retorno(tipo, titulo, ...texto) {
  return h('div', { class: `retorno retorno-${tipo}`, role: tipo === 'nao' ? 'alert' : 'status' },
    h('p', { class: 'retorno-titulo' }, titulo), ...texto.filter(Boolean).map(x => typeof x === 'string' ? h('p', {}, rico(x)) : x));
}

// Texto com `trechos de código` marcados entre crases vira <code>.
// e trecho entre ** ** vira <strong> (com código dentro, se houver).
export function rico(texto) {
  const out = []; let fim = 0; const t = String(texto);
  for (const m of t.matchAll(/`([^`]+)`|\*\*(?=\S)((?:`[^`]*`|[^`])+?)\*\*/g)) {
    if (m.index > fim) out.push(t.slice(fim, m.index));
    out.push(m[1] != null ? h('code', { class: 'cod' }, m[1]) : h('strong', {}, rico(m[2]))); fim = m.index + m[0].length;
  }
  if (fim < t.length) out.push(t.slice(fim));
  return out;
}
// parágrafos separados por linha em branco; linhas que começam com "- " viram lista
export const paragrafos = texto => String(texto).split('\n\n').map(b => /^- /.test(b) ? h('ul', { class: 'lista-texto' }, b.split('\n').map(l => h('li', {}, rico(l.replace(/^- /, ''))))) : h('p', {}, rico(b)));
export const p = (texto, attrs = {}) => h('p', attrs, rico(texto));

// Escolha acessível: um grupo de botões; cada um mostra o retorno da alternativa.
export function escolha(opcoes, aoEscolher) {
  const grupo = h('div', { class: 'opcoes', role: 'group' });
  opcoes.forEach((o, i) => {
    const b = h('button', { class: 'opcao', type: 'button', onclick: () => aoEscolher(o, i, b) },
      h('span', { class: 'opcao-letra', 'aria-hidden': 'true' }, 'ABCDE'[i]), h('span', {}, rico(tx(o.texto))));
    grupo.append(b);
  });
  return grupo;
}

// Bloco de comandos: linhas com $ são comandos; # é comentário.
export function codigo(texto) {
  const pre = h('pre', { class: 'codigo', tabindex: '0' });
  const code = h('code');
  String(texto).split('\n').forEach((linha, i) => {
    if (i) code.append('\n');
    if (/^\s*#/.test(linha)) code.append(h('span', { class: 'cm' }, linha));
    else if (linha.startsWith('$ ')) code.append(h('span', { class: 'p', 'aria-hidden': 'true' }, '$ '), linha.slice(2));
    else code.append(linha);
  });
  pre.append(code);
  return pre;
}

// Moldura de janela de terminal (título na barra) para agrupar um bloco da tela.
export function janela(titulo, ...corpo) {
  return h('section', { class: 'janela' }, h('div', { class: 'janela-barra', 'aria-hidden': 'true' }, titulo), h('div', { class: 'janela-corpo' }, ...corpo));
}
export { L };

// Um monitor grande do centro, com um personagem pousado em cima, e o conteúdo dentro da tela.
export function monitorCom(quem, titulo, ...conteudo) {
  return h('div', { class: 'monitor monitor-leitura' },
    quem instanceof Node ? h('div', { class: 'poleiro poleiro-raven', 'aria-hidden': 'true' }, quem)
      : quem ? h('div', { class: `poleiro poleiro-${quem}`, 'aria-hidden': 'true' }, prepararPersonagem(personagem(quem))) : null,
    h('div', { class: 'monitor-barra', 'aria-hidden': 'true' }, h('span'), h('span'), h('span'), h('b', {}, titulo)),
    h('div', { class: 'tela' }, ...conteudo),
    h('div', { class: 'prateleira', 'aria-hidden': 'true' }));
}

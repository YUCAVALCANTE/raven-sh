// Raven.sh: o turno da noite, o nível avançado do curso. O centro aparece cortado ao meio: a entrada em cima e, embaixo,
// uma sala por chamado. Cada chamado abre quando o console daquele assunto já foi religado; a ordem é livre.
// Nada daqui conta nas missões, nos selos antigos nem no certificado: o progresso mora em estado.avancado.
import { tx, L } from './i18n.js';
import { h, limpar, rico, icone } from './ui.js';
import * as E from './estado.js';
import { nivel } from './logica.js';
import { personagem, prepararPersonagem } from './mascote.js';
import { mundoFeito } from './jornada.js';

const dois = n => String(n).padStart(2, '0');
const base = new URL('../../conteudo/avancado/', import.meta.url);
export const eChamado = id => /^t\d\d$/.test(id || '');
const reg = id => E.estado().avancado.missoes[id];
export const resolvido = id => !!reg(id)?.concluida;
export const resolvidos = C => C.turno.filter(c => resolvido(c.id)).length;
const mundo = (C, c) => C.mundos.find(m => m.numero === c.mundo);
const nomeMundo = m => m.final ? L('projeto final', 'final project') : L(`console ${dois(m.numero)}, ${tx(m.nome)}`, `console ${dois(m.numero)}, ${tx(m.nome)}`);

// abre com o console do assunto religado (ou liberado no teste "Já sei um pouco"); quem já começou nunca perde o acesso
export function aberto(C, id) {
  const c = C.turno.find(x => x.id === id); if (!c) return false;
  const m = mundo(C, c);
  return mundoFeito(C, m) || m.numero <= (E.estado().liberado || 0) || !!reg(id);
}
export const proximoChamado = (C, depois) => {
  const L1 = C.turno.filter(c => !resolvido(c.id) && aberto(C, c.id)), i = C.turno.findIndex(c => c.id === depois), ult = E.estado().avancado.ultima;
  return (!depois && L1.find(c => c.id === ult)) || L1.find(c => C.turno.indexOf(c) > i) || L1[0] || null;
};
const destino = id => `#/${E.viuLicao(id) ? 'missao' : 'licao'}/${id}`;

// o texto do chamado e o laboratório completo só são pedidos quando alguém abre um chamado
export async function carregarChamado(C, id) {
  const [def, lab] = await Promise.all([fetch(new URL(`${id}.json`, base)).then(r => { if (!r.ok) throw new Error(id); return r.json(); }), import('./lab/tudo.js')]);
  const c = C.turno.find(x => x.id === id);
  def.turno = true; def.numero = c.numero; def.Lab = lab.Lab;
  return { ...C, missoes: { ...C.missoes, [id]: def }, mundos: [...C.mundos.map(m => (m.numero === c.mundo ? { ...m, missoes: [...m.missoes, id] } : m))] };
}

const img = n => new URL(`../../img/fosforo/turno-${n}.webp`, import.meta.url).href;
const frase = C => { const n = resolvidos(C), a = C.turno.filter(c => aberto(C, c.id) && !resolvido(c.id)).length; return n === C.turno.length ? L('Os 14 chamados estão resolvidos.', 'All 14 calls are resolved.') : L(`${n} de ${C.turno.length} chamados resolvidos. ${a ? `Você já pode atender ${n ? 'mais ' : ''}${a}.` : 'Os outros abrem com os consoles.'}`, `${n} of ${C.turno.length} calls resolved. ${a ? `You can take ${a} ${n ? 'more ' : ''}now.` : 'The others open with the consoles.'}`); };

// a entrada, mostrada na sala inicial e no mapa, mesmo para quem ainda não abriu nada
export function entradaTurno(C) {
  const algum = C.turno.some(c => aberto(C, c.id)), m = C.mundos[0];
  return h('a', { class: 'entrada-turno', href: '#/turno' },
    h('img', { src: img(0), alt: '', width: 1280, height: 260, loading: 'lazy', decoding: 'async' }),
    h('span', { class: 'entrada-placa' }, h('b', {}, L('Turno da noite', 'Night shift')),
      h('span', {}, L('Nível avançado: 14 chamados com log, serviço, Git remoto, contêiner e cluster.', 'Advanced level: 14 calls with logs, services, remote Git, containers and a cluster.')),
      h('span', { class: 'entrada-estado' }, algum ? frase(C) : L(`O primeiro chamado abre quando você religar o ${nomeMundo(m)}.`, `The first call opens once you bring back ${nomeMundo(m)}.`)),
      h('span', { class: 'btn primario' }, L('Entrar no turno', 'Go to the shift'))));
}

function sala(C, c) {
  const r = reg(c.id), ok = resolvido(c.id), ab = aberto(C, c.id), m = mundo(C, c), nv = ok ? Math.max(1, nivel(r, c.etapas)) : 0, comecou = r && !ok && (r.passo || Object.keys(r.etapas || {}).length);
  const estado = ok ? L('RESOLVIDO', 'RESOLVED') : comecou ? L('EM ANDAMENTO', 'IN PROGRESS') : ab ? L('DISPONÍVEL', 'AVAILABLE') : L(`Abre com o ${nomeMundo(m)}`, `Opens with ${nomeMundo(m)}`);
  const [w, a] = { 4: [640, 200], 5: [640, 200], 14: [1280, 300] }[c.numero] || [320, 200];
  const dentro = [h('span', { class: 'ala-vista' }, h('img', { src: img(c.numero), alt: '', width: w, height: a, loading: c.numero > 5 ? 'lazy' : null, decoding: 'async' })),
    h('span', { class: 'ala-placa' }, h('span', { class: 'ala-n' }, `${L('chamado', 'call')} ${dois(c.numero)}`), h('h2', {}, tx(c.titulo)), h('span', { class: 'ala-tema' }, tx(c.tema)),
      h('span', { class: 'ala-estado' }, h('i', { class: 'ala-luz', 'aria-hidden': 'true' }), estado, ok ? h('span', { class: 'console-niveis', role: 'img', 'aria-label': L(`nível ${nv} de 3`, `level ${nv} of 3`) }, [1, 2, 3].map(n => h('i', { class: n <= nv ? 'on' : '' }))) : null, ok ? h('span', { class: 'ala-nivel', 'aria-hidden': 'true' }, L(`nível ${nv} de 3`, `level ${nv} of 3`)) : null))];
  return h('li', { class: `ala ala-${c.numero} ${ok ? 'resolvida' : ab ? 'aberta' : 'apagada'}` }, ab ? h('a', { class: 'ala-caixa', href: ok ? `#/licao/${c.id}` : destino(c.id) }, dentro) : h('div', { class: 'ala-caixa' }, dentro));
}

export function telaTurno(C, raiz, rodape) {
  const n = resolvidos(C), total = C.turno.length, px = proximoChamado(C), raven = prepararPersonagem(personagem('raven', 'direita'));
  const portaria = h('div', { class: 'portaria' },
    h('p', { class: 'portaria-quadro' }, L('Quadro de chamados', 'Call board')),
    h('p', {}, L('De noite o centro atende ocorrências. Cada sala é um caso do dia a dia de quem cuida de sistemas, com dados de verdade para investigar.', 'At night the centre handles incidents. Each room is a case from the daily life of people who look after systems, with real data to investigate.')),
    h('p', { class: 'portaria-conta' }, frase(C)),
    px ? h('a', { class: 'btn primario', href: destino(px.id) }, L(`Atender o chamado ${dois(px.numero)}`, `Take call ${dois(px.numero)}`)) : n < total ? h('a', { class: 'btn primario', href: '#/mapa' }, L('Religar os consoles', 'Bring the consoles back')) : null);
  limpar(raiz).append(h('div', { class: 'turno' },
    h('div', { class: 'turno-corte' },
      h('header', { class: 'turno-superficie' }, h('img', { src: img(0), alt: '', width: 1280, height: 260 }), h('div', { class: 'turno-ave', 'aria-hidden': 'true' }, raven),
        h('div', { class: 'turno-titulo' }, h('p', { class: 'sobre' }, L('Nível avançado', 'Advanced level')), h('h1', { tabindex: '-1' }, L('Turno da noite', 'Night shift')))),
      h('div', { class: 'turno-andares' }, portaria, h('ol', { class: 'turno-salas', 'aria-label': L('Chamados do turno da noite', 'Night shift calls') }, C.turno.map(c => sala(C, c)))),
      h('div', { class: `turno-selo${n === total ? ' ganho' : ''}` }, h('span', { class: 'lampada', 'aria-hidden': 'true' }, icone('lampada')),
        h('p', {}, h('b', {}, L('Selo Nível avançado', 'Advanced level badge')), ' · ', n === total ? L('aceso: você resolveu os 14 chamados.', 'lit: you resolved all 14 calls.') : L(`acende com os ${total} chamados resolvidos (faltam ${total - n}).`, `lights up once all ${total} calls are resolved (${total - n} to go).`)),
        h('p', { class: 'small' }, rico(L('O certificado do curso não depende do turno: ele continua saindo com as 11 missões dos consoles.', 'The course certificate does not depend on the shift: it still comes with the 11 console missions.'))))),
    h('p', { class: 'turno-volta' }, h('a', { class: 'btn alt', href: '#/mapa' }, L('Voltar aos consoles', 'Back to the consoles'))), rodape()));
}

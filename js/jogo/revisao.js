// Raven.sh: revisão espaçada (caixas de Leitner) e meta semanal.
// As perguntas vêm das missões já concluídas: a pergunta de conferência da lição e as etapas de escolha.
// Acertar de primeira empurra a pergunta para a próxima caixa (volta mais tarde); errar a traz para a primeira.
import { tx, L, t } from './i18n.js';
import { h, limpar, anunciar, escolha, retorno, rico, monitorCom } from './ui.js';
import * as E from './estado.js';
import { cabecaFoco, atualizarBarra, fundoSala } from './foco.js';
import { som } from './som.js';
import { personagem, prepararPersonagem, reagir } from './mascote.js';

const ESPERA = [0, 1, 3, 7, 14, 30]; // dias até a pergunta voltar, por caixa

export function itensDe(C) {
  const st = E.estado();
  const itens = [];
  for (const id of C.ordem) {
    if (!st.missoes[id]?.concluida) continue;
    const def = C.missoes[id];
    itens.push({ id: `${id}:c`, missao: id, pergunta: def.licao.confira.pergunta, opcoes: def.licao.confira.opcoes });
    def.etapas.forEach((e, i) => { if (e.tipo === 'escolha') itens.push({ id: `${id}:${i}`, missao: id, pergunta: e.pergunta, opcoes: e.opcoes }); });
  }
  return itens;
}

export function itensDevidos(C) {
  const st = E.estado(), hoje = E.hoje();
  return itensDe(C).filter(it => {
    const r = st.revisao[it.id];
    if (!r) return true;
    return hoje - r.t >= ESPERA[r.b];
  });
}

export function cartaoRevisao(C) {
  const dev = itensDevidos(C).length;
  const st = E.estado();
  const meta = st.meta?.porSemana || 0, feitos = E.diasNaSemana();
  const escolherMeta = h('div', { class: 'meta-semana', role: 'group', 'aria-label': L('Meta de dias por semana', 'Days per week goal') },
    h('span', { class: 'small' }, L('Meta da semana:', 'Weekly goal:')),
    [2, 3, 5].map(n => h('button', { class: 'btn alt mini', type: 'button', 'aria-pressed': String(meta === n), onclick: e => {
      E.definirMeta(n);
      e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      anunciar(L(`Meta: ${n} dias por semana.`, `Goal: ${n} days a week.`));
    } }, L(`${n} dias`, `${n} days`))));
  return h('section', { class: 'revisao-cartao', 'aria-labelledby': 'rev-t' },
    h('div', {},
      h('h2', { id: 'rev-t', class: 'conquistas-tit', style: 'margin:0 0 4px' }, L('Revisão e meta', 'Review and goal')),
      h('p', { class: 'small', style: 'margin:0' },
        dev ? L(`${dev} ${dev === 1 ? 'pergunta' : 'perguntas'} para revisar hoje.`, `${dev} ${dev === 1 ? 'question' : 'questions'} to review today.`) : L('Nada para revisar agora. Volte amanhã.', 'Nothing to review right now. Come back tomorrow.'),
        meta ? L(` Esta semana: ${feitos} de ${meta} dias.`, ` This week: ${feitos} of ${meta} days.`) : '')),
    escolherMeta,
    dev ? h('a', { class: 'btn', href: '#/revisao' }, L('Revisar agora', 'Review now')) : null);
}

export function telaRevisao(C, raiz) {
  const fila = itensDevidos(C).slice(0, 6);
  const cab = cabecaFoco(0);
  const palco = h('div', { class: 'foco-palco envelope-estreito' });
  const barra = h('div', { class: 'barra-acao' });
  limpar(raiz).append(h('article', { class: 'foco revisao' }, fundoSala(5), cab, palco, barra));
  const raven = prepararPersonagem(personagem('raven'));
  if (!fila.length) {
    palco.append(h('h1', { tabindex: '-1' }, L('Nada para revisar agora', 'Nothing to review right now')), raven,
      h('p', { class: 'lead' }, L('As perguntas das missões concluídas voltam aqui com o tempo: primeiro no dia seguinte, depois mais espaçadas.', 'Questions from completed missions come back here over time: first the next day, then further apart.')));
    barra.append(h('a', { class: 'btn primario grande', href: '#/mapa' }, L('Voltar ao mapa', 'Back to the map')));
    return null;
  }
  let i = 0, acertos = 0;
  function mostrar() {
    atualizarBarra(cab, i / fila.length);
    const it = fila[i];
    const ret = h('div', { 'aria-live': 'polite' });
    const seguir = h('button', { class: 'btn primario grande', type: 'button', disabled: true, onclick: () => { i++; i < fila.length ? mostrar() : fim(); } }, t('seguir'));
    let primeira = true, feito = false;
    const grupo = escolha(it.opcoes, (o, k, b) => {
      if (feito) return;
      b.classList.add(o.ok ? 'certa' : 'errada');
      limpar(ret).append(retorno(o.ok ? 'ok' : 'nao', o.ok ? t('ok') : t('nao'), tx(o.fb)));
      som(o.ok ? 'ok' : 'erro');
      reagir(raven, o.ok ? 'feliz' : 'pensa');
      if (primeira) { E.responderRevisao(it.id, !!o.ok); if (o.ok) acertos++; primeira = false; }
      if (o.ok) { feito = true; grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-disabled', 'true')); seguir.disabled = false; seguir.focus(); }
    });
    limpar(palco).append(h('div', { class: 'com-monitor', style: 'padding-left:0;padding-right:0' }, monitorCom(raven, 'revisao: ~/memoria', h('p', { class: 'etapa-rotulo' }, L(`Revisão · ${i + 1} de ${fila.length} · ${tx(C.missoes[it.missao].titulo)}`, `Review · ${i + 1} of ${fila.length} · ${tx(C.missoes[it.missao].titulo)}`)),
      h('h1', { tabindex: '-1' }, rico(tx(it.pergunta))), grupo, ret)));
    limpar(barra).append(seguir);
    palco.querySelector('h1').focus();
  }
  function fim() {
    E.concluirRevisao();
    atualizarBarra(cab, 1);
    som('fim');
    limpar(palco).append(h('div', { class: 'com-monitor', style: 'padding-left:0;padding-right:0' }, monitorCom(raven, 'revisao: ~/memoria', h('p', { class: 'etapa-rotulo' }, L('Revisão feita', 'Review done')),
      h('h1', { tabindex: '-1' }, L(`${acertos} de ${fila.length} de primeira`, `${acertos} of ${fila.length} first time`)),
      h('p', { class: 'lead' }, L('O que você errou volta amanhã; o que acertou volta mais tarde.', 'What you missed comes back tomorrow; what you got right comes back later.')))));
    limpar(barra).append(h('a', { class: 'btn primario grande', href: '#/mapa' }, L('Voltar ao mapa', 'Back to the map')));
    reagir(raven, 'comemora');
    palco.querySelector('h1').focus();
  }
  mostrar();
  return null;
}

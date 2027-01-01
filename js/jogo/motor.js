// Raven.sh: o fluxo de uma missão. Primeiro a lição curta (a ideia + um exemplo resolvido + uma
// pergunta para conferir); depois as etapas, uma por vez, numa tela focada:
//  - escolha: uma pergunta com alternativas, cada uma com o seu retorno;
//  - previsao: antes de rodar um comando, a pessoa escolhe o que acha que vai aparecer; depois ele roda de verdade;
//  - terminal: um pedido com objetivos que se marcam sozinhos enquanto a pessoa usa o laboratório;
//  - ordenar: pôr passos na ordem certa (botões subir/descer, acessível por teclado).
// No fim, a transferência (um caso novo, sem copiar) e a comemoração.
import { oiDaTela } from './espera.js';
import { tx, L, t } from './i18n.js';
import { h, limpar, anunciar, fala, retorno, escolha, codigo, rico, paragrafos, janela, monitorCom } from './ui.js';
import * as E from './estado.js';
import { shellPara, prepararEtapa, checarEtapa, marcaDe, avisoPara } from './laboratorio.js';
import { criarTerminal } from './terminal.js';
import { criarPainel } from './painel.js';
import { nivel, xp } from './logica.js';
import { personagem, prepararPersonagem, reagir, reagirTodos } from './mascote.js';
import { cabecaFoco, atualizarBarra, fundoSala } from './foco.js';
import { confete } from './cena.js';
import { som } from './som.js';
import { vozDoBicho } from './voz.js';
import { ev } from './metricas.js';
import { mundoDe, mundoFeito } from './jornada.js';
import { calcularConquistas } from './conquistas.js';

const dois = n => String(n).padStart(2, '0');
const salaDe = m => (m.final ? 11 : m.numero);
// nas missões do turno da noite o lugar chama "chamado", não "console"
const lugar = (def, m) => def.turno ? L(`Chamado ${dois(def.numero)} · ${tx(m.nome)}`, `Call ${dois(def.numero)} · ${tx(m.nome)}`) : L(`Console ${dois(m.numero)} · ${tx(m.nome)}`, `Console ${dois(m.numero)} · ${tx(m.nome)}`);
const maquina = (def, m) => def.turno ? `turno-${dois(def.numero)}` : `console-${dois(m.numero)}`;
const NOMES_NIVEL = () => [null, L('Reconhecer', 'Recognise'), L('Aplicar', 'Apply'), L('Transferir', 'Transfer')];

// ---------- lição ----------
export function mostrarLicao(C, id, raiz, { aoComecar }) {
  const def = C.missoes[id], m = mundoDe(C, id), l = def.licao;
  const cab = cabecaFoco(0, { turno: def.turno });
  const palco = h('div', { class: 'foco-palco envelope-estreito' });
  const barra = h('div', { class: 'barra-acao' });
  limpar(raiz).append(h('article', { class: def.turno ? 'foco licao do-turno' : 'foco licao' }, fundoSala(salaDe(m), def.turno), cab, palco, barra));
  oiDaTela(raiz.firstChild, () => [...raiz.querySelectorAll('.personagem')], b => reagir(b, 'feliz'));
  ev('licao_inicio', { licao: id });

  const ret = h('div', { 'aria-live': 'polite' });
  const comecar = h('button', { class: 'btn primario grande', type: 'button', onclick: () => { E.marcarLicao(id); som('ligar'); aoComecar(); } }, def.turno ? L('Atender o chamado', 'Take the call') : L('Começar a missão', 'Start the mission'));
  let respondeu = false;
  const grupo = escolha(l.confira.opcoes, (o, i, b) => {
    if (respondeu && grupo.querySelector('.certa')) return;
    b.classList.add(o.ok ? 'certa' : 'errada');
    limpar(ret).append(retorno(o.ok ? 'ok' : 'nao', o.ok ? t('ok') : t('nao'), tx(o.fb)));
    som(o.ok ? 'ok' : 'erro');
    if (o.ok) { respondeu = true; grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-disabled', 'true')); atualizarBarra(cab, 1); comecar.focus(); }
  });
  palco.classList.add('com-monitor');
  palco.append(monitorCom(def.quem || 'raven', `${maquina(def, m)}: ~/licao`,
    h('p', { class: 'etapa-rotulo' }, lugar(def, m)),
    h('h1', { tabindex: '-1' }, tx(def.titulo)),
    fala(def.quem || 'raven', ...tx(def.abertura).split('\n\n')),
    janela(L('a-ideia.txt', 'the-idea.txt'), h('h2', {}, L('A ideia', 'The idea')), ...paragrafos(tx(l.ideia))),
    ...(l.blocos || []).map(b => janela(b.arquivo, h('h2', {}, tx(b.titulo)), paragrafos(tx(b.texto)), b.codigo ? codigo(tx(b.codigo)) : null, b.nota ? paragrafos(tx(b.nota)) : null)),
    !l.exemplo ? null : janela(L('exemplo-resolvido.sh', 'worked-example.sh'), h('h2', {}, L('Exemplo resolvido', 'Worked example')), codigo(tx(l.exemplo)), l.nota ? h('p', { class: 'small' }, rico(tx(l.nota))) : null, l.real ? codigo(l.real) : null),
    janela(L('confira.txt', 'check.txt'), h('h2', {}, L('Confira se ficou claro', 'Check you got it')), h('p', { class: 'pergunta' }, rico(tx(l.confira.pergunta))), grupo, ret)));
  barra.append(comecar, h('button', { class: 'btn alt', type: 'button', onclick: () => { E.marcarLicao(id); aoComecar(); } }, L('Já sei, pular', 'I know this, skip')));
  atualizarBarra(cab, 0.5);
  return null;
}

// ---------- missão ----------
export function abrirMissao(C, id, raiz, { aoTerminar, aoProxima }) {
  const def = C.missoes[id], m = mundoDe(C, id);
  const etapas = [...def.etapas, ...(def.transferencia ? [{ ...def.transferencia, transf: true }] : [])];
  const reg = E.missao(id);
  let i = Math.min(reg.passo || 0, etapas.length - 1);
  const retomou = i > 0;
  let sh = null, encerrar = [];

  const passos = h('ol', { class: 'passos', 'aria-label': L('Etapas da missão', 'Mission steps') });
  const cab = cabecaFoco(passos, { turno: def.turno });
  const palco = h('div', { class: 'foco-palco envelope' });
  const barra = h('div', { class: 'barra-acao' });
  limpar(raiz).append(h('article', { class: def.turno ? 'foco missao do-turno' : 'foco missao' }, fundoSala(salaDe(m), def.turno), cab, palco, barra));
  oiDaTela(raiz.firstChild, () => [...raiz.querySelectorAll('.personagem')], b => reagir(b, 'feliz'));
  ev('licao_inicio', { licao: id });

  function pintarPassos() {
    passos.replaceChildren(...etapas.map((e, k) => h('li', { class: k < i ? 'feito' : k === i ? 'atual' : '', 'aria-current': k === i ? 'step' : null },
      h('span', { class: 'visualmente-oculto' }, e.transf ? L('Transferência', 'Transfer') : L(`Etapa ${k + 1}`, `Step ${k + 1}`), k < i ? L(', feita', ', done') : k === i ? L(', atual', ', current') : ''))));
  }

  function proxima() {
    encerrar.forEach(f => f()); encerrar = [];
    i++;
    if (i >= etapas.length) return concluir();
    E.salvarPasso(id, i);
    mostrar();
  }

  function cabecalho(e) {
    const rot = e.transf ? def.turno ? L('Por sua conta', 'On your own') : L('Transferência · agora sem copiar', 'Transfer · now without copying') : L(`Etapa ${i + 1} de ${def.etapas.length}`, `Step ${i + 1} of ${def.etapas.length}`);
    return [
      h('div', { class: 'missao-topo' },
        h('p', { class: 'etapa-rotulo' }, `${def.turno ? L('Chamado', 'Call') : 'Console'} ${dois(def.turno ? def.numero : m.numero)} · ${tx(def.titulo)} · ${rot}`),
        h('h1', { tabindex: '-1' }, rico(tx(e.titulo || def.titulo)))),
      e.transf ? h('div', { class: 'transf-aviso' }, h('h2', {}, L('Um caso novo', 'A new case')),
        h('p', {}, def.turno ? L('Sem passo a passo. O que vale é o estado em que você deixa as coisas, e há mais de um caminho certo.', 'No step by step. What counts is the state you leave things in, and there is more than one right way.') : L('Um pedido parecido, num laboratório diferente. É aqui que dá para ver se a ideia ficou: tente sem abrir o exemplo completo.', 'A similar request in a different lab. This is where you can tell whether the idea stuck: try without opening the full example.'))) : null,
      fala(e.quem || def.quem || 'raven', ...paragrafos(tx(e.pedido))),
    ].filter(Boolean);
  }
  // A estação de trabalho: o personagem pousado em cima de um monitor CRT, falando num balão; dentro da tela,
  // dois painéis como no tmux (trabalho à esquerda, estado à direita) e uma barra de status.
  // Embaixo do monitor, os botões físicos e a "impressora" onde saem as pistas.
  function estacao(e, esquerda, direita, { botoes = null, abaixo = null, status = null } = {}) {
    const quem = e.quem || def.quem || 'raven';
    const [topo, ...resto] = cabecalho(e);
    return h('div', { class: 'estacao' },
      h('div', { class: 'estacao-cena' },
        h('div', { class: 'estacao-texto' }, topo, ...resto),
        h('div', { class: `estacao-ave ave-${quem}`, 'aria-hidden': 'true' }, prepararPersonagem(personagem(quem)))),
      h('div', { class: 'monitor estacao-monitor' },
        h('div', { class: 'monitor-barra', 'aria-hidden': 'true' }, h('span'), h('span'), h('span'), h('b', {}, def.turno ? L(`turno da noite: chamado ${dois(def.numero)}`, `night shift: call ${dois(def.numero)}`) : `raven@centro: console-${dois(m.numero)}`)),
        h('div', { class: 'tela estacao-tela' },
          h('div', { class: `tmux${def.turno ? ' largo' : ''}${def.turno && !(e.painel || []).some(x => ['git', 'esteira', 'containers', 'cluster'].includes(x)) ? ' folgado' : ''}` }, h('div', { class: 'pane pane-trab' }, ...esquerda), h('div', { class: 'pane pane-estado' }, direita)),
          h('div', { class: 'tmux-status', 'aria-hidden': 'true' },
            h('span', { class: 'tmux-sessao' }, `[${maquina(def, m)}]`), h('span', {}, '0:bash*'), h('span', {}, L('1:estado', '1:state')),
            h('span', { class: 'espaco' }), status || h('span', {}, 'raven-os'))),
        botoes ? h('div', { class: 'estacao-queixo' }, botoes) : h('div', { class: 'estacao-queixo vazio', 'aria-hidden': 'true' })),
      abaixo ? h('div', { class: 'impressora' }, abaixo) : null);
  }

  function seguirBotao(rotulo = t('seguir')) {
    const b = h('button', { class: 'btn primario grande', type: 'button', disabled: true, onclick: proxima }, rotulo);
    limpar(barra).append(b);
    return b;
  }

  function registrar(e, extra = {}) {
    E.registrarEtapa(id, i, { ...extra, transf: !!e.transf });
  }

  function mostrar() {
    pintarPassos();
    const e = etapas[i];
    limpar(palco);
    const fazer = { escolha: etapaEscolha, previsao: etapaPrevisao, terminal: etapaTerminal, ordenar: etapaOrdenar }[e.tipo];
    fazer(e);
    if (retomou && i === Math.min(reg.passo || 0, etapas.length - 1) && !mostrar.avisou) {
      mostrar.avisou = true;
      palco.querySelector('.missao-topo')?.append(h('p', { class: 'small', role: 'status' }, L('Você parou aqui da última vez. Continuando de onde saiu.', 'You stopped here last time. Picking up where you left off.')));
    }
    const h1 = palco.querySelector('h1');
    h1?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  // ----- escolha -----
  function etapaEscolha(e) {
    const ret = h('div', { 'aria-live': 'polite' });
    const seguir = seguirBotao();
    let errou = false, feito = false;
    const ator = palco.querySelector('.personagem');
    const grupo = escolha(e.opcoes, (o, k, b) => {
      if (feito) return;
      b.classList.add(o.ok ? 'certa' : 'errada');
      limpar(ret).append(retorno(o.ok ? 'ok' : 'nao', o.ok ? t('ok') : t('nao'), tx(o.fb)));
      ev('resposta', { licao: id, exercicio: `${id}.${e.transf ? 'T' : i}`, acertou: !!o.ok, detalhe: o.ok ? null : `opcao ${k}` });
      reagir(ator, o.ok ? 'feliz' : 'pensa');
      som(o.ok ? 'ok' : 'erro');
      if (!o.ok) { errou = true; E.registrarErro(id, tx(o.texto)); return; }
      feito = true;
      grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-disabled', 'true'));
      registrar(e, { pista: errou ? 1 : 0 });
      seguir.disabled = false; seguir.focus();
    });
    palco.append(h('div', { class: 'envelope-estreito com-monitor', style: 'padding-left:0;padding-right:0' }, monitorCom(e.quem || def.quem || 'raven', `${maquina(def, m)}: ~/pergunta`, ...cabecalho(e), h('p', { class: 'pergunta' }, rico(tx(e.pergunta))), grupo, ret)));
  }

  // ----- previsão: escolher o que vai aparecer, depois rodar de verdade -----
  function etapaPrevisao(e) {
    if (!sh || e.cenario || e.transf) sh = shellPara(C, def, i); else prepararEtapa(sh, e);
    const term = criarTerminal(sh, { titulo: 'tty1', id: `t${i}` });
    const painel = criarPainel(sh, { quais: e.painel, raiz: e.raiz });
    const ret = h('div', { 'aria-live': 'polite' });
    const seguir = seguirBotao();
    let feito = false;
    const grupo = escolha(e.opcoes, (o, k, b) => {
      if (feito) return;
      feito = true;
      b.classList.add(o.ok ? 'certa' : 'errada');
      if (!o.ok) grupo.querySelectorAll('button')[e.opcoes.findIndex(x => x.ok)].classList.add('certa');
      grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-disabled', 'true'));
      E.registrarPrevisao(id, e.transf ? 'T' : i, !!o.ok);
      ev('resposta', { licao: id, exercicio: `${id}.${e.transf ? 'T' : i}`, acertou: !!o.ok, detalhe: o.ok ? null : 'previsao' });
      term.executar(e.comando);
      painel.desenhar();
      limpar(ret).append(retorno(o.ok ? 'ok' : 'info', o.ok ? L('Previsão certa!', 'Spot on!') : L('O terminal mostrou outra coisa', 'The terminal showed something else'),
        L('Compare a sua previsão com a saída real, no terminal.', 'Compare your prediction with the real output, in the terminal.'), tx(e.explica)));
      reagirTodos(o.ok ? 'feliz' : 'pensa', palco);
      som(o.ok ? 'ok' : 'pista');
      registrar(e, { pista: 0 });
      seguir.disabled = false;
      seguir.focus();
    });
    palco.append(estacao(e, [
      h('p', { class: 'pane-titulo' }, L('# previsão', '# prediction')),
      h('p', { class: 'pergunta' }, rico(tx(e.pergunta))), codigo('$ ' + e.comando),
      h('p', { class: 'small' }, L('Escolha antes de rodar. Errar a previsão não tira ponto: é para comparar depois.', 'Choose before running. A wrong prediction costs nothing: it\'s there to compare afterwards.')),
      grupo, ret, term.el], painel.el));
  }

  // ----- terminal: objetivos que se marcam sozinhos -----
  function etapaTerminal(e) {
    if (!sh || e.cenario || e.transf) sh = shellPara(C, def, i); else prepararEtapa(sh, e);
    let marca = marcaDe(sh);
    let pistas = 0, demo = false, feito = false;
    const objs = e.objetivos.map(o => ({ o, li: h('li', {}, rico(tx(o.texto))), ok: false, memo: {} }));
    const lista = h('ul', { class: 'objetivos', 'aria-label': L('Objetivos', 'Goals') }, objs.map(x => x.li));
    const ret = h('div', { 'aria-live': 'polite' });
    const seguir = seguirBotao();
    const painel = criarPainel(sh, { quais: e.painel, raiz: e.raiz });
    const contagem = h('span', {});
    const term = criarTerminal(sh, { titulo: e.transf ? 'tty2' : 'tty1', id: `t${i}`,
      avisar: def.turno ? (linha, res) => { const k = feito ? -1 : avisoPara(sh, e, linha, res); if (k < 0) return null; ultimoAviso = k; return tx(e.avisos[k].diga); } : null,
      aoRodar: (linha, res) => { if (!/^#/.test(linha) && !def.turno) E.contarComando(); conferir(res); } });
    let ultimoAviso = null;

    function conferir(res) {
      painel.desenhar();
      let novos = 0;
      for (const x of objs) {
        const ok = checarEtapa(sh, x.o, marca, x.memo);
        if (ok && !x.ok) novos++;
        x.ok = ok;
        x.li.classList.toggle('ok', ok);
      }
      if (res?.codigo && !feito) {
        const err = res.linhas.find(l => l.t === 'err');
        ev('resposta', { licao: id, exercicio: `${id}.${e.transf ? 'T' : i}`, acertou: false, detalhe: def.turno ? (ultimoAviso == null ? 'codigo' : `aviso ${ultimoAviso}`) : err ? err.s.replace(/['"].*?['"]/g, '…').slice(0, 120) : 'codigo' });
        if (err) E.registrarErro(id, err.s);
      }
      const prontos = objs.filter(x => x.ok).length;
      contagem.textContent = L(`pedido ${prontos}/${objs.length}`, `request ${prontos}/${objs.length}`);
      if (novos && prontos < objs.length) { som('objetivo'); anunciar(L(`Objetivo cumprido: ${prontos} de ${objs.length}.`, `Goal met: ${prontos} of ${objs.length}.`)); }
      if (prontos === objs.length && !feito) {
        feito = true;
        registrar(e, { pista: pistas, demo });
        ev('resposta', { licao: id, exercicio: `${id}.${e.transf ? 'T' : i}`, acertou: true });
        limpar(ret).append(retorno('ok', L('Pedido atendido!', 'Request done!'), tx(e.sucesso) || L('Todos os objetivos foram cumpridos.', 'Every goal is met.')));
        reagirTodos('comemora', palco);
        som('ok');
        seguir.disabled = false;
        anunciar(L('Pedido atendido. Botão Seguir liberado.', 'Request done. Continue button enabled.'));
      }
    }

    // pistas em degraus; a última é o exemplo comentado (marca a etapa como "com exemplo")
    const listaPistas = h('ol', { class: 'pistas-lista' });
    const totalPistas = (e.pistas || []).length + 1;
    const botaoPista = h('button', { class: 'btn alt mini', type: 'button' });
    const pintarBotao = () => {
      botaoPista.textContent = pistas < totalPistas - 1 ? L(`Preciso de uma pista (${pistas + 1} de ${totalPistas})`, `I need a hint (${pistas + 1} of ${totalPistas})`) : L('Mostrar o exemplo completo', 'Show the full example');
      botaoPista.hidden = pistas >= totalPistas;
    };
    botaoPista.addEventListener('click', () => {
      if (pistas < totalPistas - 1) {
        listaPistas.append(h('li', { class: 'pista' }, h('p', { class: 'pista-rotulo' }, L(`Pista ${pistas + 1}`, `Hint ${pistas + 1}`)), h('p', {}, rico(tx(e.pistas[pistas])))));
      } else {
        demo = true;
        const comandos = e.solucao.map(c => '$ ' + c).join('\n');
        listaPistas.append(h('li', { class: 'pista' }, h('p', { class: 'pista-rotulo' }, L('Exemplo completo', 'Full example')),
          codigo((e.comentario ? '# ' + tx(e.comentario) + '\n' : '') + comandos),
          h('button', { class: 'btn alt mini', type: 'button', onclick: ev2 => { ev2.currentTarget.disabled = true; for (const c of e.solucao) term.executar(c); } }, L('Rodar o exemplo no terminal', 'Run the example in the terminal'))));
      }
      pistas++;
      pintarBotao();
      som('pista');
      reagirTodos('pensa', palco);
      listaPistas.lastElementChild?.focus?.();
    });
    pintarBotao();

    const reiniciar = h('button', { class: 'btn alt mini', type: 'button', onclick: () => {
      sh = shellPara(C, def, i); marca = marcaDe(sh); objs.forEach(x => { x.memo = {}; });
      term.trocarShell(sh); painel.trocarShell(sh); term.limpar();
      term.info(L('Laboratório reiniciado: tudo voltou ao começo desta etapa.', 'Lab reset: everything is back to the start of this step.'));
      conferir();
    } }, L('Reiniciar o laboratório', 'Reset the lab'));

    palco.append(estacao(e, [h('p', { class: 'pane-titulo' }, L('# pedido.txt', '# request.txt')), lista, term.el, ret], painel.el,
      { botoes: h('div', { class: 'acoes' }, botaoPista, reiniciar), abaixo: h('div', { class: 'pistas' }, listaPistas), status: contagem }));
    if (e.boas) term.info(tx(e.boas));
    conferir();
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => term.focar(), 60);
  }

  // ----- ordenar -----
  function etapaOrdenar(e) {
    const seguir = seguirBotao();
    const ret = h('div', { 'aria-live': 'polite' });
    // embaralha de um jeito fixo (sempre a mesma ordem inicial, nunca a certa)
    const ordem = e.itens.map((_, k) => k);
    const desloc = Math.max(1, Math.floor(ordem.length / 2));
    let atual = ordem.map((_, k) => ordem[(k * 2 + desloc) % ordem.length]);
    if (new Set(atual).size !== ordem.length) atual = ordem.slice().reverse();
    let tentativas = 0, feito = false;
    const ul = h('ol', { class: 'ordenar', 'aria-label': L('Passos para ordenar', 'Steps to order') });
    function pintar(foco) {
      ul.replaceChildren(...atual.map((k, pos) => h('li', { 'data-k': k },
        h('span', {}, rico(tx(e.itens[k]))),
        h('button', { type: 'button', 'aria-label': L(`Subir: ${tx(e.itens[k])}`, `Move up: ${tx(e.itens[k])}`), disabled: pos === 0 || feito, onclick: () => mover(pos, -1) }, '↑'),
        h('button', { type: 'button', 'aria-label': L(`Descer: ${tx(e.itens[k])}`, `Move down: ${tx(e.itens[k])}`), disabled: pos === atual.length - 1 || feito, onclick: () => mover(pos, 1) }, '↓'))));
      if (foco) ul.querySelector(`li[data-k="${foco.k}"] button:nth-of-type(${foco.dir < 0 ? 1 : 2})`)?.focus() || ul.querySelector(`li[data-k="${foco.k}"] button:not([disabled])`)?.focus();
    }
    function mover(pos, dir) {
      const k = atual[pos];
      [atual[pos], atual[pos + dir]] = [atual[pos + dir], atual[pos]];
      som('clique');
      pintar({ k, dir });
      const nova = atual.indexOf(k) + 1;
      anunciar(L(`${tx(e.itens[k])}: posição ${nova}`, `${tx(e.itens[k])}: position ${nova}`));
    }
    const conferirBtn = h('button', { class: 'btn alt', type: 'button', onclick: () => {
      if (feito) return;
      tentativas++;
      const certos = atual.map((k, pos) => k === pos);
      ul.querySelectorAll('li').forEach((li, pos) => { li.classList.toggle('certa', certos[pos]); li.classList.toggle('errada', !certos[pos]); });
      const ok = certos.every(Boolean);
      ev('resposta', { licao: id, exercicio: `${id}.${e.transf ? 'T' : i}`, acertou: ok, detalhe: ok ? null : `${certos.filter(Boolean).length}/${certos.length}` });
      if (!ok) {
        limpar(ret).append(retorno('nao', t('nao'), L(`${certos.filter(Boolean).length} de ${certos.length} estão no lugar certo (borda verde).`, `${certos.filter(Boolean).length} of ${certos.length} are in the right place (green border).`), tentativas > 1 ? tx(e.dica) : null));
        som('erro'); reagirTodos('pensa', palco);
        return;
      }
      feito = true;
      pintar();
      ul.querySelectorAll('li').forEach(li => li.classList.add('certa'));
      limpar(ret).append(retorno('ok', t('ok'), tx(e.fb)));
      som('ok'); reagirTodos('feliz', palco);
      registrar(e, { pista: tentativas > 1 ? 1 : 0 });
      conferirBtn.disabled = true;
      seguir.disabled = false; seguir.focus();
    } }, L('Conferir a ordem', 'Check the order'));
    pintar();
    palco.append(h('div', { class: 'envelope-estreito com-monitor', style: 'padding-left:0;padding-right:0' }, monitorCom(e.quem || def.quem || 'raven', `${maquina(def, m)}: ~/ordem`, ...cabecalho(e), h('p', { class: 'pergunta' }, rico(tx(e.pergunta))), ul, conferirBtn, ret)));
  }

  // ----- fim da missão -----
  function concluir() {
    encerrar.forEach(f => f()); encerrar = [];
    const antes = calcularConquistas(C, E.estado()).filter(c => c.ganha).map(c => c.id);
    E.concluirMissao(id);
    ev('licao_fim', { licao: id });
    const r = E.missao(id);
    const nv = nivel(r, def.etapas.length);
    const novas = calcularConquistas(C, E.estado()).filter(c => c.ganha && !antes.includes(c.id));
    const mundoOk = !def.turno && mundoFeito(C, m);
    passos.querySelectorAll('li').forEach(li => { li.className = 'feito'; });
    atualizarBarra(cab, 1);
    const raven = prepararPersonagem(personagem(def.quem || 'raven', 'direita'));
    const palcoFim = h('div', { class: 'fim-palco' }, raven, confete());
    const conceitos = def.conceitos || [];
    limpar(palco).append(h('div', { class: 'fim-missao envelope-estreito' },
      h('p', { class: 'etapa-rotulo' }, mundoOk ? L(`Console ${dois(m.numero)} · ONLINE`, `Console ${dois(m.numero)} · ONLINE`) : def.turno ? L(`Chamado ${dois(def.numero)} · resolvido`, `Call ${dois(def.numero)} · resolved`) : L('Missão concluída', 'Mission complete')),
      h('h1', { tabindex: '-1' }, def.final && !def.turno ? L('O centro voltou a operar', 'The centre is operating again') : mundoOk ? L(`${tx(m.nome)}: console religado!`, `${tx(m.nome)}: console back online!`) : tx(def.titulo)),
      palcoFim,
      fala(def.quem || 'raven', tx(def.despedida) || L('Bom trabalho. O centro está um pouco mais vivo.', 'Good work. The centre is a little more alive.')),
      h('div', { class: 'selo-nivel', role: 'img', 'aria-label': L(`Nível ${nv} de 3: ${NOMES_NIVEL()[nv]}`, `Level ${nv} of 3: ${NOMES_NIVEL()[nv]}`) }, [1, 2, 3].map(n => h('i', { class: n <= nv ? 'on' : '' }))),
      h('p', {}, h('b', {}, `${L('Nível', 'Level')}: ${NOMES_NIVEL()[nv]}`), def.turno ? L(' · conta no turno da noite', ' · counts towards the night shift') : ` · +${xp(r)} XP`),
      h('p', { class: 'small' }, nv === 1 ? L('Você concluiu usando algum exemplo completo. Volte depois e faça sem ele para subir de nível.', 'You finished using a full example. Come back later and do it without it to level up.')
        : nv === 2 ? L('Você fez as etapas sozinho. Resolva a transferência sem o exemplo para chegar a Transferir.', 'You did the steps on your own. Solve the transfer without the example to reach Transfer.')
          : L('Você fez tudo e ainda aplicou a ideia num caso novo.', 'You did it all and applied the idea to a new case.')),
      conceitos.length ? janela(L('caderno.txt', 'notebook.txt'), h('h2', {}, L('Para o caderno', 'For your notebook')),
        h('dl', { class: 'resumo' }, conceitos.map(c => [h('dt', {}, h('b', {}, h('code', { class: 'cod' }, tx(c.termo)))), h('dd', { style: 'margin:0 0 8px' }, rico(tx(c.def)))]))) : null,
      def.limites ? janela(L('limites.txt', 'limits.txt'), h('h2', {}, L('Até onde isso vai', 'How far this goes')), paragrafos(tx(def.limites))) : null,
      def.trabalho ? janela(L('no-trabalho.txt', 'at-work.txt'), h('h2', {}, L('No trabalho', 'At work')), paragrafos(tx(def.trabalho))) : null,
      novas.length ? h('div', { class: 'retorno retorno-info lampada-nova', role: 'status' }, h('p', { class: 'retorno-titulo' }, L('Conquista nova!', 'New achievement!')), novas.map(c => h('p', {}, h('b', {}, tx(c.nome)), ' · ', tx(c.desc)))) : null,
      null));
    limpar(barra).append(
      def.final && !def.turno ? h('a', { class: 'btn primario grande', href: '#/certificado' }, L('Ver o certificado', 'See the certificate'))
        : aoProxima ? h('button', { class: 'btn primario grande', type: 'button', onclick: aoProxima }, def.turno ? L('Próximo chamado', 'Next call') : L('Próxima missão', 'Next mission')) : null,
      h('button', { class: 'btn alt', type: 'button', onclick: aoTerminar }, def.turno ? L('Voltar ao turno', 'Back to the shift') : L('Voltar ao mapa', 'Back to the map')));
    som(novas.length ? 'conquista' : 'fim');
    setTimeout(() => reagir(raven, 'comemora'), 200);
    setTimeout(() => { if (raven.isConnected) vozDoBicho(); }, 2000); // depois da música, o bicho comemora
    palco.querySelector('h1').focus();
    anunciar(palco.querySelector('h1').textContent);
    scrollTo(0, 0);
  }

  mostrar();
  return () => encerrar.forEach(f => f());
}

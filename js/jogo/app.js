// Raven.sh: entrada do jogo. Carrega o conteúdo, aplica os ajustes e troca de tela pelo endereço:
// #/ (a sala), #/mapa (os consoles), #/diagnostico, #/revisao, #/caderno, #/certificado,
// #/turno (o turno da noite, nível avançado), #/licao/<missao>, #/missao/<missao>.
import { aindaFechada } from './cuidados.js';
import { t, tx, L, setLang, getLang } from './i18n.js';
import { h, anunciar, limpar, escolha, retorno, rico, fala, monitorCom, icone, cliqueSeparado } from './ui.js';
import * as E from './estado.js';
import { mostrarLicao, abrirMissao } from './motor.js';
import { nivel } from './logica.js';
import { cartaoRevisao, telaRevisao } from './revisao.js';
import { secaoConquistas } from './conquistas.js';
import { iniciarConta, botaoConta, usuario, telaDeConsulta } from './conta.js';
import { iniciarMetricas } from './metricas.js';
import { telaCertificado, cursoCompleto } from './certificado.js';
import { personagem, reagir, prepararPersonagem, olhosSeguemPonteiro } from './mascote.js';
import { desenharCabo, digitar } from './cena.js';
import { som } from './som.js';
import { vozDoBicho, ligarVoz, vozLigada } from './voz.js';
import { andarNoMapa } from './caminho.js';
import { eChamado, aberto, carregarChamado, proximoChamado, entradaTurno, telaTurno, resolvidos } from './turno.js';
import { botaoSom, voltarCF, cabecaFoco, fundoSala, atualizarBarra } from './foco.js';
import { xpTotal, nivelJornada, sequencia, mundoDe, mundoFeito, desbloqueada, proximaMissao, temProgresso } from './jornada.js';

const raiz = document.getElementById('app');
let C = null, encerrarTela = null;
const dois = n => String(n).padStart(2, '0');
const ROMANO = ['', 'I', 'II', 'III', 'IV'];

async function carregarConteudo() {
  const base = new URL('../../conteudo/', import.meta.url);
  const json = async nome => { const r = await fetch(new URL(nome, base)); if (!r.ok) throw new Error(nome); return r.json(); };
  const [mapa, diag, turno] = await Promise.all([json('mundos.json'), json('diagnostico.json'), json('avancado/turno.json')]);
  const ordem = mapa.mundos.flatMap(m => m.missoes);
  const missoes = Object.fromEntries(await Promise.all(ordem.map(async id => [id, await json(`missoes/${id}.json`)])));
  return { mundos: mapa.mundos, atos: mapa.atos, ordem, missoes, diag: diag.mundos, cenarios: mapa.cenarios || {}, turno: turno.chamados };
}

// clicar no bicho, em qualquer tela, faz ele falar
document.addEventListener('click', e => { if (e.target.closest?.('.personagem.raven')) vozDoBicho(); });
function aplicarAjustes() {
  const a = E.estado().ajustes;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const raizDoc = document.documentElement.classList;
  ligarVoz(a.somBicho ?? a.som !== false); // quem já jogava sem som continua sem som
  raizDoc.toggle('texto-maior', !!a.textoMaior);
  raizDoc.toggle('alto-contraste', !!a.contraste);
  raizDoc.toggle('sem-movimento', a.animacoes === false || (a.animacoes == null && reduz));
  raizDoc.toggle('sem-crt', a.crt === false);
}

// Idioma: ?lang= > ajuste do jogo > chave comum da Code Fauna > navegador
function idiomaInicial() {
  const url = new URLSearchParams(location.search).get('lang');
  if (url === 'pt' || url === 'en') return url;
  const a = E.estado().ajustes.idioma;
  if (a) return a;
  try { const s = localStorage.getItem('code-fauna-idioma'); if (s === 'pt' || s === 'en') return s; } catch { /* sem armazenamento */ }
  return /^pt/i.test(navigator.language || '') ? 'pt' : 'en';
}
function trocarIdioma(l) {
  setLang(l);
  E.ajustar('idioma', l);
  try { localStorage.setItem('code-fauna-idioma', l); } catch { /* sem armazenamento */ }
  montarTopo();
  rota();
}

// ---------- topo ----------
function montarTopo() {
  const topo = document.getElementById('topo');
  limpar(topo).append(h('div', { class: 'envelope topo-linha' },
    voltarCF(),
    h('a', { class: 'marca', href: '#/', 'aria-label': 'Raven.sh' }, h('span', { class: 'prompt', 'aria-hidden': 'true' }, '>_'), h('span', { 'aria-hidden': 'true' }, 'Raven', h('b', {}, '.sh'))),
    h('nav', { class: 'menu', 'aria-label': L('Jogo', 'Game') },
      h('a', { href: '#/' }, L('Sala', 'Room')), h('a', { href: '#/mapa' }, L('Consoles', 'Consoles')), h('a', { href: '#/turno' }, L('Turno', 'Night shift')),
      h('a', { href: '#/revisao' }, L('Revisão', 'Review')), h('a', { href: '#/caderno' }, L('Caderno', 'Notebook'))),
    h('div', { class: 'controles' },
      botaoConta(),
      botaoSom(),
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': t('ajustes'), onclick: abrirAjustes }, icone('ajustes'), h('span', { class: 'rot-ajustes', 'aria-hidden': 'true' }, ' ', t('ajustes'))),
      h('div', { class: 'idioma', role: 'group', 'aria-label': 'Idioma / Language' },
        ['pt', 'en'].map(l => h('button', { type: 'button', lang: l === 'en' ? 'en' : 'pt-BR', 'aria-pressed': String(getLang() === l), onclick: () => trocarIdioma(l) }, l.toUpperCase()))))));
  marcarMenu();
}
function marcarMenu() {
  const tela = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || '';
  document.querySelectorAll('#topo .menu a').forEach(a => {
    const alvo = (a.getAttribute('href').match(/^#\/([\w-]+)/) || [])[1] || '';
    if (alvo === tela) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function abrirAjustes() {
  const a = E.estado().ajustes;
  const voltar = document.activeElement;
  const caixa = (rotulo, valor, aoMudar) => h('label', { class: 'ajuste' },
    h('input', { type: 'checkbox', checked: valor, onchange: e => { aoMudar(e.target.checked); aplicarAjustes(); } }), h('span', {}, rotulo));
  let confirmar = false; const separado = cliqueSeparado();
  const apagar = h('button', { class: 'btn perigo mini', type: 'button', onclick: e => {
    if (!separado(e)) return;
    if (!confirmar) { confirmar = true; apagar.textContent = L('Tem certeza? Clique de novo para apagar.', 'Are you sure? Click again to delete.'); return; }
    E.limparProgresso(usuario()?.id); E.esquecerTurno(); anunciar(L('Progresso apagado.', 'Progress deleted.')); fechar(); rota();
  } }, usuario() ? L('Apagar meu progresso neste aparelho e na conta', 'Delete my progress on this device and in the account') : L('Apagar meu progresso neste aparelho', 'Delete my progress on this device'));
  const fechar = () => { dlg.close(); dlg.remove(); document.querySelectorAll('.som-botao').forEach(x => x.dispatchEvent(new Event('repintar'))); voltar?.focus?.(); };
  const dlg = h('dialog', { class: 'ajustes', 'aria-labelledby': 'aj-t' },
    h('div', { class: 'aj-cab' }, h('h2', { id: 'aj-t' }, t('ajustes')), h('button', { class: 'botao-icone', type: 'button', 'aria-label': t('fechar'), onclick: () => fechar() }, icone('fechar'))),
    caixa(L('Sons do jogo', 'Game sounds'), a.som !== false, v => { E.ajustar('somBicho', vozLigada()); E.ajustar('som', v); }),
    caixa(L('Som do bicho', 'Animal sounds'), vozLigada(), v => { E.ajustar('somBicho', v); ligarVoz(v); vozDoBicho(); }),
    caixa(L('Efeito de monitor antigo (linhas e brilho)', 'Old monitor effect (scanlines and glow)'), a.crt !== false, v => E.ajustar('crt', v)),
    caixa(L('Texto maior', 'Larger text'), !!a.textoMaior, v => E.ajustar('textoMaior', v)),
    caixa(L('Alto contraste', 'High contrast'), !!a.contraste, v => E.ajustar('contraste', v)),
    caixa(L('Animações', 'Animations'), !document.documentElement.classList.contains('sem-movimento'), v => E.ajustar('animacoes', v)),
    caixa(L('Métricas anônimas', 'Anonymous metrics'), a.metricas !== false, v => E.ajustar('metricas', v)),
    h('p', { class: 'small aj-nota' }, L('Contam, sem nome nem conta, em que etapa as pessoas param e que erro mais confunde, para melhorar as missões. Nada do que você digita no terminal é enviado. Com “Não rastrear” ligado no navegador, nada sai.', 'They count, with no name or account, where people stop and which mistake confuses most, to improve the missions. Nothing you type in the terminal is sent. With “Do Not Track” on in your browser, nothing is sent.')),
    h('hr'), apagar);
  dlg.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
  document.body.append(dlg);
  dlg.showModal();
}

function apagarProgressoRodape(ev) {
  ev.preventDefault();
  abrirAjustes();
}
const rodape = () => h('footer', { class: 'rodape-jogo' }, h('div', { class: 'envelope' },
  h('p', {}, L('Raven.sh faz parte da Code Fauna. Gratuito e open source. Nada do laboratório toca o seu computador: o terminal é simulado no navegador.', 'Raven.sh is part of Code Fauna. Free and open source. Nothing in the lab touches your computer: the terminal is simulated in the browser.')),
  h('p', {}, h('a', { href: 'ementa/' }, L('Ementa completa', 'Full syllabus')), ' · ',
    h('a', { href: '/code-fauna/privacidade/' + L('', '#en') }, L('Privacidade', 'Privacy')), ' · ',
    h('a', { href: '/code-fauna/termos/' + L('', '#en') }, L('Termos de uso', 'Terms of use')), ' · ',
    h('a', { href: '#/', onclick: apagarProgressoRodape }, L('Apagar progresso', 'Delete progress')), ' · ',
    h('a', { href: 'https://github.com/YUCAVALCANTE/raven-sh' }, L('Código', 'Source code')))));

// ---------- placar como a barra de status de um terminal ----------
function placar() {
  const total = xpTotal(), nv = nivelJornada(total), seq = sequencia();
  return h('dl', { class: 'placar' },
    h('div', { class: 'placar-item' }, h('dt', {}, '[raven]'), h('dd', {}, h('b', {}, `${total} XP`))),
    h('div', { class: 'placar-item placar-nivel' }, h('dt', {}, L(`nível ${nv.n}`, `level ${nv.n}`)),
      h('dd', {}, h('b', {}, nv.nome),
        h('span', { class: 'barra-nivel', role: 'img', 'aria-label': nv.prox ? L(`faltam ${nv.falta} XP para o próximo nível`, `${nv.falta} XP to the next level`) : L('nível máximo', 'top level') }, h('i', { style: `width:${nv.pct}%` })))),
    h('div', { class: 'placar-item' }, h('dt', {}, L('sequência', 'streak')),
      h('dd', {}, h('b', {}, String(seq)), ' ', seq === 1 ? L('dia', 'day') : L('dias', 'days'))));
}

// ---------- a sala (tela inicial) ----------
const FALAS = [
  { pt: 'raven> Oi. O centro de computação ficou anos desligado.', en: 'raven> Hi. The computing centre has been switched off for years.' },
  { pt: 'raven> Os sistemas ainda estão aqui, esperando alguém que saiba conversar com eles.', en: 'raven> The systems are still here, waiting for someone who can talk to them.' },
  { pt: 'raven> Vamos religar os consoles um por um? Começa pelo terminal.', en: 'raven> Shall we bring the consoles back one by one? We start with the terminal.' },
];
const FALAS_CLIQUE = [
  { pt: 'raven> Dica: no terminal, a seta ↑ traz o último comando de volta.', en: 'raven> Tip: in the terminal, the ↑ arrow brings back your last command.' },
  { pt: 'raven> Errar aqui não quebra nada. O laboratório é só de mentira.', en: 'raven> Mistakes here break nothing. The lab is make-believe.' },
  { pt: 'raven> Tab completa nomes de arquivos. Preguiça bem usada.', en: 'raven> Tab completes file names. Laziness, well spent.' },
  { pt: 'raven> Leia a mensagem de erro inteira. Ela quase sempre diz o que fazer.', en: 'raven> Read the whole error message. It almost always tells you what to do.' },
];

function telaInicio() {
  const st = E.estado();
  const novato = !temProgresso(st) && !st.antesVisto;
  const raven = prepararPersonagem(personagem('raven', 'grande direita'));
  const patch = prepararPersonagem(personagem('patch', 'direita'));
  const relay = prepararPersonagem(personagem('relay'));
  let nFala = 0;
  const boot = h('p', { class: 'boot-linhas', 'aria-hidden': 'true' });
  const bootLeitor = h('p', { class: 'visualmente-oculto' });
  const prox = proximaMissao(C);
  const defProx = prox && C.missoes[prox];
  const mProx = prox && mundoDe(C, prox);
  const reg = prox && st.missoes[prox];
  const destino = id => (st.licoes[id] || st.missoes[id] ? `#/missao/${id}` : `#/licao/${id}`);
  const feitos = C.ordem.filter(id => st.missoes[id]?.concluida).length;

  let linhas;
  if (novato) linhas = FALAS.map(tx);
  else if (!prox) linhas = [L('raven> Todos os consoles estão ONLINE. Você religou o centro inteiro.', 'raven> Every console is ONLINE. You brought the whole centre back.'), L('raven> O certificado já está esperando por você.', 'raven> Your certificate is waiting for you.')];
  else linhas = [L(`raven> Bem-vindo de volta. ${feitos} de ${C.ordem.length} consoles ONLINE.`, `raven> Welcome back. ${feitos} of ${C.ordem.length} consoles ONLINE.`),
    L(`raven> Próximo: console ${dois(mProx.numero)}, ${tx(mProx.nome)}.`, `raven> Next: console ${dois(mProx.numero)}, ${tx(mProx.nome)}.`)];
  bootLeitor.textContent = linhas.map(l => l.replace(/^raven> /, '')).join(' ');

  const cutucar = (el, estado, s) => () => { reagir(el, estado); som(s); };
  const ravenBtn = h('button', { class: 'ator', type: 'button', 'aria-label': L('Falar com a Raven', 'Talk to Raven'), onclick: () => {
    reagir(raven, 'fala'); som('clique');
    const f = tx(FALAS_CLIQUE[nFala++ % FALAS_CLIQUE.length]);
    pararDigitar(); pararDigitar = digitar(boot, [f]);
    bootLeitor.textContent = f.replace(/^raven> /, '');
  } }, raven);

  const acoes = novato
    ? h('div', { class: 'acoes' },
        h('a', { class: 'btn primario grande', href: `#/licao/${C.ordem[0]}`, onclick: () => som('ligar') }, L('Começar a jornada', 'Start the journey')),
        h('a', { class: 'btn alt', href: '#/diagnostico' }, L('Já sei um pouco', 'I know a bit')))
    : h('div', {},
        prox ? h('a', { class: 'proxima', href: destino(prox) },
          h('span', {}, h('span', { class: 'proxima-rot' }, reg && (reg.passo || Object.keys(reg.etapas || {}).length) ? L('Continuar de onde parou', 'Continue where you left off') : L('Próxima missão', 'Next mission')),
            h('b', {}, `${dois(mProx.numero)} · ${tx(defProx.titulo)}`)),
          h('span', { class: 'proxima-seta', 'aria-hidden': 'true' }, '›')) : null,
        h('div', { class: 'acoes' },
          prox ? null : h('a', { class: 'btn primario grande', href: '#/certificado' }, L('Ver o certificado', 'See the certificate')),
          !prox && resolvidos(C) < C.turno.length ? h('a', { class: 'btn primario', href: '#/turno' }, L('Turno da noite', 'Night shift')) : null,
          h('a', { class: prox ? 'btn primario' : 'btn alt', href: '#/mapa' }, L('Abrir os consoles', 'Open the consoles')),
          h('a', { class: 'btn alt', href: '#/revisao' }, L('Revisar', 'Review'))));

  const monitor = h('div', { class: 'monitor' },
    h('div', { class: 'poleiro' }, ravenBtn),
    h('div', { class: 'monitor-barra', 'aria-hidden': 'true' }, h('span'), h('span'), h('span'), h('b', {}, 'raven@centro: ~')),
    h('div', { class: 'tela' },
      h('h1', { tabindex: '-1' }, 'Raven.sh'),
      h('p', { class: 'slogan' }, L('Command your world. · Linux, Git e DevOps', 'Command your world. · Linux, Git and DevOps')),
      boot, bootLeitor,
      novato ? null : placar(),
      acoes),
    h('div', { class: 'prateleira', 'aria-hidden': 'true' }));

  const sala = h('section', { class: 'sala', 'aria-label': L('Sala do centro de computação', 'Computing centre room') },
    h('button', { class: 'ator coadjuvante patch', type: 'button', tabindex: '-1', 'aria-hidden': 'true', onclick: cutucar(patch, 'feliz', 'clique') }, patch),
    h('button', { class: 'ator coadjuvante relay', type: 'button', tabindex: '-1', 'aria-hidden': 'true', onclick: cutucar(relay, 'feliz', 'clique') }, relay),
    monitor);

  const abaixo = h('div', { class: 'envelope', style: 'padding-top:22px' },
    novato ? null : entradaTurno(C),
    novato ? h('div', { class: 'janela' }, h('div', { class: 'janela-barra', 'aria-hidden': 'true' }, 'como-funciona.txt'),
      h('div', { class: 'janela-corpo' }, h('h2', {}, L('Como funciona', 'How it works')),
        h('ol', { class: 'git-lista', style: 'color:var(--texto)' },
          h('li', {}, L('Raven, Patch ou Relay trazem um pedido para um console desligado.', 'Raven, Patch or Relay bring a request for a switched-off console.')),
          h('li', {}, L('Uma lição curta mostra a ideia e um exemplo resolvido.', 'A short lesson shows the idea and a worked example.')),
          h('li', {}, L('Você prevê o que um comando vai fazer, e depois vê de verdade.', 'You predict what a command will do, then see it for real.')),
          h('li', {}, L('No terminal do laboratório, você cumpre os objetivos. Os painéis mostram o que mudou.', 'In the lab terminal, you meet the goals. The panels show what changed.')),
          h('li', {}, L('Nada toca o seu computador: o laboratório é isolado e reinicia quando você quiser.', 'Nothing touches your computer: the lab is isolated and resets whenever you like.'))))) : cartaoRevisao(C),
    novato ? entradaTurno(C) : null);

  limpar(raiz).append(h('div', { class: 'inicio' }, sala, abaixo, rodape()));
  let pararDigitar = digitar(boot, linhas);
  setTimeout(() => reagir(raven, 'chega'), 50);
  return () => pararDigitar();
}

// ---------- mapa: os consoles ----------
function telaMapa() {
  const st = E.estado();
  const prox = proximaMissao(C);
  // Um caminho só, serpenteando pela sala: cada ato abre com uma placa pendurada e os consoles vêm em seguida.
  const trilha = h('ol', { class: 'trilha', 'aria-label': L('Consoles do centro, em ordem', 'The centre\'s consoles, in order') });
  let k = 0;
  for (const ato of C.atos) {
    const mundos = C.mundos.filter(m => m.ato === ato.numero);
    trilha.append(h('li', { class: 'placa-ato', style: `--x:${ONDA[k % ONDA.length] > 0.5 ? 0.06 : 0.94}` },
      h('h2', { class: 'placa' }, h('span', {}, ato.final ? L('Final', 'Final') : L(`Ato ${ROMANO[ato.numero]}`, `Act ${ROMANO[ato.numero]}`)), tx(ato.nome))));
    for (const m of mundos) trilha.append(consoleDe(m, st, prox, k++));
  }
  const centro = h('div', { class: 'centro' }, trilha);
  const feitos = C.ordem.filter(id => st.missoes[id]?.concluida).length;
  const defProx = prox && C.missoes[prox];
  const tela = h('div', { class: 'mapa-jogo envelope' }, fundoSala(0),
    h('div', { class: 'mapa-cab' },
      h('div', {}, h('p', { class: 'sobre' }, L('Centro de computação', 'Computing centre')),
        h('h1', { tabindex: '-1' }, L('Os consoles', 'The consoles')),
        h('p', { class: 'lead' }, L(`${feitos} de ${C.ordem.length} consoles ONLINE. Cada console é um mundo: uma lição curta, uma missão no laboratório e um caso novo para transferir a ideia.`, `${feitos} of ${C.ordem.length} consoles ONLINE. Each console is a world: a short lesson, a lab mission and a new case to transfer the idea.`))),
      placar()),
    prox && defProx ? h('a', { class: 'continuar', href: st.licoes[prox] || st.missoes[prox] ? `#/missao/${prox}` : `#/licao/${prox}` },
      h('span', {}, h('b', {}, L('Próximo console', 'Next console')), `${dois(mundoDe(C, prox).numero)} · ${tx(defProx.titulo)}`), h('span', { class: 'proxima-seta', 'aria-hidden': 'true' }, '›')) : null,
    !temProgresso(st) && !(st.liberado > 0) ? h('p', { class: 'small' }, L('Já mexe com terminal ou Git? ', 'Already use a terminal or Git? '), h('a', { href: '#/diagnostico' }, L('Faça o teste “Já sei um pouco”', 'Take the “I know a bit” test')), L(' e ligue vários consoles de uma vez.', ' and switch several consoles on at once.')) : null,
    centro,
    entradaTurno(C),
    cursoCompleto(C) ? h('p', {}, h('a', { class: 'btn primario', href: '#/certificado' }, L('Ver o certificado', 'See the certificate'))) : null,
    cartaoRevisao(C),
    secaoConquistas(C, st));
  limpar(raiz).append(tela, rodape());
  andarNoMapa(raiz.querySelector('.console.atual .console-poleiro'), [...raiz.querySelectorAll('.console[data-mundo]')].map(el => ({ id: el.dataset.mundo, el })), raiz.querySelector('.console.atual')?.dataset.mundo, { olha: -1 });
  const redesenhar = () => desenharCabo(centro);
  requestAnimationFrame(redesenhar);
  const ro = new ResizeObserver(redesenhar);
  ro.observe(centro);
  document.fonts?.ready.then(redesenhar);
  return () => ro.disconnect();
}

// Posição de cada console no caminho (0 = encostado à esquerda, 1 = à direita): uma curva suave.
const ONDA = [0.5, 0.82, 0.62, 0.22, 0.08, 0.38, 0.74, 0.92, 0.6, 0.24, 0.5];
function consoleDe(m, st, prox, k = 0) {
  const id = m.missoes[0];
  const def = C.missoes[id];
  const reg = st.missoes[id];
  const aberto = desbloqueada(C, id);
  const feito = mundoFeito(C, m);
  const atual = id === prox;
  const nv = reg ? nivel(reg, def.etapas.length) : 0;
  const classe = `console${feito ? ' feito' : atual ? ' atual' : aberto ? ' aberto' : ' trancado'}${m.final ? ' final' : ''}`;
  const status = feito ? 'ONLINE' : atual ? (reg ? L('EM ANDAMENTO', 'IN PROGRESS') : L('PRONTO PARA LIGAR', 'READY TO BOOT')) : aberto ? L('DISPONÍVEL', 'AVAILABLE') : 'OFFLINE';
  const href = st.licoes[id] || reg ? `#/missao/${id}` : `#/licao/${id}`;
  const vista = h('img', { class: 'console-vista', alt: '', width: 320, height: 180, loading: 'lazy', decoding: 'async', src: `img/fosforo/mini-${m.final ? 11 : m.numero}.webp` });
  const tela = h('span', { class: 'console-tela' }, h('span', { class: 'console-janela' }, vista),
    h('span', { class: 'console-n' }, m.final ? L('PROJETO FINAL', 'FINAL PROJECT') : `${L('console', 'console')} ${dois(m.numero)}`),
    h('h3', {}, tx(m.nome)),
    h('span', { class: 'console-tema' }, tx(m.tema)),
    h('span', { class: 'console-status' }, status,
      feito ? h('span', { class: 'console-niveis', role: 'img', 'aria-label': L(`nível ${nv} de 3`, `level ${nv} of 3`) }, [1, 2, 3].map(n => h('i', { class: n <= nv ? 'on' : '' }))) : null,
      !aberto ? h('span', { class: 'visualmente-oculto' }, L(': conclua o console anterior para ligar este', ': complete the previous console to switch this one on')) : null));
  // Raven espera no próximo console; Patch e Relay ficam nos deles
  const pousado = atual ? (m.final ? 'relay' : 'raven') : { 6: 'patch', 8: 'relay' }[m.numero];
  const caixa = aberto
    ? h('a', { class: 'console-caixa', href }, tela)
    : h('div', { class: 'console-caixa', 'aria-disabled': 'true' }, tela);
  return h('li', { class: classe + (pousado ? ' com-ave' : ''), 'data-mundo': m.numero, style: `--x:${ONDA[k % ONDA.length]}` },
    pousado ? h('div', { class: 'console-poleiro', 'aria-hidden': 'true' }, prepararPersonagem(personagem(pousado))) : null,
    caixa, h('div', { class: 'console-pe', 'aria-hidden': 'true' }, h('i')));
}

// ---------- caderno de conceitos ----------
function telaCaderno() {
  const st = E.estado();
  const feitas = C.ordem.filter(id => st.missoes[id]?.concluida || st.licoes[id]);
  const grupos = feitas.map(id => {
    const def = C.missoes[id], m = mundoDe(C, id);
    return h('section', { class: 'janela' }, h('div', { class: 'janela-barra', 'aria-hidden': 'true' }, `console-${dois(m.numero)}.txt`),
      h('div', { class: 'janela-corpo' }, h('h2', {}, `${dois(m.numero)} · ${tx(m.nome)}`),
        h('dl', { class: 'resumo' }, (def.conceitos || []).map(c => [h('dt', {}, h('b', {}, h('code', { class: 'cod' }, tx(c.termo)))), h('dd', { style: 'margin:0 0 8px' }, rico(tx(c.def)))]))));
  });
  limpar(raiz).append(h('div', { class: 'tela-simples envelope-estreito quadro' }, fundoSala(0),
    h('p', { class: 'sobre' }, 'Raven.sh'), h('h1', { tabindex: '-1' }, L('Caderno de comandos', 'Command notebook')),
    h('p', { class: 'lead' }, L('Cada console que você abre deixa aqui os comandos e as ideias principais, para consultar quando precisar.', 'Every console you open leaves its key commands and ideas here, to look up whenever you need.')),
    grupos.length ? grupos : fala('raven', L('O caderno ainda está vazio. Abra o primeiro console e ele começa a encher.', 'The notebook is still empty. Open the first console and it starts filling up.')),
    h('p', {}, h('a', { class: 'btn alt', href: '#/mapa' }, L('Voltar aos consoles', 'Back to the consoles')))), rodape());
}

// ---------- "Já sei um pouco" ----------
function telaDiagnostico() {
  const perguntas = C.diag.flatMap(m => m.perguntas.map(p => ({ ...p, mundo: m.mundo })));
  let i = 0;
  const acertos = {};
  const cab = cabecaFoco(0);
  const palco = h('div', { class: 'foco-palco envelope-estreito' });
  const barraAcao = h('div', { class: 'barra-acao' });
  limpar(raiz).append(h('article', { class: 'foco diagnostico' }, fundoSala(0), cab, palco, barraAcao));
  const raven = prepararPersonagem(personagem('raven'));

  function mostrar() {
    atualizarBarra(cab, i / perguntas.length);
    const q = perguntas[i];
    const m = C.mundos.find(x => x.numero === q.mundo);
    const ret = h('div', { 'aria-live': 'polite' });
    const seguir = h('button', { class: 'btn primario grande', type: 'button', disabled: true, onclick: () => { i++; i < perguntas.length ? mostrar() : resultado(); } }, t('seguir'));
    let respondeu = false;
    const grupo = escolha(q.opcoes, (o, k, b) => {
      if (respondeu) return;
      respondeu = true;
      (acertos[q.mundo] = acertos[q.mundo] || []).push(!!o.ok);
      b.classList.add(o.ok ? 'certa' : 'errada');
      grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-disabled', 'true'));
      if (!o.ok) grupo.querySelectorAll('button')[q.opcoes.findIndex(x => x.ok)].classList.add('certa');
      limpar(ret).append(retorno(o.ok ? 'ok' : 'nao', o.ok ? t('ok') : L('Essa não', 'Not that one'), o.ok ? '' : L('A certa está marcada. Sem problema: esse console fica para você ligar.', 'The right one is marked. No problem: you\'ll switch this console on yourself.')));
      reagir(raven, o.ok ? 'feliz' : 'pensa'); som(o.ok ? 'ok' : 'erro');
      seguir.disabled = false; seguir.focus();
    });
    limpar(palco).append(h('div', { class: 'com-monitor', style: 'padding-left:0;padding-right:0' }, monitorCom(raven, 'diagnostico: ~/ja-sei',
      h('p', { class: 'etapa-rotulo' }, L(`Pergunta ${i + 1} de ${perguntas.length} · Console ${dois(m.numero)}: ${tx(m.nome)}`, `Question ${i + 1} of ${perguntas.length} · Console ${dois(m.numero)}: ${tx(m.nome)}`)),
      h('h1', { tabindex: '-1' }, rico(tx(q.pergunta))), grupo, ret)));
    limpar(barraAcao).append(seguir);
    palco.querySelector('h1').focus();
  }

  function resultado() {
    atualizarBarra(cab, 1);
    let n = 0;
    while (acertos[n + 1] && acertos[n + 1].length && acertos[n + 1].every(Boolean)) n++;
    if (n > 0) E.liberar(n); else E.marcarAntes();
    const prox = proximaMissao(C);
    som(n > 0 ? 'fim' : 'clique');
    limpar(palco).append(h('div', { class: 'com-monitor', style: 'padding-left:0;padding-right:0' }, monitorCom(raven, 'diagnostico: ~/ja-sei',
      h('div', {}, h('p', { class: 'etapa-rotulo' }, L('Resultado', 'Result')),
        h('h1', { tabindex: '-1' }, n > 0 ? L(`Consoles 01 a ${dois(n)} liberados`, `Consoles 01 to ${dois(n)} unlocked`) : L('Melhor começar do primeiro console', 'Best to start from the first console')),
        h('p', { class: 'lead' }, n > 0
          ? L('Você pode jogar esses consoles quando quiser, mas a jornada já continua daqui para a frente.', 'You can play those consoles whenever you like, but the journey carries on from here.')
          : L('O primeiro console é curtinho e já começa no terminal. O que você já sabe vai render XP rápido.', 'The first console is short and starts right in the terminal. What you already know will earn XP quickly.'))))));
    limpar(barraAcao).append(
      h('a', { class: 'btn primario grande', href: prox ? `#/licao/${prox}` : '#/mapa' }, prox ? L('Ligar o próximo console', 'Boot the next console') : L('Abrir os consoles', 'Open the consoles')),
      h('a', { class: 'btn alt', href: '#/mapa' }, L('Ver os consoles', 'See the consoles')));
    reagir(raven, n > 0 ? 'comemora' : 'fala');
    palco.querySelector('h1').focus();
    anunciar(palco.querySelector('h1').textContent);
  }
  mostrar();
}

// ---------- rotas ----------
let pedido = 0;
async function abrirChamado(tela, id) { // o chamado e o laboratório dele chegam pela rede: se a pessoa já foi para outra tela, não abre
  const meu = ++pedido; limpar(raiz).append(h('p', { class: 'envelope abrindo', role: 'status' }, L('Abrindo o chamado…', 'Opening the call…')));
  let Ct; try { Ct = await carregarChamado(C, id); } catch { if (meu === pedido) limpar(raiz).append(h('p', { class: 'envelope', role: 'alert' }, t('erroCarregar'))); return; }
  if (meu !== pedido) return;
  document.title = `${tx(Ct.missoes[id].titulo)} · Raven.sh`;
  encerrarTela = tela === 'licao' ? mostrarLicao(Ct, id, raiz, { aoComecar: () => { location.hash = `#/missao/${id}`; } })
    : abrirMissao(Ct, id, raiz, { aoTerminar: () => { location.hash = '#/turno'; }, aoProxima: () => { const p = proximoChamado(C, id); location.hash = p ? `#/${E.viuLicao(p.id) ? 'missao' : 'licao'}/${p.id}` : '#/turno'; } });
  raiz.querySelector('h1')?.focus({ preventScroll: true }); scrollTo(0, 0);
}
const FOCO = new Set(['licao', 'missao', 'revisao', 'diagnostico']);
function rota() {
  encerrarTela?.(); encerrarTela = null; pedido++;
  document.querySelectorAll('dialog.editor-dlg').forEach(d => { d.close(); d.remove(); });
  const [, tela, id] = (location.hash || '').match(/^#\/([\w-]+)(?:\/([\w-]+))?/) || [];
  const st = E.estado();
  document.title = t('titulo');
  document.body.classList.toggle('modo-foco', FOCO.has(tela));
  marcarMenu();
  if ((tela === 'licao' || tela === 'missao') && eChamado(id)) {
    if (!aberto(C, id)) { aindaFechada(); location.replace('#/turno'); return; }
    if (tela === 'missao' && !E.viuLicao(id)) { location.replace(`#/licao/${id}`); return; }
    abrirChamado(tela, id); return;
  }
  if (tela === 'licao' && C.missoes[id]) {
    if (!desbloqueada(C, id)) { location.replace('#/mapa'); return; }
    document.title = `${tx(C.missoes[id].titulo)} · Raven.sh`;
    encerrarTela = mostrarLicao(C, id, raiz, { aoComecar: () => { location.hash = `#/missao/${id}`; } });
  } else if (tela === 'missao' && C.missoes[id]) {
    if (!desbloqueada(C, id)) { location.replace('#/mapa'); return; }
    if (!st.licoes[id] && !st.missoes[id]) { location.replace(`#/licao/${id}`); return; }
    document.title = `${tx(C.missoes[id].titulo)} · Raven.sh`;
    const prox = C.ordem[C.ordem.indexOf(id) + 1];
    encerrarTela = abrirMissao(C, id, raiz, {
      aoTerminar: () => { location.hash = '#/mapa'; },
      aoProxima: prox ? () => { location.hash = st.licoes[prox] || st.missoes[prox] ? `#/missao/${prox}` : `#/licao/${prox}`; } : null,
    });
  } else if (tela === 'certificado') {
    document.title = `${L('Certificado', 'Certificate')} · Raven.sh`;
    telaCertificado(C, raiz);
  } else if (tela === 'revisao') {
    document.title = `${L('Revisão', 'Review')} · Raven.sh`;
    encerrarTela = telaRevisao(C, raiz);
  } else if (tela === 'caderno') {
    document.title = `${L('Caderno de comandos', 'Command notebook')} · Raven.sh`;
    telaCaderno();
  } else if (tela === 'diagnostico') {
    document.title = `${L('Já sei um pouco', 'I know a bit')} · Raven.sh`;
    telaDiagnostico();
  } else if (tela === 'turno') {
    document.title = `${L('Turno da noite', 'Night shift')} · Raven.sh`;
    telaTurno(C, raiz, rodape);
  } else if (tela === 'mapa') {
    document.title = `${L('Os consoles', 'The consoles')} · Raven.sh`;
    encerrarTela = telaMapa();
  } else {
    if (tela) { location.replace('#/'); return; }
    encerrarTela = telaInicio();
  }
  const h1 = raiz.querySelector('h1');
  if (h1 && (document.activeElement === document.body || !raiz.contains(document.activeElement))) h1.focus({ preventScroll: true });
  scrollTo(0, 0);
}

async function iniciar() {
  E.carregar();
  setLang(idiomaInicial());
  aplicarAjustes();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', aplicarAjustes);
  montarTopo();
  olhosSeguemPonteiro();
  try { C = await carregarConteudo(); }
  catch { limpar(raiz).append(h('p', { class: 'envelope', role: 'alert' }, t('erroCarregar'))); return; }
  addEventListener('hashchange', rota);
  rota();
  iniciarMetricas();
  const aoMudarConta = () => {
    montarTopo();
    const tela = (location.hash.match(/^#\/([\w-]+)/) || [])[1];
    if (!FOCO.has(tela)) rota();
  };
  // Chegou progresso da conta ou de outra aba: a tela não é refeita por baixo de quem está respondendo, escrevendo ou navegando nela.
  let quem = usuario()?.id;
  const semAtrapalhar = () => {
    const trocou = quem !== usuario()?.id, foco = document.activeElement, campos = 'input, textarea, select, [contenteditable="true"]';
    quem = usuario()?.id;
    const ocupada = raiz.contains(foco) && (trocou ? foco.matches(campos) : foco !== raiz && !foco.matches('h1'));
    if (ocupada || (!trocou && (!telaDeConsulta() || raiz.querySelector('input[type="text"], textarea, [contenteditable="true"]')))) { montarTopo(); return; }
    const y = scrollY; aoMudarConta(); if (!trocou) scrollTo(0, y);
  };
  E.quandoVierDeFora(() => { aplicarAjustes(); semAtrapalhar(); });
  iniciarConta(semAtrapalhar);
}
iniciar();

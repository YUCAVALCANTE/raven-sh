// Cuidados que valem em todas as telas: duplo clique, progresso que não está sendo guardado e missão ainda fechada.
import { L } from './i18n.js';
import { anunciar } from './ui.js';

// "Seguir" nasce no lugar de "Verificar": o segundo clique de um duplo clique (ou a tecla Enter segurada) cairia nele
// e a explicação passaria batida. Ele só vale se o botão ainda for o mesmo, com o mesmo texto: dois cliques num "+" continuam somando dois.
let antes = { botao: null, texto: '', em: -1e9, x: 0, y: 0 };
addEventListener('click', e => {
  const botao = e.target.closest?.('button, a, summary');
  const perto = Math.hypot(e.clientX - antes.x, e.clientY - antes.y) < 24; // tocar rápido em dois botões vizinhos continua valendo
  const colado = e.detail > 1 || (e.pointerType === 'touch' && perto && e.timeStamp - antes.em < 400);
  if (botao && colado && antes.botao && (botao !== antes.botao || botao.textContent !== antes.texto)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  antes = { botao, texto: botao?.textContent, em: e.timeStamp, x: e.clientX, y: e.clientY };
}, true);
addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter' && e.target.closest?.('button, a')) e.preventDefault(); }, true);

// Recado à vista de todos (e dito pelo leitor de tela), que fica até a pessoa fechar.
export function recado(msg) {
  document.querySelector('.recado-geral')?.remove();
  const caixa = document.createElement('div'), texto = document.createElement('p'), fechar = document.createElement('button');
  caixa.className = 'recado-geral'; caixa.setAttribute('role', 'region'); caixa.setAttribute('aria-label', L('Recado', 'Notice'));
  texto.textContent = msg; fechar.type = 'button'; fechar.textContent = L('Fechar', 'Close');
  fechar.addEventListener('click', () => caixa.remove());
  caixa.append(texto, fechar); document.body.append(caixa); anunciar(msg);
  return caixa;
}

// Quem chega por um link a uma parte ainda fechada volta ao mapa sabendo por quê; o recado some quando a pessoa escolhe outra tela.
export function aindaFechada() {
  const caixa = recado(L('Esta parte ainda está fechada. Ela abre quando você terminar as anteriores.', 'This part is still locked. It opens when you finish the ones before it.'));
  let chegou = false; // a primeira mudança de endereço é a própria volta ao mapa
  addEventListener('hashchange', function some() { if (!chegou) { chegou = true; return; } caixa.remove(); removeEventListener('hashchange', some); });
}

// Navegador que não guarda nada, ou que ficou cheio no meio do jogo: a pessoa sabe na hora, uma vez, e não só ao voltar.
let avisou = false;
function semGuardar() {
  if (avisou) return;
  avisou = true;
  recado(L('Este navegador não está guardando o seu progresso. Dá para jogar, mas o que você fizer agora some ao fechar a página.', 'This browser is not saving your progress. You can play, but what you do now is lost when you close the page.'));
}
addEventListener('sem-guardar', semGuardar);
addEventListener('load', () => { try { localStorage.setItem('cf-guarda', '1'); localStorage.removeItem('cf-guarda'); } catch { semGuardar(); } });

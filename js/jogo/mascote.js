// Raven.sh: os personagens, desenhados em traço de fósforo (como num monitor vetorial antigo).
// Raven, o corvo curador dos sistemas; Patch, a pega que traz alterações e conflitos;
// Relay, o pombo-correio que cuida das entregas. Todos respiram, piscam, seguem o ponteiro com o olho
// e reagem (feliz, pensa, fala, comemora, chega). Com "reduzir movimento", ficam parados.
const NS = 'http://www.w3.org/2000/svg';

function svg(viewBox, classe, rotulo, corpo) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', viewBox);
  s.setAttribute('class', `personagem ${classe || ''}`.trim());
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  s.dataset.quem = rotulo;
  s.innerHTML = corpo; // só desenho fixo deste arquivo, nunca texto de quem joga
  return s;
}

const BRILHO = '<defs><filter id="brilho-ave" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';

// ---------- Raven (o mesmo corvo da ementa, com a asa e o bico separados para reagir) ----------
const RAVEN = `
<g class="ave" filter="url(#brilho-ave)">
  <g class="corpo-todo">
    <path class="silhueta" d="M166 30 C178 25 194 27 210 36 C206 37 203 39 201 42 C192 45 180 47 170 48 C169 51 171 53 168 55 L165 54 C165 57 166 59 163 61 L160 59 C160 63 160 66 157 69 C150 84 140 94 126 101 C118 105 110 108 100 110 C88 112 76 114 66 117 L22 140 L14 136 L18 128 L50 104 C68 84 90 64 110 50 C122 42 128 30 136 23 C146 15 160 15 166 30 Z"/>
    <path class="traco claro" d="M172 38 C184 34 198 34 209 36"/>
    <path class="traco fino bico-baixo" d="M170 48 C182 45 194 42 201 42"/>
    <g class="asa">
      <path class="traco" d="M138 40 C128 50 116 62 104 72 C92 82 80 94 66 106 C60 111 54 116 46 122"/>
      <path class="traco" d="M146 58 C136 70 126 80 112 90 C100 98 86 106 72 112"/>
      <path class="traco fino" d="M140 46 C138 52 136 56 132 60 M130 56 C128 62 124 66 120 70 M120 66 C117 72 113 76 108 80"/>
      <path class="traco" d="M104 84 L74 110 M96 88 L64 114 M88 92 L56 118"/>
    </g>
    <path class="traco fino" d="M50 112 L22 134"/>
  </g>
  <path class="traco perna" d="M104 108 L108 126 M118 104 L122 126 M100 128 C104 125 112 125 116 128 M108 126 L104 131 M114 128 C118 125 126 125 130 128 M122 126 L118 131"/>
</g>
<g class="olho" data-cx="158" data-cy="29"><circle class="iris" cx="158" cy="29" r="2.6"/><circle class="luz" cx="158.9" cy="28.1" r=".85"/></g>`;
export const ravenSVG = (classe = '') => svg('4 8 214 138', `raven ${classe}`, 'raven', BRILHO + RAVEN);

// ---------- Patch, a pega: cauda longa, peito claro, bico curto ----------
const PATCH = `
<g class="ave" filter="url(#brilho-ave)">
  <g class="corpo-todo">
    <path class="silhueta" d="M150 40 C160 36 170 37 178 42 C172 44 168 46 164 48 C164 58 160 70 150 80 C140 90 126 96 110 98 L96 99 L20 128 L14 122 L84 88 C96 72 108 58 120 48 C128 40 136 34 144 34 C148 34 150 36 150 40 Z"/>
    <path class="peito" d="M164 50 C164 62 158 74 148 82 C138 90 124 95 112 96 C118 88 128 80 138 72 C148 64 156 56 164 50 Z"/>
    <g class="asa">
      <path class="traco" d="M128 54 C118 64 106 76 96 86 C90 92 84 96 76 100"/>
      <path class="traco claro" d="M120 62 C112 70 104 78 98 84"/>
      <path class="traco fino" d="M104 82 L84 96 M98 86 L76 100"/>
    </g>
    <path class="traco fino" d="M80 98 L24 124 M74 96 L30 116"/>
  </g>
  <path class="traco claro bico-baixo" d="M164 46 L174 43"/>
  <path class="traco perna" d="M118 96 L120 112 M130 94 L133 112 M114 114 C117 111 123 111 126 114 M127 114 C130 111 136 111 139 114"/>
</g>
<g class="olho" data-cx="154" data-cy="41"><circle class="iris" cx="154" cy="41" r="2.2"/><circle class="luz" cx="154.8" cy="40.2" r=".75"/></g>`;
export const patchSVG = (classe = '') => svg('6 26 178 94', `patch ${classe}`, 'patch', BRILHO + PATCH);

// ---------- Relay, o pombo-correio: corpo redondo, pescoço furta-cor, tubo de mensagem na perna ----------
const RELAY = `
<g class="ave" filter="url(#brilho-ave)">
  <g class="corpo-todo">
    <path class="silhueta" d="M150 30 C158 28 164 32 166 38 L174 41 L166 44 C166 50 164 56 162 60 C168 70 168 84 158 94 C146 106 122 110 100 106 C86 104 72 100 58 102 L40 106 L44 98 L62 92 C74 76 92 64 112 60 C124 58 132 56 136 50 C138 40 142 32 150 30 Z"/>
    <path class="traco ambar" d="M140 52 C146 60 154 62 162 60"/>
    <path class="traco ambar fino" d="M138 58 C146 66 156 68 163 66"/>
    <g class="asa">
      <path class="traco" d="M118 66 C106 70 94 78 84 88 C78 94 70 98 60 100"/>
      <path class="traco fino" d="M124 74 C116 80 106 88 98 96 M110 72 C102 78 94 84 88 90"/>
      <path class="traco claro" d="M96 82 C104 80 110 76 114 72"/>
    </g>
  </g>
  <path class="traco claro bico-baixo" d="M166 42 L174 41"/>
  <path class="traco perna" d="M118 108 L120 122 M134 106 L137 122 M114 124 C117 121 123 121 126 124 M131 124 C134 121 140 121 143 124"/>
  <rect class="tubo" x="131" y="111" width="8" height="5" rx="1.5"/>
</g>
<g class="olho" data-cx="154" data-cy="37"><circle class="iris" cx="154" cy="37" r="2.2"/><circle class="luz" cx="154.8" cy="36.2" r=".75"/></g>`;
export const relaySVG = (classe = '') => svg('34 22 146 108', `relay ${classe}`, 'relay', BRILHO + RELAY);

const FABRICA = { raven: ravenSVG, patch: patchSVG, relay: relaySVG };
export const personagem = (quem, classe) => (FABRICA[quem] || ravenSVG)(classe);

// Retrato pequeno (balões de fala, mapa, listas): o personagem dentro de uma moldura de monitor.
export function retratoVivo(quem, classe = '') {
  const s = document.createElement('span');
  s.className = `retrato retrato-${quem} ${classe}`.trim();
  s.setAttribute('aria-hidden', 'true');
  s.append(prepararPersonagem(personagem(quem)));
  return s;
}

// Reações: troca a classe por um instante (as animações ficam no CSS e somem com "reduzir movimento").
const REACOES = ['feliz', 'pensa', 'fala', 'comemora', 'chega'];
export function reagir(el, estado) {
  const alvo = el?.classList?.contains('personagem') ? el : el?.querySelector?.('.personagem');
  if (!alvo) return;
  alvo.classList.remove(...REACOES);
  void alvo.getBoundingClientRect();
  alvo.classList.add(estado);
  clearTimeout(alvo._reacao);
  alvo._reacao = setTimeout(() => alvo.classList.remove(estado), estado === 'comemora' ? 1600 : 1100);
}
export function reagirTodos(estado, raiz = document) { raiz.querySelectorAll('.personagem').forEach(p => reagir(p, estado)); }

function piscarAoAcaso(el) {
  const tique = () => {
    if (!el.isConnected) return;
    el.classList.add('piscando');
    setTimeout(() => el.classList.remove('piscando'), 160);
    el._pisca = setTimeout(tique, 2600 + Math.random() * 4200);
  };
  el._pisca = setTimeout(tique, 900 + Math.random() * 2400);
}
export function prepararPersonagem(el) { piscarAoAcaso(el); return el; }

// O olho de cada personagem acompanha o ponteiro (no máximo 1,4 unidade do desenho).
export function olhosSeguemPonteiro() {
  let pendente = false, ux = 0, uy = 0;
  addEventListener('pointermove', e => {
    ux = e.clientX; uy = e.clientY;
    if (pendente || document.documentElement.classList.contains('sem-movimento')) return;
    pendente = true;
    requestAnimationFrame(() => {
      pendente = false;
      document.querySelectorAll('.personagem .olho').forEach(o => {
        const r = o.getBoundingClientRect();
        if (!r.width) return;
        const dx = ux - (r.left + r.width / 2), dy = uy - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1.4, d / 120);
        o.style.transform = `translate(${(dx / d) * k}px, ${(dy / d) * k}px)`;
      });
    });
  }, { passive: true });
}

// Painel "Exibição": filtro CRT, animações, alto contraste e tamanho do texto.
// As escolhas ficam no navegador (localStorage) e valem só para o Raven.sh.
(function () {
  var CHAVE = 'raven-sh-preferencias';
  var raiz = document.documentElement;
  var reduzir = window.matchMedia('(prefers-reduced-motion: reduce)');
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(CHAVE) || '{}'); } catch (e) {}

  // Sem escolha explícita, segue o sistema: quem pede menos movimento não recebe animação.
  if (prefs.movimento === undefined && reduzir.matches) raiz.classList.add('sem-movimento');

  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(prefs)); } catch (e) {} }

  var estado = {
    crt: function () { return !raiz.classList.contains('sem-crt'); },
    movimento: function () { return !raiz.classList.contains('sem-movimento'); },
    contraste: function () { return raiz.classList.contains('alto-contraste'); }
  };
  var classe = { crt: ['sem-crt', true], movimento: ['sem-movimento', true], contraste: ['alto-contraste', false] };

  document.querySelectorAll('[data-pref]').forEach(function (caixa) {
    var nome = caixa.dataset.pref;
    caixa.checked = estado[nome]();
    caixa.addEventListener('change', function () {
      var c = classe[nome];
      raiz.classList.toggle(c[0], c[1] ? !caixa.checked : caixa.checked);
      prefs[nome] = caixa.checked;
      salvar();
      document.dispatchEvent(new CustomEvent('raven:preferencias'));
    });
  });

  var escala = parseFloat(prefs.fonte) || 1;
  var saida = document.querySelector('[data-fonte-valor]');
  function mostrarEscala() {
    raiz.style.setProperty('--escala', escala);
    if (saida) saida.textContent = Math.round(escala * 100) + '%';
  }
  document.querySelectorAll('[data-fonte]').forEach(function (b) {
    b.addEventListener('click', function () {
      escala = Math.min(1.5, Math.max(0.875, Math.round((escala + Number(b.dataset.fonte) * 0.125) * 1000) / 1000));
      prefs.fonte = escala; salvar(); mostrarEscala();
    });
  });
  mostrarEscala();

  // Abrir e fechar o painel, com Esc e clique fora.
  var botao = document.querySelector('.botao-painel');
  var painel = document.getElementById('painel');
  function abrir(sim) {
    painel.hidden = !sim;
    botao.setAttribute('aria-expanded', String(sim));
    if (sim) painel.querySelector('input').focus();
  }
  botao.addEventListener('click', function () { abrir(painel.hidden); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !painel.hidden) { abrir(false); botao.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (!painel.hidden && !painel.contains(e.target) && !botao.contains(e.target)) abrir(false);
  });
})();

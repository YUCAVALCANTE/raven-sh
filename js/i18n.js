// Troca PT/EN sem recarregar. Usa a mesma chave do hub da Code Fauna,
// então a escolha de idioma vale para todos os jogos no mesmo site.
(function () {
  var CHAVE = 'code-fauna-idioma';
  var ouvintes = [];

  function aplicar(lang) {
    lang = lang === 'en' ? 'en' : 'pt';
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR';
    document.querySelectorAll('[data-pt]').forEach(function (el) {
      el.textContent = el.getAttribute('data-' + lang);
    });
    document.querySelectorAll('[data-aria-pt]').forEach(function (el) {
      el.setAttribute('aria-label', el.getAttribute('data-aria-' + lang));
    });
    document.querySelectorAll('[data-set-lang]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.setLang === lang));
    });
    try { localStorage.setItem(CHAVE, lang); } catch (e) {}
    window.ravenIdioma = lang;
    ouvintes.forEach(function (fn) { fn(lang); });
  }

  window.ravenAoTrocarIdioma = function (fn) { ouvintes.push(fn); };

  document.querySelectorAll('[data-set-lang]').forEach(function (b) {
    b.addEventListener('click', function () { aplicar(b.dataset.setLang); });
  });

  var url = new URLSearchParams(location.search).get('lang');
  var salvo = null; try { salvo = localStorage.getItem(CHAVE); } catch (e) {}
  var inicial = url || salvo || ((navigator.language || 'pt').toLowerCase().indexOf('pt') === 0 ? 'pt' : 'en');
  window.ravenIdioma = inicial === 'en' ? 'en' : 'pt';
  if (window.ravenIdioma !== 'pt') aplicar('en');
})();

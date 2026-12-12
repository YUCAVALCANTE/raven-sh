// Animações da página: o terminal que liga, os comandos que se digitam,
// os blocos que aparecem ao rolar e o filtro de mundos por ato.
(function () {
  var raiz = document.documentElement;
  raiz.classList.add('js');
  function semMovimento() { return raiz.classList.contains('sem-movimento'); }

  // ---------- Sequência de boot no monitor ----------
  var BOOT = {
    pt: [
      ['', 'RAVEN-OS v0.1 · centro de computação'],
      ['', '(c) Code Fauna · sistema em modo seguro'],
      ['', ''],
      ['ok', '[ ok ] memória verificada'],
      ['ok', '[ ok ] montando /projetos (somente leitura)'],
      ['ok', '[ ok ] laboratório isolado: nenhum acesso à máquina real'],
      ['aviso', '[ !! ] 10 sistemas aguardando recuperação'],
      ['', ''],
      ['', 'raven: Olá. Antes de alterar, inspecione.'],
      ['', 'raven@centro:~$ ls mundos/']
    ],
    en: [
      ['', 'RAVEN-OS v0.1 · computing center'],
      ['', '(c) Code Fauna · system in safe mode'],
      ['', ''],
      ['ok', '[ ok ] memory checked'],
      ['ok', '[ ok ] mounting /projects (read-only)'],
      ['ok', '[ ok ] isolated lab: no access to the real machine'],
      ['aviso', '[ !! ] 10 systems awaiting recovery'],
      ['', ''],
      ['', 'raven: Hello. Inspect before you change.'],
      ['', 'raven@center:~$ ls worlds/']
    ]
  };
  var tela = document.querySelector('.boot');
  var execucao = 0;

  function linhaHtml(tipo, texto) {
    var span = document.createElement('span');
    if (tipo) span.className = tipo;
    span.textContent = texto;
    return span;
  }

  function boot() {
    if (!tela) return;
    var minha = ++execucao;
    var linhas = BOOT[window.ravenIdioma === 'en' ? 'en' : 'pt'];
    tela.textContent = '';
    var cursor = document.createElement('span');
    cursor.className = 'cursor';
    cursor.textContent = '_';

    if (semMovimento()) {
      linhas.forEach(function (l) { tela.appendChild(linhaHtml(l[0], l[1])); tela.appendChild(document.createTextNode('\n')); });
      tela.appendChild(cursor);
      return;
    }

    var i = 0, c = 0, atual = null;
    function passo() {
      if (minha !== execucao) return;
      if (i >= linhas.length) { tela.appendChild(cursor); return; }
      var l = linhas[i];
      if (!atual) { atual = linhaHtml(l[0], ''); tela.appendChild(atual); tela.appendChild(cursor); }
      // Linhas de sistema aparecem inteiras; falas e comandos são digitados.
      var digitada = l[1].indexOf('raven') === 0;
      if (digitada && c < l[1].length) {
        c++;
        atual.textContent = l[1].slice(0, c);
        setTimeout(passo, 28 + Math.random() * 40);
        return;
      }
      atual.textContent = l[1];
      tela.insertBefore(document.createTextNode('\n'), cursor);
      i++; c = 0; atual = null;
      setTimeout(passo, l[1] === '' ? 120 : (digitada ? 380 : 170 + Math.random() * 160));
    }
    setTimeout(passo, 500);
  }

  boot();
  if (window.ravenAoTrocarIdioma) window.ravenAoTrocarIdioma(boot);
  // Reinicia o boot só quando a preferência de animação muda.
  var movimentoAntes = semMovimento();
  document.addEventListener('raven:preferencias', function () {
    if (semMovimento() !== movimentoAntes) { movimentoAntes = semMovimento(); boot(); }
  });

  // ---------- Comandos que se digitam e blocos que aparecem ao rolar ----------
  function digitar(el) {
    if (el.dataset.digitado) return;
    el.dataset.digitado = '1';
    if (semMovimento()) return;
    var texto = el.textContent;
    el.textContent = '';
    var n = 0;
    (function prox() {
      n++;
      el.textContent = texto.slice(0, n);
      if (n < texto.length) setTimeout(prox, 35);
    })();
  }

  var revelar = document.querySelectorAll('.revelar');
  if ('IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        // Cartões vizinhos entram em cascata.
        var irmaos = Array.prototype.indexOf.call(el.parentNode.children, el);
        el.style.transitionDelay = semMovimento() ? '0s' : Math.min(irmaos, 6) * 70 + 'ms';
        el.classList.add('visivel');
        el.querySelectorAll('.digitar').forEach(digitar);
        obs.unobserve(el);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revelar.forEach(function (el) { obs.observe(el); });
  } else {
    revelar.forEach(function (el) { el.classList.add('visivel'); });
  }

  // ---------- Grafo de commits cresce conforme a rolagem ----------
  var grafo = document.querySelector('.grafo');
  if (grafo) {
    var atualizar = function () {
      if (semMovimento()) { grafo.style.setProperty('--progresso', 1); return; }
      var r = grafo.getBoundingClientRect();
      var p = (window.innerHeight * 0.85 - r.top) / r.height;
      grafo.style.setProperty('--progresso', Math.max(0, Math.min(1, p)).toFixed(3));
    };
    window.addEventListener('scroll', atualizar, { passive: true });
    window.addEventListener('resize', atualizar);
    atualizar();
  }

  // ---------- Filtro da ementa por ato ----------
  var botoes = document.querySelectorAll('[data-filtro]');
  botoes.forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.dataset.filtro;
      botoes.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      document.querySelectorAll('.mundo').forEach(function (m) {
        m.hidden = !(f === 'todos' || m.dataset.ato === f);
        if (!m.hidden) m.classList.add('visivel');
      });
    });
  });
})();

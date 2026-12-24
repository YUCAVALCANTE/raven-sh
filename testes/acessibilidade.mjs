// Auditoria automática de acessibilidade do Raven.sh com axe-core (regras WCAG 2.0, 2.1 e 2.2 A/AA e boas práticas).
// Audita todas as telas do jogo (sala, mapa, lição, cada tipo de etapa da missão antes e depois de responder,
// fim de missão, revisão, caderno, diagnóstico, certificado), em português e inglês, e as páginas estáticas
// (ementa nos temas claro e escuro, aula, 404), no Chromium: computador, celular emulado e tela de 320 px. Confere também rolagem horizontal (reflow) e alvos de
// toque menores que 24 px (links no meio do texto são exceção da WCAG 2.5.8) e foco escondido atrás de barra fixa (2.4.11). MODO=celular roda um tamanho só. Não substitui teste com leitor de tela nem com pessoas. Detalhes em ACESSIBILIDADE.md.
//
// Uso, com o site servido localmente (python -m http.server 8000):
//   npm i --no-save playwright axe-core
//   node testes/acessibilidade.mjs [http://localhost:8000/]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { IDS, TURNO, jogarMissao } from './jogador.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.argv[2] || 'http://localhost:8000/';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

let problemas = 0;
async function auditar(p, nome) {
  await p.waitForTimeout(300);
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async tags => (await axe.run(document, { runOnly: { type: 'tag', values: tags } })).violations.map(x => `${x.impact} ${x.id}: ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`), TAGS);
  const sobra = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const pequenos = await p.evaluate(() => [...document.querySelectorAll('button,a,summary,input,select,[role=button],[role=tab]')].filter(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && (r.width < 24 || r.height < 24) && !e.closest('p, li, td, dd, figcaption') && !(e.tagName === 'INPUT' && e.closest('label')); }).map(e => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30)));
  // Foco não encoberto (WCAG 2.4.11): nada em foco fica escondido atrás de barra fixa
  const cobertos = await p.evaluate(() => {
    if (document.querySelector('[aria-modal=true]')) return []; // com a janela aberta, o foco fica preso nela
    const presas = [...document.querySelectorAll('body *')].filter(e => ['sticky', 'fixed'].includes(getComputedStyle(e).position) && getComputedStyle(e).pointerEvents !== 'none' && e.getBoundingClientRect().height > 0);
    const antes = document.activeElement, y = scrollY, out = [];
    document.documentElement.style.scrollBehavior = 'auto';
    antes?.blur?.(); // quem já está em foco não rolaria de novo
    for (const e of document.querySelectorAll('main a[href], main button, main input, main select, main textarea, main summary, main [tabindex="0"]')) {
      if (e.disabled || !e.getClientRects().length) continue;
      e.focus();
      if (document.activeElement !== e) continue;
      const q = e.getBoundingClientRect(), m = q.top + q.height / 2, x = q.left + q.width / 2;
      if (presas.some(b => { const k = b.getBoundingClientRect(); return !b.contains(e) && !e.contains(b) && m > k.top && m < k.bottom && x > k.left && x < k.right && Math.max(k.top - q.top, q.bottom - k.bottom) < 24; })) out.push((e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30));
    }
    if (antes && antes !== document.body) antes.focus({ preventScroll: true }); else document.activeElement?.blur();
    scrollTo(0, y); document.documentElement.style.scrollBehavior = '';
    return out;
  });
  const erros = [...v, ...cobertos.map(x => `foco coberto por barra fixa: ${x}`), ...(sobra > 0 ? [`rolagem horizontal de ${sobra}px`] : []), ...pequenos.map(x => `alvo menor que 24px: ${x}`)];
  problemas += erros.length;
  console.log(`${erros.length ? '✗' : '✓'} ${nome}`); erros.forEach(e => console.log('    ' + e));
}
// O jogo sem rede de terceiros: CDNs (Supabase, fontes) ficam de fora, como quem joga sem conta.
async function novaPagina(b, opts) {
  const ctx = await b.newContext({ ...opts, bypassCSP: true });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => { problemas++; console.log('    erro de JavaScript: ' + e.message); });
  return p;
}
const MODOS = [['computador', { viewport: { width: 1280, height: 900 } }], ['celular', devices['iPhone 13']], ['320 px', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }]];
const IDIOMA_EN = 'button[data-set-lang=en]';

const b = await chromium.launch();
for (const [modo, opts] of MODOS.filter(([m]) => !process.env.MODO || m === process.env.MODO)) {
  // O jogo, do zero, como um aluno novo.
  for (const lang of ['pt', 'en']) {
    console.log(`\n== ${modo}, jogo em ${lang === 'pt' ? 'português' : 'inglês'}`);
    const p = await novaPagina(b, { ...opts, locale: lang === 'pt' ? 'pt-BR' : 'en-US', reducedMotion: 'reduce' });
    await p.addInitScript(l => { if (!localStorage.getItem('code-fauna-idioma')) localStorage.setItem('code-fauna-idioma', l); }, lang);
    await p.goto(BASE); await p.locator('.monitor').waitFor(); await auditar(p, 'sala (primeira visita)');
    await p.goto(BASE + '#/mapa'); await auditar(p, 'mapa dos consoles');
    await p.goto(BASE + '#/diagnostico'); await auditar(p, 'diagnóstico "Já sei um pouco"');
    await p.goto(BASE + '#/licao/m01'); await auditar(p, 'lição');
    const vistos = new Set();
    for (const id of ['m01', 'm02', 'm03', 'm04']) {
      await jogarMissao(p, BASE, id, async tipo => { if (!vistos.has(tipo)) { vistos.add(tipo); await auditar(p, `missão: ${tipo}`); } });
      if (id === 'm01') await auditar(p, 'fim da missão');
    }
    await p.goto(BASE + '#/revisao'); await auditar(p, 'revisão');
    await p.goto(BASE + '#/caderno'); await auditar(p, 'caderno');
    await p.goto(BASE + '#/certificado'); await auditar(p, 'certificado (incompleto)');
    await p.goto(BASE); await auditar(p, 'sala (com progresso)');
    // o turno da noite: o corte com salas abertas e apagadas, um chamado por tipo de tela e painel, e tudo resolvido
    await p.goto(BASE + '#/turno'); await p.locator('.turno').waitFor(); await auditar(p, 'turno da noite (parte aberta)');
    const vistosT = new Set();
    for (const id of ['t03', 't04', 't12', 't14']) {
      await p.evaluate(ids => { const k = 'raven-sh:v1', e = JSON.parse(localStorage.getItem(k)); for (const m of ids) e.missoes[m] ??= { etapas: {}, transf: 'ok', concluida: true, passo: 0, previsoes: {}, erros: [] }; localStorage.setItem(k, JSON.stringify(e)); }, IDS); await p.reload();
      await p.goto(BASE + '#/licao/' + id); await p.locator('.foco.licao h1').waitFor(); await auditar(p, `lição do chamado ${id}`);
      await jogarMissao(p, BASE, id, async tipo => { const n = `${tipo}|${await p.locator('.painel-bloco h2').allTextContents().then(x => x.join())}`; if (!vistosT.has(n)) { vistosT.add(n); await auditar(p, `chamado ${id}: ${n}`); } });
      await auditar(p, `fim do chamado ${id}`);
    }
    await p.evaluate(ids => { const k = 'raven-sh:v1', e = JSON.parse(localStorage.getItem(k)); for (const t of ids) e.avancado.missoes[t] = { etapas: {}, transf: 'ok', concluida: true, passo: 0, previsoes: {}, erros: [] }; localStorage.setItem(k, JSON.stringify(e)); }, TURNO); await p.reload();
    await p.goto(BASE + '#/turno'); await p.locator('.turno').waitFor(); await auditar(p, 'turno da noite (completo)'); await p.goto(BASE + '#/mapa'); await auditar(p, 'mapa (com a entrada do turno)');
    await p.context().close();
  }
  // Páginas estáticas: ementa (temas claro e escuro), uma aula e a 404.
  for (const tema of ['light', 'dark']) {
    console.log(`\n== ${modo}, páginas, tema ${tema === 'light' ? 'claro' : 'escuro'}`);
    const p = await novaPagina(b, { ...opts, colorScheme: tema, locale: 'pt-BR' });
    await p.goto(BASE + 'ementa/'); await p.waitForTimeout(900); await auditar(p, 'ementa (português)');
    const idioma = p.locator(IDIOMA_EN + ':visible').first();
    if (await idioma.count()) { await idioma.click(); await p.waitForTimeout(400); await auditar(p, 'ementa (inglês)'); }
    await p.goto(BASE + 'aulas/terminal-pwd-ls-cd/'); await auditar(p, 'aula');
    await p.goto(BASE + '404.html'); await p.waitForTimeout(400); await auditar(p, 'página 404');
    await p.context().close();
  }
}
await b.close();
console.log(problemas ? `\n${problemas} problema(s) de acessibilidade.` : '\nNenhum problema encontrado.');
process.exit(problemas ? 1 : 0);

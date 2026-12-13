// Auditoria automática de acessibilidade do Raven.sh com axe-core (regras WCAG 2.0, 2.1 e 2.2 A/AA e boas práticas).
// Enquanto o jogo não é jogável, audita a página do curso (ementa) no Chromium: computador, celular emulado e
// tela de 320 px, temas claro e escuro, português e inglês. Confere também rolagem horizontal (reflow) e alvos de
// toque menores que 24 px (links no meio do texto são exceção da WCAG 2.5.8). Quando o jogo ficar jogável, as telas
// dele entram aqui. Não substitui teste com leitor de tela nem com pessoas. Detalhes em ACESSIBILIDADE.md.
//
// Uso, com o site servido localmente (python -m http.server 8000):
//   npm i --no-save playwright axe-core
//   node testes/acessibilidade.mjs [http://localhost:8000/]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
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
  const erros = [...v, ...(sobra > 0 ? [`rolagem horizontal de ${sobra}px`] : []), ...pequenos.map(x => `alvo menor que 24px: ${x}`)];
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

// Telas: a página em português e em inglês, nos temas claro e escuro, e a página de erro 404.
const b = await chromium.launch();
for (const [modo, opts] of MODOS) for (const tema of ['light', 'dark']) {
  console.log(`\n== ${modo}, tema ${tema === 'light' ? 'claro' : 'escuro'}`);
  const p = await novaPagina(b, { ...opts, colorScheme: tema, locale: 'pt-BR' });
  await p.goto(BASE); await p.waitForTimeout(900); await auditar(p, 'página (português)');
  const idioma = p.locator(IDIOMA_EN + ':visible').first();
  if (await idioma.count()) { await idioma.click(); await p.waitForTimeout(400); await auditar(p, 'página (inglês)'); }
  await p.goto(BASE + '404.html'); await p.waitForTimeout(400); await auditar(p, 'página 404');
  await p.context().close();
}
await b.close();
console.log(problemas ? `\n${problemas} problema(s) de acessibilidade.` : '\nNenhum problema encontrado.');
process.exit(problemas ? 1 : 0);

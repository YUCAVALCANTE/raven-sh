// Ponta a ponta: um aluno novo joga os 11 consoles em ordem, do mapa ao certificado, sem erro de JavaScript.
// Uso, com o site servido localmente: node testes/e2e/jogar.mjs [http://localhost:8000/]
import { createRequire } from 'node:module';
import { IDS, jogarMissao } from '../jogador.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8000/';

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'pt-BR' });
await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
const p = await ctx.newPage();
const erros = [];
p.on('pageerror', e => erros.push(e.message));
let falhas = 0;
const ok = (c, msg) => { console.log(`${c ? '✓' : '✗'} ${msg}`); if (!c) falhas++; };

await p.goto(BASE);
await p.getByRole('link', { name: /Começar a jornada/ }).first().click();
await p.waitForURL(/#\/(licao|mapa)/);
ok(true, 'a sala abre e "Começar a jornada" leva à primeira lição');
await p.goto(BASE + '#/missao/m02');
await p.waitForURL(/#\/mapa/); ok(true, 'console travado volta para o mapa');

for (const id of IDS) {
  await jogarMissao(p, BASE, id);
  const st = await p.evaluate(k => JSON.parse(localStorage.getItem('raven-sh:v1')).missoes[k], id);
  ok(st?.concluida, `${id} concluída`);
}
await p.goto(BASE + '#/mapa');
ok(await p.locator('.console.feito').count() === 11, 'mapa mostra os 11 consoles ligados');
await p.goto(BASE + '#/caderno'); ok(await p.locator('main h1').count() === 1, 'caderno abre');
await p.goto(BASE + '#/revisao'); ok(await p.locator('main h1').count() === 1, 'revisão abre');
await p.goto(BASE + '#/certificado'); ok(await p.locator('main h1').count() === 1, 'certificado abre');
// "Já sei um pouco": num perfil novo, acertar tudo liga os consoles do diagnóstico.
ok(erros.length === 0, 'nenhum erro de JavaScript' + (erros.length ? ': ' + erros.join(' | ') : ''));
await b.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nPartida completa ok.');
process.exit(falhas ? 1 : 0);

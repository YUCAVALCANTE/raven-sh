// Ponta a ponta do turno da noite: quem chega novo, quem parou no meio, quem já tinha acabado o curso antes de o turno existir,
// e os 14 chamados jogados no navegador, comando por comando, até o selo. O curso e o certificado não podem mudar no caminho.
// Uso, com o site servido localmente: node testes/e2e/turno.mjs [http://localhost:8000/]
import { createRequire } from 'node:module';
import { TURNO, IDS, jogarMissao, jogarEtapa, missao } from '../jogador.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8000/', CHAVE = 'raven-sh:v1';

const b = await chromium.launch();
const erros = []; let falhas = 0;
const ok = (c, msg) => { console.log(`${c ? '✓' : '✗'} ${msg}`); if (!c) falhas++; };
const feita = { etapas: { 0: 'independente' }, transf: 'independente', concluida: true, passo: 0, previsoes: {}, erros: [] };
const curso = n => Object.fromEntries(IDS.slice(0, n).map(id => [id, feita]));
async function pessoa(estado, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'pt-BR', ...opts });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  if (estado) await ctx.addInitScript(([k, e]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, e); }, [CHAVE, JSON.stringify({ v: 1, ajustes: { idioma: 'pt', metricas: false }, licoes: {}, dias: [20000], meta: { porSemana: 0 }, revisao: {}, revisoes: [], antesVisto: true, liberado: 0, comandos: 3, ...estado })]);
  const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message)); return p;
}
const guardado = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), CHAVE);
// marcas de texto (** ou crase) que escaparam para a tela, fora de código e terminal
const cruas = p => p.evaluate(() => { const c = document.querySelector('main').cloneNode(true); c.querySelectorAll('pre, code, .term, .painel').forEach(x => x.remove()); return /\*\*|`/.exec(c.textContent) ? c.textContent.slice(Math.max(0, c.textContent.search(/\*\*|`/) - 40)).slice(0, 90) : null; });

{ // quem chega agora
  const p = await pessoa(null); await p.goto(BASE); await p.locator('.entrada-turno').waitFor();
  ok(true, 'novo: a entrada do turno já aparece na sala'); await p.goto(BASE + '#/mapa'); ok(await p.locator('.entrada-turno').count() === 1, 'novo: e no mapa');
  await p.locator('.entrada-turno').click(); await p.waitForURL(/#\/turno/); ok(await p.locator('.ala').count() === 14 && await p.locator('.ala.apagada').count() === 14, 'novo: 14 salas, todas apagadas, dizendo o que abre cada uma');
  await p.goto(BASE + '#/licao/t01'); await p.waitForURL(/#\/turno/); ok(true, 'novo: chamado fechado volta para o turno'); await p.context().close();
}
{ // no meio do curso
  const p = await pessoa({ missoes: curso(5) }); await p.goto(BASE + '#/turno'); await p.locator('.ala').first().waitFor();
  const abertas = await p.locator('a.ala-caixa').count(), esperadas = TURNO.filter(id => missao(id).mundo <= 5).length; ok(abertas === esperadas, `meio do curso: ${abertas} salas abertas, as dos 5 primeiros consoles`);
  await p.goto(BASE + '#/licao/t03'); await p.locator('.barra-acao .btn.primario').click(); await jogarEtapa(p, missao('t03').etapas[0]); await p.locator('.foco.missao h1').waitFor();
  await p.reload(); await p.locator('.foco.missao h1').waitFor(); ok((await p.locator('.etapa-rotulo').first().textContent()).includes('Etapa 2'), 'meio do chamado: recarregar volta ao mesmo passo');
  await p.goto(BASE + '#/turno'); ok(/ANDAMENTO/.test(await p.locator('.ala-3').textContent()), 'meio do chamado: a sala mostra que está em andamento'); await p.goto(BASE + '#/certificado'); ok(!(await guardado(p)).missoes.t03, 'meio do chamado: nada entrou nas missões do curso'); await p.context().close();
}
{ // curso completo antes de o turno existir: joga os 14
  const p = await pessoa({ missoes: curso(11) }); await p.goto(BASE + '#/turno'); await p.locator('.ala').first().waitFor(); const antes = (await guardado(p)).missoes;
  ok(await p.locator('a.ala-caixa').count() === 14, 'estado antigo completo: as 14 salas abrem');
  await p.goto(BASE + '#/certificado'); const cert = await p.locator('main').textContent();
  for (const id of TURNO) {
    let crua = null; const t = Date.now(), ver = async () => { crua ??= await cruas(p); };
    try { await p.goto(BASE + '#/licao/' + id); await p.locator('.foco.licao h1').waitFor(); await ver(); await jogarMissao(p, BASE, id, ver); await ver(); } catch (e) { ok(false, `${id}: parou em "${await p.locator('h1').first().textContent().catch(() => '?')}" (${e.message.split('\n')[0]})`); continue; }
    ok((await guardado(p)).avancado.missoes[id]?.concluida, `${id} resolvido (${((Date.now() - t) / 1000).toFixed(1)} s)`); if (crua) ok(false, `${id}: marca de texto na tela: ${crua}`);
  }
  await p.goto(BASE + '#/turno'); ok(await p.locator('.ala.resolvida').count() === 14 && await p.locator('.turno-selo.ganho').count() === 1, 'as 14 salas acesas e o selo Nível avançado');
  await p.goto(BASE + '#/certificado'); ok(await p.locator('main').textContent() === cert, 'o certificado é o mesmo de antes do turno'); ok(JSON.stringify((await guardado(p)).missoes) === JSON.stringify(antes), 'as missões do curso ficaram como estavam'); await p.context().close();
}
{ // a conta, com um Supabase de mentira: a gravação troca a linha inteira, e uma versão antiga do jogo grava sem o turno
  const linha = { dados: null }, falso = `window.supabase={createClient(){let cb=()=>{};const ses={user:{id:'u1',email:'a@b',user_metadata:{},app_metadata:{}}};return{auth:{onAuthStateChange:f=>{cb=f},getSession:async()=>({data:{session:ses}}),signOut:async()=>{localStorage.removeItem('sb-mssudkzjvzbbdnlwnxso-auth-token');cb('SIGNED_OUT')}},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:await nuvem('ler')})})}),upsert:async x=>{await nuvem('gravar',x.dados);return{}}})}}}`;
  const conectado = async missoes => { const p = await pessoa({ missoes: curso(11), avancado: { missoes, licoes: {} } }); await p.context().addInitScript(() => localStorage.setItem('sb-mssudkzjvzbbdnlwnxso-auth-token', '{}')); await p.context().exposeFunction('nuvem', (q, d) => { if (q === 'gravar') linha.dados = d; return linha.dados && { dados: linha.dados }; }); await p.route('**/js/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: falso })); await p.goto(BASE + '#/turno'); await p.locator('.conta-btn.dentro').waitFor(); return p; };
  const la = () => Object.keys(linha.dados.avancado?.missoes || {}).sort().join(), velha = () => { const { avancado, ...x } = linha.dados; void avancado; linha.dados = structuredClone(x); }, mexer = async p => { await p.goto(BASE + '#/licao/t03'); await p.locator('.barra-acao .btn.primario').click(); await p.waitForTimeout(1200); };
  const a = await conectado({ t01: feita }), c = await conectado({ t02: feita }); ok(la() === 't01,t02', 'conta: o segundo aparelho soma os chamados do primeiro');
  await mexer(a); ok(la() === 't01,t02,t03' && !(await guardado(a)).avancado.missoes.t02, 'conta: gravar junta o que o outro aparelho pôs lá'); velha(); await mexer(a); ok(/^t01,t02,t03$/.test(la()), 'conta: depois de uma versão antiga gravar sem o turno, ele volta');
  await a.goto(BASE + '#/'); await a.locator('.conta-btn').click(); await a.getByRole('button', { name: 'Sair' }).click(); await a.waitForTimeout(400); ok(Object.keys((await guardado(a)).avancado.missoes).length === 0, 'conta: sair limpa o progresso deste aparelho'); velha();
  await a.evaluate(() => localStorage.setItem('sb-mssudkzjvzbbdnlwnxso-auth-token', '{}')); await a.reload(); await a.locator('.conta-btn.dentro').waitFor(); await a.waitForTimeout(400); ok(la().includes('t01'), 'conta: entrar de novo devolve o turno que a versão antiga apagou');
  await a.context().close(); await c.context().close();
}
ok(erros.length === 0, 'nenhum erro de JavaScript' + (erros.length ? ': ' + erros.join(' | ') : ''));
await b.close(); console.log(falhas ? `\n${falhas} falha(s).` : '\nTurno da noite ok.'); process.exit(falhas ? 1 : 0);

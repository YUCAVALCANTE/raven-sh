// A primeira missão é livre; para continuar, a pessoa entra. O que ela já fez sem conta vai junto.
// Supabase simulado (nenhuma requisição real sai daqui). Em localhost a porta fica aberta para os outros testes; aqui ela é fechada.
// 1) a primeira missão abre sem conta; 2) a seguinte abre a janela de entrar e não troca de tela; 3) o mesmo por link direto;
// 4) depois do login, o progresso do aparelho sobe junto com o da conta e a pessoa vai para a tela que pediu;
// 5) com a conta fora do ar, a janela explica e nada se perde; 6) quem já entrou continua mesmo sem a conta responder;
// 7) o login que volta com erro é explicado.
// Uso: node testes/porta.mjs http://localhost:8765/   (servidor na raiz do repositório)
import { createRequire } from 'module';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const PRIMEIRA = '#/licao/m01', FECHADA = '#/revisao';
const SB = 'https://mssudkzjvzbbdnlwnxso.supabase.co', SESSAO = 'sb-mssudkzjvzbbdnlwnxso-auth-token';
const ESTADO = new URL('js/jogo/estado.js', BASE).href;

let falhas = 0, oks = 0;
const ok = (cond, msg) => { if (cond) oks++; else { falhas++; console.log('  FALHOU:', msg); } };
const espera = async (cond, ms = 10000) => { for (let i = 0; i < ms; i += 100) { if (await cond()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
const agora = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'teste@example.com', user_metadata: { full_name: 'Pessoa Teste' }, app_metadata: { provider: 'azure' } };
const sessao = JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp: agora + 3600 })}.teste`, refresh_token: 'teste', token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, user });
const b = await chromium.launch();

async function pessoa(nuvem, { largura = 1280, dentro = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: largura, height: 844 }, locale: 'pt-BR', serviceWorkers: 'block' });
  await ctx.route(SB + '/**', r => {
    const q = r.request(), u = q.url(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (nuvem.fora) return r.fulfill({ status: 500, headers, json: { message: 'falha simulada' } });
    if (u.includes('/auth/v1/settings')) return r.fulfill({ headers, json: { external: { google: true, github: true, azure: true } } });
    if (u.includes('/auth/v1/authorize')) { nuvem.pedido = u; return r.fulfill({ contentType: 'text/html', body: '<p>login simulado</p>' }); }
    if (!u.includes('/rest/v1/progresso')) return r.fulfill({ headers, json: {} });
    if (q.method() === 'GET') return r.fulfill({ headers, json: nuvem.dados ? [{ dados: nuvem.dados }] : [] });
    nuvem.dados = [].concat(q.postDataJSON())[0].dados; return r.fulfill({ status: 201, headers });
  });
  await ctx.addInitScript(() => { window.PORTA_FECHADA = true; });
  if (dentro) await ctx.addInitScript(([k, s]) => { if (location.protocol !== 'about:') localStorage.setItem(k, s); }, [SESSAO, sessao]);
  const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror', e => ok(false, `erro na página: ${e.message}`));
  return { ctx, p };
}
const abrir = async (p, hash = '') => { await p.goto('about:blank'); await p.goto(BASE + hash); await p.locator('.conta-btn').first().waitFor({ state: 'attached' }); await p.waitForTimeout(500); };
const janela = p => p.locator('dialog.conta');
const hash = p => p.evaluate(() => location.hash);
const vai = (p, h) => p.evaluate(x => { location.hash = x; }, h);
// Um dia de estudo (ou uma nota, nos jogos sem calendário) marca o progresso feito neste aparelho.
const jogar = p => p.evaluate(async u => { const E = await import(u), d = structuredClone(E.progresso()); if ('dias' in d) d.dias = [20000]; else d.notas = { 'neste-aparelho': 'guardada' }; E.juntarProgresso(d); }, ESTADO);
const feito = d => !!d && ('dias' in d ? d.dias.includes(20000) : d.notas?.['neste-aparelho'] === 'guardada');
const daqui = p => p.evaluate(async u => JSON.parse(JSON.stringify((await import(u)).progresso())), ESTADO);

const testes = {
  async caminho() {
    for (const largura of [1280, 390]) {
      const nuvem = {}, { ctx, p } = await pessoa(nuvem, { largura }), n = `${largura} px: `;
      await abrir(p); ok(await janela(p).count() === 0, n + 'o jogo abre sem pedir conta');
      await vai(p, PRIMEIRA); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700);
      ok(await hash(p) === PRIMEIRA && await janela(p).count() === 0, n + `a primeira missão abre sem conta (${await hash(p)})`);
      await jogar(p);
      await p.evaluate(() => { [...document.querySelectorAll('h1, h2, main *')].find(e => e.offsetParent).dataset.marcaDoTeste = '1'; });
      await vai(p, FECHADA); await janela(p).waitFor();
      ok(/Entre para continuar/.test(await janela(p).textContent()), n + 'a tela seguinte pede para entrar');
      ok(/mesma conta/.test(await janela(p).textContent()) && /vai junto/.test(await janela(p).textContent()), n + 'a janela diz que o progresso vai junto e pede sempre a mesma conta');
      ok(await hash(p) === PRIMEIRA && await p.locator('[data-marca-do-teste]').count() === 1, n + 'a tela atual fica como estava');
      await p.locator('dialog.conta .provedor').nth(2).waitFor(); await p.waitForTimeout(600); // a animação da janela
      const m = await p.evaluate(() => { const d = document.querySelector('dialog.conta'), f = d.getBoundingClientRect(); return { icones: [...d.querySelectorAll('.provedor svg')].map(s => s.getBoundingClientRect()).flatMap(q => [q.width, q.height]), lado: d.scrollWidth <= d.clientWidth + 1 && f.left >= 0 && f.right <= innerWidth }; });
      ok(m.icones.length === 6 && m.icones.every(x => x >= 16 && x <= 28), n + `os três ícones são pequenos (${m.icones.map(Math.round)})`);
      ok(m.lado, n + 'a janela cabe na tela');
      if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/entrar-${largura}.png` });
      await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(await janela(p).count() === 0 && await hash(p) === PRIMEIRA, n + 'fechar a janela volta para onde a pessoa estava');
      await vai(p, FECHADA); await janela(p).waitFor();
      await p.getByRole('button', { name: 'Entrar com Microsoft' }).click(); await p.waitForURL(/\/auth\/v1\/authorize/);
      const pedido = new URL(nuvem.pedido).searchParams.get('scopes') || ''; ok(/email/.test(pedido) && /profile/.test(pedido), n + `a Microsoft recebe o pedido de e-mail e nome (${pedido})`);
      // a volta do login: a sessão está no aparelho
      await p.goto(ESTADO); await p.evaluate(([k, s]) => localStorage.setItem(k, s), [SESSAO, sessao]); await p.goto(BASE);
      ok(await espera(() => feito(nuvem.dados)), n + 'o que foi feito sem conta sobe para a conta');
      ok(await espera(async () => await hash(p) === FECHADA), n + `depois de entrar, abre a tela que a pessoa pediu (${await hash(p)})`);
      ok(await janela(p).count() === 0, n + 'quem entrou não vê mais o pedido'); await ctx.close();
    }
  },
  async linkDireto() {
    const { ctx, p } = await pessoa({}); await abrir(p, FECHADA); await janela(p).waitFor();
    ok(await hash(p) === '#/' && /Entre para continuar/.test(await janela(p).textContent()), 'link direto para uma tela fechada: abre o início e pede para entrar');
    await ctx.close();
  },
  async foraDoAr() {
    const { ctx, p } = await pessoa({ fora: true }); await abrir(p); await jogar(p); await vai(p, FECHADA);
    const aviso = p.locator('dialog.conta [role=alert]'); await aviso.waitFor();
    ok(/não respondeu/.test(await aviso.textContent()) && /neste aparelho/.test(await aviso.textContent()), 'conta fora do ar: a janela explica');
    await p.getByRole('button', { name: 'Entrar com Google' }).click(); await p.waitForTimeout(600);
    ok(p.url().startsWith(BASE) && await aviso.isVisible() && feito(await daqui(p)), 'conta fora do ar: a pessoa continua no jogo e o progresso continua no aparelho');
    await ctx.close();
  },
  async jaEntrou() {
    const { ctx, p } = await pessoa({ fora: true }, { dentro: true }); await abrir(p, FECHADA); await p.waitForTimeout(1200);
    ok(await hash(p) === FECHADA && await janela(p).count() === 0, `quem já entrou continua jogando com a conta fora do ar (${await hash(p)})`);
    await ctx.close();
  },
  async voltaComErro() {
    for (const [volta, quer] of [['?error=server_error&error_code=unexpected_failure&error_description=TEXTO+DO+LINK#error=server_error&error_code=unexpected_failure', /não foi concluída.*unexpected_failure/], ['#error=access_denied&error_description=TEXTO+DO+LINK', /cancelada/], ['?code=codigo-que-nao-vale', /não foi concluída/]]) {
      const { ctx, p } = await pessoa({}); await abrir(p, volta);
      const aviso = p.locator('dialog.conta [role=alert]'), viu = await aviso.waitFor().then(() => true, () => false);
      ok(viu && quer.test(await aviso.textContent()), `${volta.slice(0, 24)}: a janela explica o erro`);
      ok(!/TEXTO DO LINK/.test(await p.locator('body').textContent()) && !/error|code/.test(p.url()), `${volta.slice(0, 24)}: o endereço fica limpo e o texto dele não aparece`);
      await ctx.close();
    }
  },
};
await Promise.all(Object.entries(testes).map(async ([n, f]) => { try { await f(); } catch (e) { ok(false, `${n}: ${e.message.slice(0, 300)}`); } }));
await b.close();
console.log(`porta: ${oks} verificações certas, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);

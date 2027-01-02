// O progresso não pode sumir por causa de outra aba, de outro aparelho ou do botão Sair.
// Supabase simulado (nenhuma requisição real sai daqui). O mais antigo grava sempre por último, que é o caso perigoso:
// 1) duas abas do mesmo navegador; 2) dois aparelhos na mesma conta; 3) sair sem internet ou com a conta fora do ar;
// 4) sair com tudo salvo; 5) apagar o progresso com outro aparelho aberto; 6) aparelho dividido entre duas pessoas; 7) progresso estragado no armazenamento.
// Uso: node testes/aparelhos.mjs http://localhost:8765/   (servidor na raiz do repositório)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/'), SB = 'https://mssudkzjvzbbdnlwnxso.supabase.co', CHAVE = 'raven-sh:v1', [UM, DOIS, TRES] = ['m01', 'm02', 'm03'], ESTADO = new URL('js/jogo/estado.js', BASE).href;
let falhas = 0, oks = 0;
const ok = (cond, msg) => { if (cond) oks++; else { falhas++; console.log('  FALHOU:', msg); } };
const espera = async (cond, ms = 6000) => { for (let i = 0; i < ms; i += 100) { if (await cond()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
const agora = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'teste@example.com', user_metadata: { full_name: 'Pessoa Teste' }, app_metadata: { provider: 'github' } };
const sessao = JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp: agora + 3600 })}.teste`, refresh_token: 'teste', token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, user });
const b = await chromium.launch();

async function aparelho(nuvem) { // um navegador próprio; com nuvem, já conectado
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR', serviceWorkers: 'block' });
  await ctx.route(SB + '/**', r => {
    const q = r.request(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (nuvem?.semInternet) return r.abort();
    if (!q.url().includes('/rest/v1/progresso_')) return r.fulfill({ headers, json: {} });
    if (nuvem.fora) return r.fulfill({ status: 500, headers, json: { message: 'falha simulada' } });
    if (q.method() === 'GET') return r.fulfill({ headers, json: nuvem.dados ? [{ dados: nuvem.dados }] : [] });
    nuvem.dados = [].concat(q.postDataJSON())[0].dados; return r.fulfill({ status: 201, headers });
  });
  if (nuvem) await ctx.addInitScript(s => { if (sessionStorage.pronto) return; sessionStorage.pronto = 1; localStorage.setItem('sb-mssudkzjvzbbdnlwnxso-auth-token', s); }, sessao);
  return ctx;
}
const abrir = async (ctx, dentro) => { const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => ok(false, `erro na página: ${e.message}`)); await p.goto(BASE); await p.locator(dentro ? '.conta-btn.dentro' : '.conta-btn').first().waitFor(); await p.waitForTimeout(400); return p; };
const concluir = (p, id) => p.evaluate(async ([u, i]) => { (await import(u)).concluirMissao(i); }, [ESTADO, id]);
const feitas = d => Object.keys(d?.missoes || {}).filter(k => d.missoes[k].concluida).map(k => [UM, DOIS, TRES].indexOf(k) + 1).sort().join(' ');
const local = async p => feitas(await p.evaluate(k => JSON.parse(localStorage.getItem(k)), CHAVE));
const sair = async p => { await p.locator('.conta-btn').first().click(); await p.locator('dialog.conta button', { hasText: /^Sair$/ }).click(); await p.waitForTimeout(1200); };

const testes = {
  // Apagar a conta leva junto o progresso de todos os jogos: duplo clique e tecla segurada perguntam, mas não confirmam.
  async apagarContaDuploClique() {
    const p = await abrir(await aparelho({}), true); let pedidos = 0; p.on('request', r => { if (r.url().includes('apagar_minha_conta')) pedidos++; });
    await p.locator('.conta-btn').first().click(); const perigo = p.locator('dialog[open] .perigo').last();
    await perigo.dblclick(); await p.waitForTimeout(700); ok(!pedidos && await perigo.isVisible(), 'apagar a conta: duplo clique só pergunta');
    await p.keyboard.press('Escape'); await p.locator('.conta-btn').first().click(); await perigo.focus(); for (let i = 0; i < 15; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); await p.waitForTimeout(700);
    ok(!pedidos, 'apagar a conta: tecla segurada não confirma'); await perigo.click(); ok(await espera(() => pedidos === 1), 'apagar a conta: o segundo clique, separado, confirma');
  },
  async abas() {
    const ctx = await aparelho(), velha = await abrir(ctx), nova = await abrir(ctx);
    await concluir(nova, UM); await concluir(nova, DOIS); await concluir(velha, TRES);
    ok(await local(nova) === '1 2 3', `duas abas: as três missões continuam salvas (${await local(nova)})`);
    await velha.reload(); await velha.waitForTimeout(400); ok(await local(velha) === '1 2 3', 'duas abas: recarregar não perde nada');
  },
  async aparelhos() {
    const nuvem = {}, velho = await abrir(await aparelho(nuvem), true), novo = await abrir(await aparelho(nuvem), true);
    await concluir(novo, UM); await concluir(novo, DOIS); ok(await espera(() => feitas(nuvem.dados) === '1 2'), 'o aparelho novo salva na conta');
    await concluir(velho, TRES); ok(await espera(() => feitas(nuvem.dados) === '1 2 3'), `dois aparelhos: o que estava aberto não apaga o que o outro fez (${feitas(nuvem.dados)})`);
  },
  async sairSemSubir() {
    for (const falha of ['semInternet', 'fora']) {
      const nuvem = {}, p = await abrir(await aparelho(nuvem), true); await concluir(p, UM); await espera(() => feitas(nuvem.dados) === '1');
      nuvem[falha] = true; await concluir(p, DOIS); await p.waitForTimeout(1000); await p.keyboard.press('Escape'); await sair(p);
      ok(await local(p) === '1 2', `sair (${falha}): o que não subiu continua no aparelho (${await local(p)})`);
      nuvem[falha] = false;
    }
  },
  async sairSalvo() {
    const nuvem = {}, p = await abrir(await aparelho(nuvem), true); await concluir(p, UM); await espera(() => feitas(nuvem.dados) === '1'); await sair(p);
    ok(await local(p) === '' && feitas(nuvem.dados) === '1', 'sair com tudo salvo: limpa o aparelho e a conta fica inteira');
  },
  async apagar() {
    const nuvem = {}, outro = await abrir(await aparelho(nuvem), true), p = await abrir(await aparelho(nuvem), true);
    await concluir(outro, UM); await espera(() => feitas(nuvem.dados) === '1'); await p.reload(); await p.locator('.conta-btn.dentro').first().waitFor(); await espera(async () => await local(p) === '1');
    await p.getByRole('button', { name: /Ajustes/ }).first().click(); const perigo = p.locator('dialog[open] .perigo, dialog[open] button:has-text("Apagar meu progresso")').first(); ok(/na conta/.test(await perigo.textContent()), 'conectado, o botão diz que apaga também a conta');
    await perigo.dblclick(); await p.waitForTimeout(700); ok(feitas(nuvem.dados) === '1' && await local(p) === '1', 'apagar: duplo clique só pergunta, não apaga');
    await perigo.click(); ok(await espera(() => feitas(nuvem.dados) === ''), 'apagar: a conta fica vazia');
    await concluir(outro, DOIS); await outro.waitForTimeout(1800); ok(feitas(nuvem.dados) === '2', `apagar: outro aparelho aberto não traz de volta o que foi apagado (${feitas(nuvem.dados)})`);
  },
  async apagarSemInternet() {
    const nuvem = {}, ligar = { get dados() { return nuvem.dados; }, set dados(d) { nuvem.dados = d; } };
    const a = await abrir(await aparelho(ligar), true); await concluir(a, UM); await espera(() => feitas(nuvem.dados) === '1');
    ligar.semInternet = true; await a.evaluate(async ([u, d]) => (await import(u)).limparProgresso(d), [ESTADO, user.id]); await a.waitForTimeout(1200);
    const b2 = await abrir(await aparelho(nuvem), true); await concluir(b2, DOIS); await espera(() => /2/.test(feitas(nuvem.dados))); await b2.context().close();
    ligar.semInternet = false; await a.reload(); await a.locator('.conta-btn.dentro').first().waitFor(); await concluir(a, TRES);
    ok(await espera(() => feitas(nuvem.dados) === '2 3'), `apagar sem internet: some só o que era de antes (${feitas(nuvem.dados)})`);
  },
  async outraPessoa() { // aparelho dividido: o progresso de quem saiu não entra na conta de quem chegou
    const p = await abrir(await aparelho());
    const r = await p.evaluate(async ([u, um, dois, tres]) => { const E = await import(u), f = () => { const g = E.progresso().missoes; return [um, dois, tres].map((k, i) => g[k]?.concluida ? i + 1 : '').join(''); }, conta = id => ({ v: E.progresso().v, missoes: { [id]: { concluida: true } } });
      E.juntarProgresso(conta(um), 'pessoa-1'); E.concluirMissao(dois); const a = f(); E.juntarProgresso(conta(tres), 'pessoa-2'); const b = f(); E.limparProgresso(); E.juntarProgresso(conta(um), 'pessoa-1'); return [a, b, f()]; }, [ESTADO, UM, DOIS, TRES]);
    ok(r.join(' ') === '12 3 12', `outra pessoa no mesmo aparelho: nada se mistura e nada se perde (${r.join(' | ')})`);
  },
  async passo() { // terminar a missão zera o passo; a cópia antiga da conta não pode trazer o passo do meio de volta
    const nuvem = {}, p = await abrir(await aparelho(nuvem), true); await p.evaluate(async ([u, i]) => (await import(u)).salvarPasso(i, 2), [ESTADO, UM]);
    await espera(() => nuvem.dados?.missoes?.[UM]?.passo === 2); await concluir(p, UM); await espera(() => feitas(nuvem.dados) === '1'); await p.waitForTimeout(300);
    ok(nuvem.dados.missoes[UM].passo === 0, 'missão terminada: recomeça do início, não do meio');
  },
  async semRedesenhar() { // outra aba grava enquanto a pessoa trabalha: a tela não pode ser refeita por baixo dela
    const ctx = await aparelho(), p = await abrir(ctx), outra = await abrir(ctx), marcar = () => p.evaluate(() => { document.querySelector('main').firstElementChild.dataset.marca = '1'; }), marcada = () => p.locator('main > [data-marca]').count();
    await p.goto(`${BASE}#/diagnostico`); await p.waitForTimeout(500); await marcar(); await concluir(outra, UM); await p.waitForTimeout(500);
    ok(await marcada() === 1, 'exercício: a tela não é refeita quando outra aba grava');
    await p.goto(`${BASE}#/`); await p.waitForTimeout(500); await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 700); }); await marcar(); const y = await p.evaluate(() => scrollY); await concluir(outra, DOIS); await p.waitForTimeout(700);
    ok(await marcada() === 0, 'início: o progresso feito na outra aba aparece'); ok(Math.abs(await p.evaluate(() => scrollY) - y) < 80, 'início: a rolagem continua no lugar');
  },
  async estragado() {
    const ctx = await aparelho(); await ctx.addInitScript(([k, v]) => { if (sessionStorage.x) return; sessionStorage.x = 1; localStorage.setItem(k, v); }, [CHAVE, JSON.stringify({ v: 1, missoes: { [UM]: null, [DOIS]: { concluida: true, etapas: 7 } }, dias: 'x', ajustes: null, xp: 'muito' })]);
    const p = await abrir(ctx); await concluir(p, TRES); ok(await local(p) === '2 3', `progresso estragado: abre e guarda o que dá para aproveitar (${await local(p)})`);
  },
};
const fila = Object.entries(testes);
await Promise.all([1, 2, 3].map(async () => { while (fila.length) { const [n, f] = fila.shift(); try { await f(); } catch (e) { ok(false, `${n}: ${e.message.slice(0, 300)}`); } } }));
await b.close();
console.log(`aparelhos: ${oks} verificações certas, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);

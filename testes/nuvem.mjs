// O progresso salvo na conta não pode se perder quando a leitura da nuvem falha na abertura do jogo.
// Supabase simulado (nenhuma requisição real sai daqui):
// 1) a leitura falha: nada é gravado por cima do que está na conta, nem ao salvar, nem ao fechar a página;
// 2) a leitura volta: o progresso da conta é juntado ao do aparelho, e só então o jogo grava.
// Uso: node testes/nuvem.mjs http://localhost:8765/   (servidor na raiz do repositório)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = 'js/jogo';
const SB = 'https://mssudkzjvzbbdnlwnxso.supabase.co';
const TABELA = fs.readFileSync(path.join(RAIZ, PASTA, 'conta.js'), 'utf8').match(/const TABELA = '(\w+)'/)[1];

let falhas = 0, oks = 0;
const ok = (cond, msg) => { if (cond) oks++; else { falhas++; console.log('  FALHOU:', msg); } };
const espera = async (cond, ms = 10000) => { for (let i = 0; i < ms; i += 100) { if (cond()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };

const agora = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'teste@example.com', user_metadata: { full_name: 'Pessoa Teste' }, app_metadata: { provider: 'github' } };
const sessao = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp: agora + 3600 })}.teste`, refresh_token: 'teste', token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, user };

const nuvem = { falha: true, dados: null, leituras: 0, gravacoes: [] };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR', serviceWorkers: 'block' });
await ctx.route(SB + '/**', r => {
  const q = r.request(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
  if (!q.url().includes(`/rest/v1/${TABELA}`)) return r.fulfill({ headers, json: {} });
  if (q.method() !== 'GET') { nuvem.dados = [].concat(q.postDataJSON())[0].dados; nuvem.gravacoes.push(nuvem.dados); return r.fulfill({ status: 201, headers }); }
  nuvem.leituras++;
  if (nuvem.falha) return r.fulfill({ status: 500, headers, json: { message: 'falha simulada' } });
  return r.fulfill({ headers, json: nuvem.dados ? [{ dados: nuvem.dados }] : [] });
});
const p = await ctx.newPage(), erros = [];
p.on('pageerror', e => erros.push(e.message));
await p.addInitScript(s => localStorage.setItem('sb-mssudkzjvzbbdnlwnxso-auth-token', s), JSON.stringify(sessao));
await p.goto(BASE);
ok(await espera(() => nuvem.leituras > 0), 'com sessão guardada, o jogo tenta ler o progresso da conta');

// O que já estava na conta, feito em outro aparelho: um dia de estudo (ou uma nota, nos jogos sem calendário).
const estado = new URL(`${PASTA}/estado.js`, BASE).href;
nuvem.dados = await p.evaluate(async u => { const d = structuredClone((await import(u)).progresso()); if ('dias' in d) d.dias = [20000]; else d.notas = { 'outro-aparelho': 'guardada' }; return d; }, estado);
const doOutro = d => !!d && ('dias' in d ? d.dias.includes(20000) : d.notas?.['outro-aparelho'] === 'guardada');
ok(doOutro(nuvem.dados), 'o progresso do outro aparelho está na conta');
// Salvar no aparelho dispara a gravação na nuvem, como ao concluir uma lição.
const salvar = fechar => p.evaluate(async ([u, f]) => { const E = await import(u); E.juntarProgresso(E.progresso()); if (f) dispatchEvent(new Event('pagehide')); }, [estado, fechar]);

// 1) a leitura falhou
await p.waitForTimeout(500);
await salvar(false);
await p.waitForTimeout(1600);
await salvar(true);
await p.waitForTimeout(1200);
ok(!nuvem.gravacoes.length, 'sem conseguir ler a conta, o jogo não grava por cima');

// 2) a leitura voltou
nuvem.falha = false; nuvem.gravacoes.length = 0;
await salvar(false);
ok(await espera(() => nuvem.gravacoes.length > 0), 'quando a leitura volta, o jogo grava');
await p.waitForTimeout(1200);
ok(nuvem.gravacoes.length > 0 && nuvem.gravacoes.every(doOutro), 'e o que estava na conta continua lá');
ok(!erros.length, `sem erros na página: ${erros.join(' | ')}`);

await b.close();
console.log(`nuvem: ${oks} verificações certas, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);

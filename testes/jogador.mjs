// Ajudante dos testes de navegador: joga uma missão inteira como um aluno faria, clicando e digitando.
// Usa as respostas certas que estão no próprio conteúdo (conteudo/missoes/*.json e conteudo/avancado/*.json).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
export const missao = id => JSON.parse(readFileSync(join(raiz, /^t/.test(id) ? 'conteudo/avancado' : 'conteudo/missoes', id + '.json'), 'utf8'));
export const IDS = Array.from({ length: 11 }, (_, k) => 'm' + String(k + 1).padStart(2, '0'));

export const TURNO = Array.from({ length: 14 }, (_, k) => 't' + String(k + 1).padStart(2, '0'));

export async function seguir(p) {
  const b = p.locator('.barra-acao .btn.primario');
  await b.waitFor(); await p.waitForFunction(() => !document.querySelector('.barra-acao .btn.primario')?.disabled, null, { timeout: 5000 });
  await b.click();
}

// Resolve a etapa que está na tela. aoVer(nome) é chamado em cada estado interessante (para fotos ou auditoria).
export async function jogarEtapa(p, e, aoVer = async () => {}) {
  await p.locator('.foco.missao h1').waitFor();
  await aoVer(e.tipo);
  if (e.tipo === 'escolha' || e.tipo === 'previsao') {
    await p.locator('.opcoes .opcao').nth(e.opcoes.findIndex(o => o.ok)).click();
  } else if (e.tipo === 'terminal') {
    const entrada = p.locator('.term-form input');
    for (const linha of e.solucao.flatMap(c => c.split('\n'))) { // comando de várias linhas (<<FIM): uma linha por vez, como quem digita
      await entrada.fill(linha); await entrada.press('Enter'); }
  } else if (e.tipo === 'ordenar') {
    for (let alvo = 0; alvo < e.itens.length; alvo++) {
      for (;;) {
        const pos = await p.locator('ol.ordenar li').evaluateAll((lis, k) => lis.findIndex(li => li.dataset.k === String(k)), alvo);
        if (pos <= alvo) break;
        await p.locator(`ol.ordenar li[data-k="${alvo}"] button`).first().click();
      }
    }
    await p.getByRole('button', { name: /Conferir a ordem|Check the order/ }).click();
  }
  await aoVer(e.tipo + ' (respondida)');
  await seguir(p);
}

export async function jogarMissao(p, base, id, aoVer) {
  const def = missao(id);
  await p.goto(base + '#/licao/' + id);
  await p.locator('.barra-acao .btn.primario').click();
  for (const e of [...def.etapas, ...(def.transferencia ? [{ ...def.transferencia, transf: true }] : [])]) await jogarEtapa(p, e, aoVer);
  await p.locator('.fim-missao').waitFor();
}

// Verificações sem dependências: rode com `node testes/verificar.mjs`.
// 1. Todo texto com data-pt tem data-en (e o mesmo para aria-label).
// 2. Arquivos locais citados em href/src existem.
// 3. O manifesto é JSON válido.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const falhas = [];
const paginas = ['index.html', '404.html'];

for (const pagina of paginas) {
  const html = readFileSync(join(raiz, pagina), 'utf8');
  const tags = html.match(/<[a-z][^>]*>/gi) || [];
  for (const tag of tags) {
    for (const [a, b] of [['data-pt', 'data-en'], ['data-aria-pt', 'data-aria-en']]) {
      const temA = new RegExp(`\\s${a}="`).test(tag);
      const temB = new RegExp(`\\s${b}="`).test(tag);
      if (temA !== temB) falhas.push(`${pagina}: tradução incompleta em ${tag.slice(0, 90)}`);
      const vazio = new RegExp(`\\s(${a}|${b})=""`).exec(tag);
      if (vazio) falhas.push(`${pagina}: ${vazio[1]} vazio em ${tag.slice(0, 90)}`);
    }
  }
  if (pagina === 'index.html') {
    for (const [, ref] of html.matchAll(/(?:href|src)="([^"#?][^"?#]*)/g)) {
      if (/^(https?:|mailto:|data:|\/)/.test(ref)) continue;
      if (!existsSync(join(raiz, ref))) falhas.push(`${pagina}: arquivo não encontrado: ${ref}`);
    }
  }
}

try { JSON.parse(readFileSync(join(raiz, 'manifest.webmanifest'), 'utf8')); }
catch (e) { falhas.push(`manifest.webmanifest inválido: ${e.message}`); }

if (falhas.length) {
  console.error(falhas.join('\n'));
  process.exit(1);
}
console.log(`ok: ${paginas.length} páginas verificadas`);

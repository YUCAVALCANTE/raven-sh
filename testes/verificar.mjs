// Verificações sem dependências: rode com `node testes/verificar.mjs`.
// 1. Todo texto com data-pt tem data-en (e o mesmo para aria-label).
// 2. Arquivos locais citados em href/src existem.
// 3. O manifesto é JSON válido.
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const falhas = [];
const paginas = ['index.html', '404.html', 'ementa/index.html', 'jogar/index.html', ...readdirSync(join(raiz, 'aulas')).map(d => `aulas/${d}/index.html`)];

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
  for (const [, ref] of html.matchAll(/(?:href|src)="([^"#?][^"?#]*)/g)) {
    if (/^(https?:|mailto:|data:|\/)/.test(ref)) continue;
    const alvo = join(raiz, dirname(pagina), ref);
    if (!existsSync(alvo) && !existsSync(join(alvo, 'index.html'))) falhas.push(`${pagina}: arquivo não encontrado: ${ref}`);
  }
  if (!/http-equiv="Content-Security-Policy"/.test(html)) falhas.push(`${pagina}: sem CSP`);
  if (pagina !== 'jogar/index.html' && /<script(?![^>]*\ssrc=)[^>]*>(?!\s*<\/script>)/.test(html) && !/sha256-/.test(html) && !/application\/ld\+json/.test(html)) falhas.push(`${pagina}: script embutido sem hash na CSP`);
  for (const [, mapa] of html.matchAll(/<script type="importmap">([^<]*)<\/script>/g)) { // o navegador ignora o mapa se a CSP não tiver o hash dele
    if (!html.includes(`'sha256-${createHash('sha256').update(mapa).digest('base64')}'`)) falhas.push(`${pagina}: a CSP não libera o import map`);
    for (const alvo of Object.values(JSON.parse(mapa).imports)) if (!existsSync(join(raiz, dirname(pagina), alvo.split('?')[0]))) falhas.push(`${pagina}: import map aponta para arquivo que não existe: ${alvo}`);
  }
}

try { JSON.parse(readFileSync(join(raiz, 'manifest.webmanifest'), 'utf8')); }
catch (e) { falhas.push(`manifest.webmanifest inválido: ${e.message}`); }

if (falhas.length) {
  console.error(falhas.join('\n'));
  process.exit(1);
}
console.log(`ok: ${paginas.length} páginas verificadas`);

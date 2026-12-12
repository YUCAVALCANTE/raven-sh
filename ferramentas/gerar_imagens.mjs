// Gera img/og.png (1200x630, compartilhamento) e img/icone-512.png a partir da própria página.
// Uso: node ferramentas/gerar_imagens.mjs  (precisa do Playwright instalado)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const corvo = readFileSync(join(raiz, 'img/raven.svg'), 'utf8');
const favicon = readFileSync(join(raiz, 'img/favicon.svg'), 'utf8');

const og = `<!doctype html><html><head><style>
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&family=VT323&display=swap');
body{margin:0;width:1200px;height:630px;background:radial-gradient(ellipse at 30% 0%,rgba(178,213,130,.16),transparent 60%),#252D2C;
font-family:'IBM Plex Mono',monospace;color:#E4E9DC;display:flex;align-items:center;gap:40px;padding:0 80px;box-sizing:border-box;overflow:hidden;position:relative}
body:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(to bottom,rgba(0,0,0,.16) 0 1px,transparent 1px 3px)}
.t{flex:1}.k{color:#D8AE63;letter-spacing:.14em;font-size:22px;text-transform:uppercase}
h1{font:400 170px/0.9 VT323;color:#B2D582;margin:10px 0;text-shadow:0 0 10px rgba(178,213,130,.6)}
p{font:400 52px/1 VT323;color:#D8AE63;margin:0 0 24px}.s{font-size:24px;color:#A7B5AA}
svg{width:380px;filter:drop-shadow(0 0 10px rgba(178,213,130,.5))}
</style></head><body><div class="t"><div class="k">Code Fauna · Linux · Git · DevOps</div><h1>Raven.sh</h1>
<p>Command your world._</p><div class="s">10 mundos · PT/EN · gratuito e open source</div></div>${corvo}</body></html>`;

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 } });
await pagina.setContent(og, { waitUntil: 'networkidle' });
await pagina.screenshot({ path: join(raiz, 'img/og.png') });
await pagina.setViewportSize({ width: 512, height: 512 });
await pagina.setContent(`<style>body{margin:0}svg{width:512px;height:512px;display:block}</style>${favicon}`);
await pagina.screenshot({ path: join(raiz, 'img/icone-512.png'), omitBackground: true });
await navegador.close();
console.log('img/og.png e img/icone-512.png gerados');

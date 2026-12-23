// Gera a marca a partir da arte em retículo: img/favicon.svg, img/icone-512.png e img/og.png (1200x630, compartilhamento).
// Uso: node ferramentas/gerar_imagens.mjs  (precisa do Playwright instalado e de img/fosforo/ pronta)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dados = (arq, tipo) => `data:${tipo};base64,${readFileSync(join(raiz, arq)).toString('base64')}`;
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 } });

// Ícone: a cabeça de Raven diante da lua, em 64 x 64 pontos
const png = await pagina.evaluate(async src => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#17211E'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#B2D582';
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.hypot(x - 34, y - 29) < 25) g.fillRect(x, y, 1, 1);
  g.drawImage(img, -145, 2);
  return c.toDataURL('image/png');
}, dados('img/fosforo/raven-p.webp', 'image/webp'));
const icone = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><clipPath id="c"><rect width="64" height="64" rx="12"/></clipPath><image width="64" height="64" clip-path="url(#c)" style="image-rendering:pixelated" href="${png}"/></svg>`;
writeFileSync(join(raiz, 'img/favicon.svg'), icone + '\n');

await pagina.setContent(`<style>
@font-face{font-family:VT323;src:url(${dados('fontes/vt323-latin-400-normal.woff2', 'font/woff2')})}
@font-face{font-family:Plex;src:url(${dados('fontes/ibm-plex-mono-latin-500-normal.woff2', 'font/woff2')})}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;color:#E4E9DC;font-family:Plex;image-rendering:pixelated;
background:linear-gradient(to right,rgba(11,16,15,.94) 25%,rgba(11,16,15,.1) 62%),url(${dados('img/fosforo/sala-0.webp', 'image/webp')}) 45% 45%/1920px auto}
.t{position:absolute;left:70px;top:120px}.k{color:#D8AE63;letter-spacing:.14em;font-size:20px;text-transform:uppercase}
h1{font:400 170px/.9 VT323;color:#B2D582;margin:14px 0 6px}p{font:400 52px/1 VT323;color:#D8AE63;margin:0 0 24px}.s{font-size:23px}
img{position:absolute;right:30px;bottom:-14px;transform:scaleX(-1)}
</style><div class="t"><div class="k">Code Fauna · Linux · Git · DevOps</div><h1>Raven.sh</h1><p>Command your world._</p><div class="s">10 mundos · PT/EN · gratuito e open source</div></div>
<img src="${dados('img/fosforo/raven.webp', 'image/webp')}" width="440" height="300">`);
await pagina.evaluate(() => document.fonts.ready);
await pagina.screenshot({ path: join(raiz, 'img/og.png') });
await pagina.setViewportSize({ width: 512, height: 512 });
await pagina.setContent(`<style>body{margin:0}svg{width:512px;height:512px;display:block}</style>${icone}`);
await pagina.screenshot({ path: join(raiz, 'img/icone-512.png'), omitBackground: true });
await navegador.close();
console.log('img/favicon.svg, img/icone-512.png e img/og.png gerados');

// Gera, a partir do conteúdo do jogo, o que os buscadores leem:
//  - o bloco de texto da ementa dentro de <main> do index.html (o jogo troca por si ao abrir) e o JSON-LD do curso;
//  - uma página por aula em aulas/<slug>/ (a ideia, o exemplo resolvido e os comandos), com link para jogar;
//  - o sitemap.xml.
// Também escreve no index.html a versão de cada arquivo do jogo (import map): o navegador guarda os módulos por alguns
// minutos, e um módulo antigo junto de um novo quebra a página logo depois de publicar.
// Rodar depois de mudar o conteúdo: node ferramentas/gerar_paginas.mjs
// No CI: node ferramentas/gerar_paginas.mjs --conferir (falha se algo gerado estiver desatualizado).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_BASE = 'https://yucavalcante.com/raven-sh/';
const conferir = process.argv.includes('--conferir');
const ler = p => JSON.parse(fs.readFileSync(path.join(RAIZ, p), 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// `código` entre crases vira <code>; o resto é escapado
const rico = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const dois = n => String(n).padStart(2, '0');

const mapa = ler('conteudo/mundos.json');
const texto = p => fs.readFileSync(path.join(RAIZ, p), 'utf8').replace(/\r\n/g, '\n');
const versao = p => createHash('sha256').update(texto(p)).digest('hex').slice(0, 8), CSS = `css/jogo.css?v=${versao('css/jogo.css')}`;
const missoes = mapa.mundos.map(m => ({ m, def: ler(`conteudo/missoes/${m.missoes[0]}.json`) }));
const saidas = new Map();

// ---------- bloco SEO do index.html ----------
const seo = [
  '<div class="envelope seo-ementa">',
  '<h1>Raven.sh: curso de Linux, Git e DevOps grátis, em forma de jogo</h1>',
  '<p>Um centro de computação antigo ficou anos desligado. Com a Raven, você religa cada console usando um terminal simulado no navegador: nada é instalado e nada toca o seu computador. São 10 mundos e um projeto final, do <code>pwd</code> ao estado desejado de um cluster.</p>',
  '<ol>',
  ...missoes.map(({ m, def }) => `<li><a href="aulas/${def.seo.slug}/">${m.final ? 'Projeto final' : `Console ${dois(m.numero)} · ${esc(m.nome.pt)}`}: ${esc(def.titulo.pt)}</a> (${esc(m.tema.pt)})</li>`),
  '</ol>',
  '<p>Para ir além há o turno da noite, o nível avançado: 14 chamados com log, serviço que não sobe, Git remoto, esteira, contêineres e cluster.</p>',
  '<p><a href="ementa/">Ementa completa</a> · <a href="/code-fauna/">Code Fauna</a></p>',
  '<noscript><p>O jogo precisa de JavaScript ligado. As aulas acima podem ser lidas sem ele.</p></noscript>',
  '</div>',
].join('\n');

const ld = {
  '@context': 'https://schema.org', '@type': 'Course',
  name: 'Raven.sh · Linux, Git e DevOps',
  description: 'Curso gratuito em forma de jogo: terminal Linux, arquivos e permissões, processos, scripts, Git, branches, integração contínua, versões, containers e operação, com um projeto final.',
  url: URL_BASE, inLanguage: ['pt-BR', 'en'], isAccessibleForFree: true, educationalLevel: 'Iniciante',
  provider: { '@type': 'Organization', name: 'Code Fauna', url: 'https://yucavalcante.com/code-fauna/' },
  license: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: 'PT8H' },
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'BRL', category: 'Free' },
  hasPart: missoes.map(({ def }) => ({ '@type': 'LearningResource', name: def.seo.titulo.pt, url: `${URL_BASE}aulas/${def.seo.slug}/` })),
};

let index = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
index = index.replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, `<!--seo-->\n${seo}\n<!--/seo-->`)
  .replace(/<!--ld-->[\s\S]*?<!--\/ld-->/, `<!--ld--><script type="application/ld+json">${JSON.stringify(ld)}</script><!--/ld-->`);
const modulos = ['js/jogo', 'js/jogo/lab'].flatMap(d => fs.readdirSync(path.join(RAIZ, d)).filter(f => f.endsWith('.js')).sort().map(f => `${d}/${f}`));
const importMap = JSON.stringify({ imports: Object.fromEntries(modulos.filter(m => m !== 'js/jogo/app.js').map(m => [`./${m}`, `./${m}?v=${versao(m)}`])) });
index = index.replace(/(<!--versoes-->)?<script type="module" src="js\/jogo\/app\.js[^"]*">|<!--versoes--><script type="importmap">[^<]*<\/script>\n<script type="module" src="[^"]*">/, `<!--versoes--><script type="importmap">${importMap}</script>\n<script type="module" src="js/jogo/app.js?v=${versao('js/jogo/app.js')}">`)
  .replace(/css\/jogo\.css\?v=\w+/, CSS).replace(/script-src 'self'( 'sha256-[^']*')?/, `script-src 'self' 'sha256-${createHash('sha256').update(importMap).digest('base64')}'`);
saidas.set('index.html', index);

// ---------- páginas de aula ----------
function pagina({ m, def }, i) {
  const l = def.licao;
  const ant = missoes[i - 1], prox = missoes[i + 1];
  const url = `${URL_BASE}aulas/${def.seo.slug}/`;
  const ldAula = { '@context': 'https://schema.org', '@type': 'LearningResource', name: def.seo.titulo.pt, description: def.seo.descricao.pt, url, inLanguage: 'pt-BR', isAccessibleForFree: true, learningResourceType: 'Lição interativa', isPartOf: { '@type': 'Course', name: 'Raven.sh · Linux, Git e DevOps', url: URL_BASE } };
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://*.goatcounter.com; connect-src 'self' https://*.goatcounter.com; object-src 'none'; base-uri 'self'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(def.seo.titulo.pt)} · Raven.sh</title>
<meta name="description" content="${esc(def.seo.descricao.pt)}">
<meta name="theme-color" content="#252D2C">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(def.seo.titulo.pt)}">
<meta property="og:description" content="${esc(def.seo.descricao.pt)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${URL_BASE}img/og.png">
<link rel="icon" href="../../img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../../css/fontes.css">
<link rel="stylesheet" href="../../${CSS}">
<script type="application/ld+json">${JSON.stringify(ldAula)}</script>
<script src="/code-fauna/js/medicao.js" defer></script>
</head>
<body class="pagina-aula">
<div class="crt-camada" aria-hidden="true"></div>
<header id="topo"><div class="envelope topo-linha">
<a class="voltar-cf" href="/code-fauna/" aria-label="Voltar para a Code Fauna"><span aria-hidden="true">&lt;</span><span class="vt" aria-hidden="true"> Code Fauna</span></a>
<a class="marca" href="../../" aria-label="Raven.sh"><span class="prompt" aria-hidden="true">&gt;_</span><span aria-hidden="true">Raven<b>.sh</b></span></a>
<nav class="menu" aria-label="Curso"><a href="../../">Jogar</a><a href="../../ementa/">Ementa</a></nav>
</div></header>
<main id="conteudo" class="envelope-estreito tela-simples">
<div class="vista-aula" aria-hidden="true" style="background-image:url(../../img/fosforo/sala-${m.final ? 11 : m.numero}.webp)"></div>
<p class="sobre">${m.final ? 'Projeto final' : `Console ${dois(m.numero)} · ${esc(m.nome.pt)}`} · Raven.sh</p>
<h1>${esc(def.seo.titulo.pt)}</h1>
<p class="lead">${esc(def.seo.descricao.pt)}</p>
<section class="janela"><div class="janela-barra" aria-hidden="true">missao.txt</div><div class="janela-corpo">
<h2>${esc(def.titulo.pt)}</h2>
${def.abertura.pt.split('\n\n').map(x => `<p>${rico(x)}</p>`).join('\n')}
</div></section>
<section class="janela"><div class="janela-barra" aria-hidden="true">a-ideia.txt</div><div class="janela-corpo">
<h2>A ideia</h2>
${l.ideia.pt.split('\n\n').map(x => `<p>${rico(x)}</p>`).join('\n')}
</div></section>
<section class="janela"><div class="janela-barra" aria-hidden="true">exemplo-resolvido.sh</div><div class="janela-corpo">
<h2>Exemplo resolvido</h2>
<pre class="codigo"><code>${esc(l.exemplo.pt)}</code></pre>${l.nota ? `\n<p class="small">${rico(l.nota.pt)}</p>` : ''}${l.real ? `\n<pre class="codigo"><code>${esc(l.real)}</code></pre>` : ''}
</div></section>
<section class="janela"><div class="janela-barra" aria-hidden="true">caderno.txt</div><div class="janela-corpo">
<h2>Comandos e ideias desta aula</h2>
<dl class="resumo">
${(def.conceitos || []).map(c => `<dt><b><code class="cod">${esc(c.termo)}</code></b></dt><dd>${rico(c.def.pt)}</dd>`).join('\n')}
</dl>
</div></section>
<p class="acoes"><a class="btn primario grande" href="../../#/licao/${def.id}">Jogar esta missão</a> <a class="btn alt" href="../../ementa/">Ver a ementa</a></p>
<nav class="aula-nav" aria-label="Outras aulas">${ant ? `<a href="../${ant.def.seo.slug}/">← ${esc(ant.def.titulo.pt)}</a>` : '<span></span>'}${prox ? `<a href="../${prox.def.seo.slug}/">${esc(prox.def.titulo.pt)} →</a>` : ''}</nav>
</main>
<footer class="rodape-jogo"><div class="envelope">
<p>Raven.sh faz parte da Code Fauna. Gratuito e open source; código sob AGPL-3.0, conteúdo sob CC BY-NC-SA 4.0.</p>
<p><a href="/code-fauna/privacidade/">Privacidade</a> · <a href="/code-fauna/termos/">Termos de uso</a> · <a href="https://github.com/YUCAVALCANTE/raven-sh">Código</a></p>
</div></footer>
</body>
</html>
`;
}
missoes.forEach((x, i) => saidas.set(`aulas/${x.def.seo.slug}/index.html`, pagina(x, i)));

// ---------- sitemap ----------
const urls = [URL_BASE, `${URL_BASE}ementa/`, ...missoes.map(({ def }) => `${URL_BASE}aulas/${def.seo.slug}/`)];
saidas.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);

// páginas de aula que sobraram de slugs antigos
const existentes = fs.existsSync(path.join(RAIZ, 'aulas')) ? fs.readdirSync(path.join(RAIZ, 'aulas')) : [];
const sobras = existentes.filter(d => !missoes.some(({ def }) => def.seo.slug === d));

let diferentes = [];
for (const [rel, txt] of saidas) {
  const alvo = path.join(RAIZ, rel);
  const atual = fs.existsSync(alvo) ? fs.readFileSync(alvo, 'utf8') : null;
  if (atual === txt) continue;
  diferentes.push(rel);
  if (!conferir) { fs.mkdirSync(path.dirname(alvo), { recursive: true }); fs.writeFileSync(alvo, txt); }
}
if (conferir) {
  if (diferentes.length || sobras.length) {
    console.error(`Páginas geradas desatualizadas: ${[...diferentes, ...sobras.map(s => `aulas/${s}/ (sobra)`)].join(', ')}\nRode: node ferramentas/gerar_paginas.mjs`);
    process.exit(1);
  }
  console.log(`ok: ${saidas.size} arquivos gerados estão em dia`);
} else {
  for (const s of sobras) fs.rmSync(path.join(RAIZ, 'aulas', s), { recursive: true });
  console.log(`gerados: ${diferentes.length ? diferentes.join(', ') : 'nada mudou'}`);
}

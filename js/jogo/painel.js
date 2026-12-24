// Raven.sh: os painéis de estado ao lado do terminal. Mostram o que mudou no laboratório:
// árvore de arquivos (com permissões), grafo do Git (com lista em texto), processos, serviço,
// containers e cluster. Redesenhados depois de cada comando.
import { L } from './i18n.js';
import { h, s } from './ui.js';
import { modoTexto } from './shell.js';

const HOME = '/home/raven';
const nomeDe = p => p.slice(p.lastIndexOf('/') + 1) || '/';

// ---------- árvore de arquivos ----------
function arvore(sh, raiz, { permissoes, vistos }) {
  const montar = dir => {
    const ul = h('ul', {});
    for (const p of sh.filhos(dir)) {
      const n = sh.fs.get(p);
      const ehDir = n.tipo === 'd';
      const exec = !ehDir && (n.modo & 0o100);
      const classes = [ehDir ? 'd' : exec ? 'x' : 'f', sh.cwd === p ? 'aqui' : '', vistos && !vistos.has(p) ? 'novo' : ''].filter(Boolean).join(' ');
      const git = ehDir && sh.repos.has(p);
      const li = h('li', {},
        permissoes ? h('span', { class: 'perm' }, (ehDir ? 'd' : '-') + modoTexto(n.modo)) : null,
        h('span', { class: classes, 'aria-current': sh.cwd === p ? 'location' : null }, nomeDe(p) + (ehDir ? '/' : '') + (exec ? '*' : '')),
        permissoes && n.dono !== 'raven' ? h('span', { class: 'perm' }, ` ${n.dono}${n.grupo && n.grupo !== n.dono ? ':' + n.grupo : ''}`) : null,
        git ? h('span', { class: 'perm' }, L(' (repositório Git)', ' (Git repository)')) : null,
        ehDir ? montar(p) : null);
      ul.append(li);
    }
    return ul;
  };
  const topo = montar(raiz);
  topo.className = 'arvore';
  const casa = sh.casa || HOME, rotulo = raiz === casa ? '~/' : raiz.startsWith(casa + '/') ? '~' + raiz.slice(casa.length) + '/' : raiz === '/' ? '/' : raiz + '/';
  return h('div', {}, h('p', { class: sh.cwd === raiz ? 'aqui' : 'd', style: 'margin:0' }, rotulo), topo);
}

// ---------- grafo do Git ----------
function grafo(snap) {
  const r = snap.repo;
  const lista = Object.entries(r.commits).sort((a, b) => a[1].n - b[1].n);
  if (!lista.length) return h('p', { class: 'small' }, L('Repositório criado, ainda sem commits.', 'Repository created, no commits yet.'));
  // cada commit fica na faixa da branch que o criou (main primeiro)
  const ordemBr = Object.keys(r.branches).sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : a.localeCompare(b)));
  const faixa = {};
  ordemBr.forEach((b, i) => {
    let x = r.branches[b];
    while (x && !(x in faixa)) { faixa[x] = i; x = r.commits[x].pais[0]; }
  });
  const nFaixas = Math.max(1, ...Object.values(faixa).map(f => f + 1));
  const dx = 26, dy = 30, x0 = 16, y0 = 18;
  const pos = {};
  lista.forEach(([hsh], i) => { pos[hsh] = [x0 + (faixa[hsh] ?? 0) * dx, y0 + (lista.length - 1 - i) * dy]; });
  const larg = x0 + nFaixas * dx + 224, alt = y0 * 2 + (lista.length - 1) * dy;
  const head = r.HEAD.startsWith('@') ? r.HEAD.slice(1) : r.branches[r.HEAD];
  const rotulos = {};
  for (const [b, hsh] of Object.entries(r.branches)) if (hsh) (rotulos[hsh] = rotulos[hsh] || []).push(b === r.HEAD ? `HEAD → ${b}` : b);
  for (const [t, hsh] of Object.entries(r.tags)) (rotulos[hsh] = rotulos[hsh] || []).push(`tag: ${t}`);
  const svg = s('svg', { class: 'grafo-git', viewBox: `0 0 ${larg} ${alt}`, 'aria-hidden': 'true' });
  svg.style.maxWidth = `${Math.round(larg * 1.15)}px`; // em painel largo a letra não cresce além da do resto
  for (const [hsh, c] of lista) for (const p of c.pais) {
    const [x1, y1] = pos[hsh], [x2, y2] = pos[p];
    svg.append(s('path', { class: 'aresta', d: x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}C${x1} ${y1 + dy * .6} ${x2} ${y2 - dy * .6} ${x2} ${y2}` }));
  }
  const tx = x0 + nFaixas * dx + 2;
  for (const [hsh, c] of lista) {
    const [x, y] = pos[hsh];
    svg.append(s('circle', { cx: x, cy: y, r: 7, class: hsh === head ? 'head' : null }));
    const msg = c.msg.length > 22 ? c.msg.slice(0, 21) + '…' : c.msg;
    const t = s('text', { x: tx, y: y + 4 }, `${hsh.slice(0, 7)} ${msg}`);
    svg.append(t);
    if (rotulos[hsh]) svg.append(s('text', { x: tx, y: y - 9, class: 'rot' }, rotulos[hsh].join(', ')));
  }
  // lista em texto, a mesma informação para leitor de tela e telas pequenas
  const ol = h('ol', { class: 'git-lista', reversed: true, 'aria-label': L('Commits, do mais novo ao mais antigo', 'Commits, newest first') },
    lista.slice().reverse().map(([hsh, c]) => h('li', {}, `${hsh.slice(0, 7)} ${c.msg}`, rotulos[hsh] ? ` (${rotulos[hsh].join(', ')})` : '', c.pais.length > 1 ? L(' · merge', ' · merge') : '')));
  return h('div', {}, svg, ol);
}

function estadoGit(snap) {
  const r = snap.repo, m = r.mudancas;
  const linhas = [];
  linhas.push(h('p', { class: 'git-estado' }, L('Branch atual: ', 'Current branch: '), h('b', {}, r.HEAD.startsWith('@') ? `(${r.HEAD.slice(1)})` : r.HEAD)));
  if (r.merge) linhas.push(h('p', { class: 'git-estado' }, h('b', {}, L('Juntando com conflito', 'Merging with a conflict')), ` · ${r.merge.outro || ''}`));
  const grupo = (rot, itens) => itens.length ? h('p', { class: 'git-estado' }, rot, ' ', h('b', {}, itens.join(', '))) : null;
  linhas.push(grupo(L('Preparado (vai no próximo commit):', 'Staged (goes in the next commit):'), m.prep.map(([, p]) => p)));
  linhas.push(grupo(L('Mudou e não foi preparado:', 'Changed, not staged:'), m.naoPrep.map(([, p]) => p)));
  linhas.push(grupo(L('Novo, fora do Git:', 'New, untracked:'), m.novos));
  if (!m.prep.length && !m.naoPrep.length && !m.novos.length && !r.merge) linhas.push(h('p', { class: 'git-estado small' }, L('Tudo registrado: nada mudou desde o último commit.', 'All recorded: nothing changed since the last commit.')));
  return linhas;
}

// ---------- processos, serviço, containers, cluster ----------
function processos(snap) {
  return h('table', { class: 'tab-proc' },
    h('caption', { class: 'visualmente-oculto' }, L('Processos em execução', 'Running processes')),
    h('thead', {}, h('tr', {}, ['PID', L('usuário', 'user'), 'CPU', L('comando', 'command')].map(t => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, snap.procs.map(p => h('tr', {}, h('td', {}, String(p.pid)), h('td', {}, p.usuario),
      h('td', {}, `${p.cpu}%`, h('span', { class: 'cpu', style: `width:${Math.min(40, p.cpu / 2.5)}px`, 'aria-hidden': 'true' })), h('td', {}, p.cmd)))));
}
function servico(snap) {
  const sv = snap.servico;
  const falha = sv.versao && (sv.quebradas || {})[sv.versao];
  return h('div', {},
    h('p', { class: `servico-luz ${!sv.versao ? '' : falha ? 'falha' : 'ok'}` }, `${sv.nome || 'app'} · `,
      sv.versao ? `${L('versão', 'version')} ${sv.versao} · ${falha ? L('com falha', 'failing') : L('saudável', 'healthy')}` : L('ainda não entregue', 'not delivered yet')),
    sv.historico?.filter(Boolean).length ? h('p', { class: 'small' }, L('Antes: ', 'Before: '), sv.historico.filter(Boolean).join(' → ')) : null);
}
function containers(snap) {
  const D = snap.docker;
  return h('div', {},
    h('p', { class: 'small', style: 'margin:0' }, L('Imagens (receitas prontas):', 'Images (built recipes):')),
    D.imagens.length ? h('ul', { class: 'caixinhas' }, D.imagens.map(i => h('li', {}, i.tag))) : h('p', { class: 'small' }, '—'),
    h('p', { class: 'small', style: 'margin:6px 0 0' }, L('Containers (imagens rodando):', 'Containers (running images):')),
    D.containers.length ? h('ul', { class: 'caixinhas' }, D.containers.map(c => h('li', { class: c.estado === 'running' ? '' : 'parado' },
      `${c.nome} · ${c.estado === 'running' ? L('rodando', 'running') : L('parado', 'stopped')}${c.volume ? ` · vol ${c.volume.nome}` : ''}`))) : h('p', { class: 'small' }, '—'),
    Object.keys(D.volumes).length ? h('p', { class: 'small', style: 'margin:6px 0 0' }, L('Volumes: ', 'Volumes: '), Object.entries(D.volumes).map(([n, v]) => `${n} (${v.length} ${L('registros', 'records')})`).join(', ')) : null);
}
function cluster(snap) {
  const ds = Object.values(snap.k8s.deployments);
  if (!ds.length) return h('p', { class: 'small' }, L('Nada aplicado no cluster ainda.', 'Nothing applied to the cluster yet.'));
  return h('div', {}, ds.map(d => h('div', {},
    h('p', { style: 'margin:4px 0 0' }, h('b', {}, d.nome), ` · ${d.pods.length}/${d.replicas} ${L('réplicas', 'replicas')} · ${d.imagem}`),
    h('ul', { class: 'caixinhas' }, d.pods.map(p => h('li', {}, p.nome))))));
}

// ---------- turno da noite: o laboratório completo ----------
const luz = (cls, ...t) => h('li', { class: `luz ${cls}` }, ...t);
const nada = t => h('p', { class: 'small' }, t);
function doTurno(snap, tem, quais) {
  const out = [], add = (t, c) => out.push([t, c]);
  if (tem('servicos') && snap.unidades?.length) add(L('Serviços', 'Services'), h('ul', { class: 'luzes' }, snap.unidades.map(u => luz(u.estado === 'active' ? 'ok' : u.estado === 'failed' ? 'falha' : 'off', u.nome.replace(/\.service$/, ''), ' · ', `${u.estado} (${u.sub})`))));
  if (quais?.includes('discos') && snap.discos) add(L('Discos', 'Disks'), h('ul', { class: 'luzes' }, snap.discos.map(d => luz(d.pct >= 95 ? 'falha' : d.pct >= 80 ? 'espera' : 'ok', `${d.ponto} · ${d.pct}% · ${d.txt}`, h('span', { class: 'medidor', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, d.pct)}%` }))))));
  if (tem('processos') && quais?.includes('processos')) add(L('Processos', 'Processes'), snap.procs.length ? h('ul', { class: 'luzes' }, snap.procs.map(p => luz('ok', `${p.pid} ${p.usuario} ${p.cmd}`, p.porta ? ` · :${p.porta}` : ''))) : nada('—'));
  if (tem('containers') && snap.docker && (quais || snap.docker.conts.length || snap.docker.imagens.length)) {
    const D = snap.docker; add(L('Contêineres', 'Containers'), [nada(L('Imagens: ', 'Images: ') + (D.imagens.join(', ') || '—')), D.conts.length ? h('ul', { class: 'luzes' }, D.conts.map(c => luz(c.estado === 'running' ? 'ok' : c.codigo ? 'falha' : 'off', `${c.nome} · ${c.imagem} · ${c.estado === 'running' ? L('rodando', 'running') : L(`parou (${c.codigo})`, `exited (${c.codigo})`)}`, c.portas ? ` · ${c.portas}` : ''))) : nada(L('nenhum contêiner', 'no containers')),
      D.redes.length ? nada(L('Redes: ', 'Networks: ') + D.redes.join(', ')) : null, D.volumes.length ? nada('Volumes: ' + D.volumes.join(', ')) : null]);
  }
  if (tem('cluster') && snap.cluster) {
    const K = snap.cluster; add('Cluster', !K.deploys.length && !K.pods.length ? nada(L('Nada aplicado no cluster ainda.', 'Nothing applied to the cluster yet.')) : [K.deploys.map(d => h('p', { class: 'git-estado' }, h('b', {}, d.nome), ` · ${d.prontos}/${d.quer} · ${d.imagem}`)),
      h('ul', { class: 'luzes' }, K.pods.map(p => luz(p.pronto ? 'ok' : /Err|Crash|BackOff/.test(p.estado) ? 'falha' : 'espera', `${p.nome} · ${p.estado}`, p.reinicios ? L(` · ${p.reinicios} ${p.reinicios === 1 ? 'reinício' : 'reinícios'}`, ` · ${p.reinicios} ${p.reinicios === 1 ? 'restart' : 'restarts'}`) : ''))),
      K.servicos.map(s => nada(`service ${s.nome}:${s.porta} → ${s.pontas} pod${s.pontas === 1 ? '' : 's'}`))]);
  }
  if (tem('esteira') && snap.esteira) {
    const S = snap.esteira; add(L('Esteira', 'Pipeline'), [S.runs.length ? h('ul', { class: 'luzes' }, S.runs.map(r => luz(r.estado === 'success' ? 'ok' : r.estado === 'failure' ? 'falha' : 'espera', `${r.ramo} · ${r.titulo}`, r.jobs.length ? h('span', { class: 'small' }, ' ', r.jobs.map(j => `${{ success: '✓', failure: 'X', skipped: '-', andando: '*' }[j.concl]} ${j.nome}`).join(' · ')) : null))) : nada(L('nenhuma execução ainda', 'no runs yet')),
      S.prs.length ? h('ul', { class: 'luzes' }, S.prs.map(p => luz(p.estado === 'MERGED' ? 'ok' : p.estado === 'OPEN' ? 'espera' : 'off', `#${p.n} ${p.titulo} · ${{ OPEN: L('aberto', 'open'), MERGED: L('juntado', 'merged'), CLOSED: L('fechado', 'closed') }[p.estado]}`))) : null]);
  }
  return out;
}

// ---------- montagem ----------
// quais: lista de painéis da etapa ('arquivos', 'permissoes', 'git', 'processos', 'servico', 'containers', 'cluster').
// Sem lista, mostra o que existir no laboratório.
export function criarPainel(sh, { quais = null, raiz: raizPedida = null } = {}) {
  const acharRaiz = () => { const r = raizPedida || sh.casa || HOME, abs = sh.caminho ? sh.caminho(r) : r; return sh.fs.has(abs) ? abs : sh.casa || HOME; };
  const blocosEl = h('div', { class: 'painel-blocos' });
  const el = h('aside', { class: 'painel', 'aria-label': L('Estado do laboratório', 'Lab state') }, blocosEl);
  let vistos = null;
  function bloco(titulo, corpo) { return h('section', { class: 'painel-bloco' }, h('h2', {}, titulo), h('div', { class: 'painel-corpo' }, corpo)); }
  function desenhar() { requestAnimationFrame(() => { rolaveis.unobserve(blocosEl); rolaveis.observe(blocosEl); }); // o tamanho de fora pode não mudar: mede de novo
    const snap = sh.instantaneo();
    const tem = k => quais ? quais.includes(k) : true;
    const blocos = [];
    if (tem('arquivos') || tem('permissoes')) blocos.push(bloco(L('Arquivos', 'Files'), arvore(sh, acharRaiz(), { permissoes: quais?.includes('permissoes'), vistos })));
    if (snap.repo && (tem('git') || !quais)) blocos.push(bloco(L('Histórico (Git)', 'History (Git)'), [...estadoGit(snap), grafo(snap)]));
    if (snap.lab) { doTurno(snap, tem, quais).forEach(([t, c]) => blocos.push(bloco(t, c))); blocosEl.replaceChildren(...blocos); vistos = new Set(sh.fs.keys()); return; }
    if (snap.procs.length && tem('processos')) blocos.push(bloco(L('Processos', 'Processes'), processos(snap)));
    if (snap.servico && tem('servico')) blocos.push(bloco(L('Serviço', 'Service'), servico(snap)));
    if (tem('containers') && (snap.docker.imagens.length || snap.docker.containers.length || quais)) blocos.push(bloco('Containers', containers(snap)));
    if (tem('cluster') && (Object.keys(snap.k8s.deployments).length || quais)) blocos.push(bloco(L('Cluster', 'Cluster'), cluster(snap)));
    blocosEl.replaceChildren(...blocos);
    vistos = new Set(sh.fs.keys());
  }
  // bloco que não coube e rola precisa ser alcançado pelo teclado
  const rolaveis = new ResizeObserver(() => blocosEl.querySelectorAll('.painel-corpo').forEach(c => { if (c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1) { c.tabIndex = 0; c.setAttribute('role', 'group'); c.setAttribute('aria-label', c.previousElementSibling.textContent); } else { c.removeAttribute('tabindex'); c.removeAttribute('role'); c.removeAttribute('aria-label'); } }));
  rolaveis.observe(blocosEl);
  desenhar();
  return { el, desenhar, trocarShell: novo => { sh = novo; vistos = null; desenhar(); } };
}

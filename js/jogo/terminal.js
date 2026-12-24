// Raven.sh: o terminal na tela. Mostra a saída do laboratório (shell.js), guarda o histórico (↑ ↓),
// completa nomes com Tab, abre o editor quando a pessoa digita nano, e explica cada erro do terminal.
// Nada do que se digita sai do navegador.
import { L, getLang } from './i18n.js';
import { h, limpar, anunciar, rico } from './ui.js';
import { normalizar } from './shell.js';
import { explicarErro } from './logica.js';
import { som } from './som.js';

const COMANDOS = ['pwd', 'ls', 'cd', 'tree', 'cat', 'head', 'tail', 'wc', 'grep', 'echo', 'touch', 'mkdir', 'mv', 'cp', 'rm', 'rmdir', 'chmod',
  'whoami', 'id', 'sudo', 'ps', 'top', 'kill', 'sh', 'bash', 'git', 'ci', 'deploy', 'status', 'rollback', 'docker', 'kubectl', 'nano', 'clear', 'history', 'help', 'reset-lab'];
const SUB = { git: ['init', 'status', 'add', 'commit', 'log', 'diff', 'branch', 'switch', 'merge', 'restore', 'tag'], ci: ['test', 'run'], docker: ['build', 'images', 'run', 'ps', 'exec', 'stop', 'start', 'rm', 'volume'], kubectl: ['apply', 'get', 'delete'] };

const SUB_LAB = { git: ['init', 'clone', 'status', 'add', 'commit', 'log', 'show', 'diff', 'branch', 'switch', 'merge', 'restore', 'reset', 'revert', 'stash', 'rm', 'tag', 'remote', 'fetch', 'pull', 'push', 'blame', 'check-ignore'], docker: ['build', 'images', 'run', 'ps', 'logs', 'exec', 'stop', 'start', 'rm', 'rmi', 'network', 'volume', 'inspect', 'compose', 'push', 'tag'],
  kubectl: ['apply', 'get', 'describe', 'logs', 'exec', 'diff', 'delete', 'rollout', 'scale', 'set', 'port-forward', 'wait', 'annotate', 'explain', 'create'], systemctl: ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'cat', 'is-active', 'daemon-reload', 'reset-failed', 'list-units'], gh: ['run', 'pr'] };
const comandosDe = sh => sh.copia ? Object.keys(sh.comandos).filter(c => !c.startsWith('forja-') && /^[a-z]/.test(c)).sort() : COMANDOS;

export function caminhoCurto(sh) {
  const c = sh.cwd;
  if (sh.copia) return c === sh.casa ? '~' : c.startsWith(sh.casa + '/') ? '~' + c.slice(sh.casa.length) : c;
  return c === '/home/raven' ? '~' : c.startsWith('/home/raven/') ? '~' + c.slice(11) : c;
}
export const prompt = sh => sh.pergunta && sh.copia ? '…' : sh.caixa ? (sh.usuario === 'root' ? `${caminhoCurto(sh)} #` : `${caminhoCurto(sh)} $`) : `${sh.usuario}@${sh.copia ? sh.host : 'centro'}:${caminhoCurto(sh)}${sh.copia && sh.usuario === 'root' ? '#' : '$'}`;

// sh: o laboratório; aoRodar(linha, resultado) é chamado depois de cada comando e de cada arquivo salvo no editor.
export function criarTerminal(sh, { aoRodar = () => {}, avisar = null, titulo = 'tty1', id = 'term' } = {}) {
  const saida = h('div', { class: 'term-saida', role: 'log', 'aria-live': 'polite', 'aria-label': L('Saída do terminal', 'Terminal output'), tabindex: '0' });
  const rotulo = h('label', { for: `${id}-entrada` }, prompt(sh));
  const entrada = h('input', { id: `${id}-entrada`, type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send', placeholder: L('digite um comando', 'type a command'),
    'aria-describedby': `${id}-dica` });
  const form = h('form', { class: 'term-form', onsubmit: e => { e.preventDefault(); executar(entrada.value); } },
    rotulo, entrada, h('button', { class: 'term-enviar', type: 'submit', 'aria-label': L('Executar comando', 'Run command') }, '⏎'));
  let pos = -1, rascunho = '', pendente = '';

  const inserir = txt => { entrada.value += txt; entrada.focus(); };
  const teclas = h('div', { class: 'atalhos', role: 'group', 'aria-label': L('Teclas de ajuda', 'Helper keys') },
    h('button', { type: 'button', onclick: () => { completar(); entrada.focus(); } }, 'Tab'),
    h('button', { type: 'button', 'aria-label': L('Comando anterior', 'Previous command'), onclick: () => { voltarHistorico(1); entrada.focus(); } }, '↑'),
    ...['~', '/', '-', '|', '>', '"'].map(c => h('button', { type: 'button', 'aria-label': L(`Digitar ${c}`, `Type ${c}`), onclick: () => inserir(c) }, c)));

  const dica = h('p', { class: 'visualmente-oculto', id: `${id}-dica` },
    L('Digite um comando e aperte Enter. Setas para cima e para baixo trazem comandos anteriores; Tab completa nomes.', 'Type a command and press Enter. Up and down arrows bring back earlier commands; Tab completes names.'));

  const el = h('section', { class: 'term', 'aria-label': L('Terminal do laboratório', 'Lab terminal') },
    h('div', { class: 'term-barra' }, h('span', { 'aria-hidden': 'true' }, `● ${titulo}`), h('span', { class: 'espaco' }),
      h('span', {}, L('laboratório isolado', 'isolated lab'))),
    saida, form, teclas, dica);

  function linha(classe, texto) {
    const p = h('p', { class: `term-linha ${classe}` }, classe === 'explica' ? rico(texto) : texto); // a explicação traz comando entre crases
    saida.append(p);
    return p;
  }
  function mostrar(res, calado = false) {
    let explicou = calado;
    for (const l of res.linhas) {
      if (l.t === 'limpar') { limpar(saida); continue; }
      linha(l.t, l.s);
      if (l.t === 'err' && !explicou) {
        const ex = explicarErro(l.s);
        if (ex) { linha('explica', (getLang() === 'en' ? ex.en : ex.pt)); explicou = true; }
      }
    }
    saida.scrollTop = saida.scrollHeight;
  }

  function executar(texto) {
    let cmd = String(texto || '');
    if (!pendente) cmd = cmd.trim();
    entrada.value = '';
    pos = -1;
    cmd.split('\n').forEach((l, i) => linha('cmd', '').append(h('span', { class: 'p' }, (i || pendente ? '>' : prompt(sh)) + ' '), l));
    if (!cmd && !pendente && !sh.pergunta) return;
    if (sh.incompleto && !sh.pergunta) { // for sem done, aspas abertas, <<FIM: espera o resto
      cmd = pendente ? pendente + '\n' + cmd : cmd; pendente = '';
      if (sh.incompleto(cmd)) { pendente = cmd; rotulo.textContent = '>'; saida.scrollTop = saida.scrollHeight; return; }
    }
    const res = sh.rodar(cmd);
    const aviso = avisar?.(cmd, res);
    mostrar(res, !!aviso);
    if (aviso) { linha('explica', aviso); saida.scrollTop = saida.scrollHeight; }
    rotulo.textContent = prompt(sh);
    som(res.codigo === 0 ? 'tecla' : 'erro');
    if (res.editor) abrirEditor(res.editor);
    aoRodar(cmd, res);
    return res;
  }

  function voltarHistorico(passo) {
    const hist = sh.historico;
    if (!hist.length) return;
    if (pos === -1) rascunho = entrada.value;
    pos = Math.max(-1, Math.min(hist.length - 1, pos + passo));
    entrada.value = pos === -1 ? rascunho : hist[hist.length - 1 - pos];
    requestAnimationFrame(() => entrada.setSelectionRange(entrada.value.length, entrada.value.length));
  }

  // Completa o comando (primeira palavra), o subcomando do git/docker/ci/kubectl, ou o nome de arquivo/pasta.
  function completar() {
    const v = entrada.value;
    const palavras = v.split(/\s+/);
    const ultima = palavras[palavras.length - 1];
    let opcoes;
    const subs = sh.copia ? SUB_LAB : SUB;
    if (palavras.length === 1) opcoes = comandosDe(sh).filter(c => c.startsWith(ultima));
    else if (palavras.length === 2 && subs[palavras[0]]) opcoes = subs[palavras[0]].filter(c => c.startsWith(ultima));
    else {
      const barra = ultima.lastIndexOf('/');
      const dirTxt = barra >= 0 ? ultima.slice(0, barra + 1) : '';
      const inicio = ultima.slice(barra + 1);
      const dir = sh.copia ? sh.caminho(dirTxt || '.') : normalizar(dirTxt || '.', sh.cwd);
      opcoes = sh.filhos(dir, inicio.startsWith('.')).map(p => {
        const n = p.slice(p.lastIndexOf('/') + 1);
        return dirTxt + n + (sh.fs.get(p).tipo === 'd' ? '/' : '');
      }).filter(n => n.slice(dirTxt.length).startsWith(inicio));
    }
    if (!opcoes.length) { som('erro'); return; }
    if (opcoes.length === 1) {
      palavras[palavras.length - 1] = opcoes[0] + (opcoes[0].endsWith('/') ? '' : ' ');
      entrada.value = palavras.join(' ');
      return;
    }
    // prefixo comum, e a lista de opções na saída
    let pref = opcoes[0];
    for (const o of opcoes) while (!o.startsWith(pref)) pref = pref.slice(0, -1);
    if (pref.length > ultima.length) { palavras[palavras.length - 1] = pref; entrada.value = palavras.join(' '); }
    linha('out', opcoes.join('   '));
    saida.scrollTop = saida.scrollHeight;
  }

  entrada.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') { e.preventDefault(); voltarHistorico(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); voltarHistorico(-1); }
    else if (e.key === 'Tab' && entrada.value.trim()) { e.preventDefault(); completar(); }
    else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); limpar(saida); }
    else if (e.key === 'c' && e.ctrlKey && sh.copia && entrada.selectionStart === entrada.selectionEnd) { e.preventDefault(); linha('cmd', '').append(h('span', { class: 'p' }, (pendente ? '>' : prompt(sh)) + ' '), entrada.value + '^C'); pendente = ''; sh.pergunta = null; entrada.value = ''; rotulo.textContent = prompt(sh); }
  });
  // colar várias linhas: vão todas para o laboratório, como num terminal de verdade
  entrada.addEventListener('paste', e => {
    const t = (e.clipboardData?.getData('text/plain') || '').replace(/\r/g, '');
    if (!sh.incompleto || !/\n./.test(t.trimEnd())) return;
    e.preventDefault(); executar(entrada.value + t.replace(/\n+$/, ''));
  });

  // ---------- editor (o "nano" do laboratório) ----------
  function abrirEditor(abs) {
    const no = sh.fs.get(abs);
    const casa = (sh.casa || '/home/raven') + '/', nomeArq = abs.startsWith(casa) ? '~/' + abs.slice(casa.length) : abs;
    const area = h('textarea', { class: 'editor-area', spellcheck: 'false', autocapitalize: 'off', 'aria-label': L(`Conteúdo de ${nomeArq}`, `Contents of ${nomeArq}`) });
    area.value = no?.conteudo ?? '';
    const aviso = h('p', { class: 'small', role: 'status' });
    const fechar = (salvou) => {
      dlg.close(); dlg.remove();
      linha('info', salvou ? `[ wrote ${nomeArq} ]` : `[ closed ${nomeArq} without saving ]`);
      saida.scrollTop = saida.scrollHeight;
      entrada.focus();
      if (salvou) aoRodar(`# editou ${nomeArq}`, { linhas: [], codigo: 0, editou: abs });
    };
    const salvar = () => {
      const atual = sh.fs.get(abs);
      if (atual && !sh.pode(atual, 'w')) { aviso.textContent = `${nomeArq}: Permission denied`; som('erro'); return; }
      sh.escrever(abs, area.value.endsWith('\n') || !area.value ? area.value : area.value + '\n');
      som('ok');
      fechar(true);
    };
    const dlg = h('dialog', { class: 'editor-dlg', 'aria-labelledby': `${id}-ed-t` },
      h('div', { class: 'editor-cab' }, h('h2', { id: `${id}-ed-t`, style: 'font:inherit' }, `nano · ${nomeArq}`), h('span', {}, no ? '' : L('arquivo novo', 'new file'))),
      area, aviso,
      h('div', { class: 'editor-pe' },
        h('span', { class: 'editor-dica' }, L('Ctrl+S salva · Esc fecha', 'Ctrl+S saves · Esc closes')),
        h('button', { class: 'btn alt mini', type: 'button', onclick: () => fechar(false) }, L('Fechar sem salvar', 'Close without saving')),
        h('button', { class: 'btn primario mini', type: 'button', onclick: salvar }, L('Salvar', 'Save'))));
    dlg.addEventListener('cancel', e => { e.preventDefault(); fechar(false); });
    area.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'o')) { e.preventDefault(); salvar(); }
      if (e.ctrlKey && e.key === 'x') { e.preventDefault(); salvar(); }
    });
    document.body.append(dlg);
    dlg.showModal();
    area.focus();
    anunciar(L(`Editor aberto: ${nomeArq}`, `Editor open: ${nomeArq}`));
  }

  return {
    el,
    focar: () => entrada.focus({ preventScroll: true }),
    executar,
    mostrar,
    info: txt => { linha('info', txt); saida.scrollTop = saida.scrollHeight; },
    atualizarPrompt: () => { rotulo.textContent = prompt(sh); },
    limpar: () => limpar(saida),
    explicar: txt => { linha('explica', txt); saida.scrollTop = saida.scrollHeight; },
    trocarShell: novo => { sh = novo; pendente = ''; rotulo.textContent = prompt(sh); },
  };
}

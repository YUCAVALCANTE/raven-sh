// Raven.sh: conquistas. Celebram competências que o próprio jogo consegue observar
// (religar consoles, prever saídas, transferir sem ajuda, revisar, praticar no terminal).
// Não liberam nada e não substituem os critérios de conclusão.
import { tx, L } from './i18n.js';
import { h, s } from './ui.js';
import { nivel } from './logica.js';

const doAto = (n, icone, nome, desc) => ({
  id: `ato-${n}`, icone, nome, desc,
  medir: (C, st) => {
    const ids = C.mundos.filter(m => m.ato === n).flatMap(m => m.missoes);
    return { feitos: ids.filter(id => st.missoes[id]?.concluida).length, total: ids.length };
  },
});

export const CONQUISTAS = [
  {
    id: 'boot', icone: 'M4 5h16v11H4zM9 20h6M12 16v4M7 9l3 2-3 2M12 13h4',
    nome: { pt: 'Primeiro boot', en: 'First boot' },
    desc: { pt: 'Religou o primeiro console do centro.', en: 'Brought the centre\'s first console back online.' },
    medir: (C, st) => ({ feitos: st.missoes[C.ordem[0]]?.concluida ? 1 : 0, total: 1 }),
  },
  doAto(1, 'M3 7h7l2 2h9v10H3zM7 13h10',
    { pt: 'Reativação', en: 'Reactivation' }, { pt: 'Concluiu o Ato I: terminal e arquivos.', en: 'Completed Act I: terminal and files.' }),
  doAto(2, 'M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    { pt: 'Automação', en: 'Automation' }, { pt: 'Concluiu o Ato II: processos e scripts.', en: 'Completed Act II: processes and scripts.' }),
  doAto(3, 'M6 3v12M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9c0 6-12 3-12 6',
    { pt: 'Colaboração', en: 'Collaboration' }, { pt: 'Concluiu o Ato III: histórico e branches.', en: 'Completed Act III: history and branches.' }),
  doAto(4, 'M3 13l4-4 4 4 4-8 6 10M3 20h18',
    { pt: 'Entrega', en: 'Delivery' }, { pt: 'Concluiu o Ato IV: build, release, containers e operação.', en: 'Completed Act IV: build, release, containers and operations.' }),
  {
    id: 'oraculo', icone: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    nome: { pt: 'Olho de corvo', en: 'Raven\'s eye' },
    desc: { pt: 'Acertou 6 previsões do que o terminal ia mostrar.', en: 'Got 6 predictions of what the terminal would show right.' },
    medir: (C, st) => {
      const certas = Object.values(st.missoes).reduce((n, r) => n + Object.values(r.previsoes || {}).filter(v => v === true).length, 0);
      return { feitos: Math.min(certas, 6), total: 6 };
    },
  },
  {
    id: 'autonomia', icone: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z',
    nome: { pt: 'Por conta própria', en: 'On your own' },
    desc: { pt: 'Resolveu 3 transferências sem abrir nenhuma pista.', en: 'Solved 3 transfer tasks without opening any hint.' },
    medir: (C, st) => ({ feitos: Math.min(Object.values(st.missoes).filter(r => r.transf && !r.transf.pista && !r.transf.demo).length, 3), total: 3 }),
  },
  {
    id: 'teclado', icone: 'M3 7h18v10H3zM6 10h1M9 10h1M12 10h1M15 10h1M18 10h0M7 14h10',
    nome: { pt: 'Mão no teclado', en: 'Hands on the keyboard' },
    desc: { pt: 'Digitou 150 comandos no laboratório.', en: 'Typed 150 commands in the lab.' },
    medir: (C, st) => ({ feitos: Math.min(st.comandos || 0, 150), total: 150 }),
  },
  {
    id: 'memoria', icone: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4M12 8v4l3 2',
    nome: { pt: 'Memória de fósforo', en: 'Phosphor memory' },
    desc: { pt: 'Fez a revisão em 3 dias diferentes.', en: 'Did the review on 3 different days.' },
    medir: (C, st) => ({ feitos: Math.min((st.revisoes || []).length, 3), total: 3 }),
  },
  {
    id: 'mestre', icone: 'M5 21h14M7 17h10l1-9-4 3-2-6-2 6-4-3z',
    nome: { pt: 'Sem rede de segurança', en: 'No safety net' },
    desc: { pt: 'Chegou ao nível Transferir em 5 missões.', en: 'Reached the Transfer level in 5 missions.' },
    medir: (C, st) => ({ feitos: Math.min(Object.entries(st.missoes).filter(([id, r]) => C.missoes[id] && nivel(r, C.missoes[id].etapas.length) === 3).length, 5), total: 5 }),
  },
];

export function calcularConquistas(C, st) {
  return CONQUISTAS.map(c => {
    const { feitos, total } = c.medir(C, st);
    return { ...c, feitos, total, ganha: total > 0 && feitos >= total };
  });
}

export function seloSVG(c) {
  return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: c.icone, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
}

export function secaoConquistas(C, st) {
  const lista = calcularConquistas(C, st);
  const n = lista.filter(c => c.ganha).length;
  // Um painel de rack com uma lâmpada por conquista: acesa quando conquistada.
  return h('section', { class: 'vitrine rack', 'aria-labelledby': 'conq-t' },
    h('h2', { class: 'conquistas-tit', id: 'conq-t' }, L(`Painel de conquistas · ${n} de ${lista.length} acesas`, `Achievement panel · ${n} of ${lista.length} lit`)),
    h('ul', { class: 'conquistas' }, lista.map(c => h('li', { class: `conquista${c.ganha ? ' ganha' : ''}` },
      h('span', { class: 'lampada' }, seloSVG(c)),
      h('b', {}, tx(c.nome)), h('span', {}, tx(c.desc)),
      h('span', { class: 'conq-prog' }, c.ganha ? L('acesa', 'lit') : `${c.feitos}/${c.total}`)))));
}

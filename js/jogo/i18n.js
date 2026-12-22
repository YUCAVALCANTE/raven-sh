// Raven.sh: idioma do jogo. Os textos do conteúdo vêm como {pt, en}; tx() escolhe o certo.
// Os textos fixos da interface ficam perto de onde são usados, com L(pt, en).
let lang = 'pt';
export const getLang = () => lang;
export function setLang(l) { lang = l === 'en' ? 'en' : 'pt'; document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR'; }
export const tx = o => o == null ? '' : typeof o === 'string' ? o : (o[lang] ?? o.pt ?? '');
export const L = (pt, en) => lang === 'en' ? en : pt;

const T = {
  pt: { titulo: 'Raven.sh · Jogar', voltarMapa: 'Voltar ao mapa', ajustes: 'Ajustes', fechar: 'Fechar', seguir: 'Seguir', ok: 'Certo!', nao: 'Ainda não', dados: 'Dados', script: 'Script', erroCarregar: 'Não deu para carregar o jogo. Confira a conexão e atualize a página.' },
  en: { titulo: 'Raven.sh · Play', voltarMapa: 'Back to the map', ajustes: 'Settings', fechar: 'Close', seguir: 'Continue', ok: 'Right!', nao: 'Not yet', dados: 'Data', script: 'Script', erroCarregar: 'Could not load the game. Check your connection and reload the page.' },
};
export function t(chave, vars = {}) {
  const s = T[lang][chave] ?? T.pt[chave] ?? chave;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
export const chavesTextos = () => [Object.keys(T.pt), Object.keys(T.en)];

// Raven.sh: métricas anônimas e opcionais, para saber em que etapa as pessoas param e que erro mais confunde.
// O mesmo modelo dos outros jogos (tabela eventos do Supabase da Code Fauna, coluna jogo = 'sh'):
//  - nenhum nome, e-mail, conta, IP guardado ou identificador fixo; nada de cookies; nenhum comando digitado;
//  - nada sai com Do Not Track ou Global Privacy Control ligados, nem com o ajuste "Métricas anônimas" desligado;
//  - ninguém lê a tabela pela API: os números só saem agregados.
import * as E from './estado.js';
import { getLang } from './i18n.js';

const URL_SB = 'https://mssudkzjvzbbdnlwnxso.supabase.co';
const CHAVE = 'sb_publishable_PSiSjHw3-xnuczAaKUvrOg_B0oe5wuR';
const corta = (s, n) => s == null ? undefined : String(s).slice(0, n);

export function metricasPermitidas() {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return false;
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
  return E.estado().ajustes.metricas !== false;
}

let fila = [], timer = null;
// tipo: inicio | licao_inicio | licao_fim | resposta | treino | erro (os mesmos da tabela)
// licao = id da missão; exercicio = "<missão>.<etapa>" (T = transferência); detalhe = motivo do erro, nunca o comando digitado
export function ev(tipo, dados = {}) {
  if (!metricasPermitidas()) return;
  // contagem de visitas da Code Fauna (GoatCounter): só os passos da jornada, com o id da missão
  if (/^(licao_inicio|licao_fim|desafio_ok)$/.test(tipo)) globalThis.CodeFaunaMedicao?.evento('raven-sh', tipo, dados.licao);
  fila.push({ jogo: 'sh', tipo, idioma: getLang() === 'en' ? 'en' : 'pt',
    licao: corta(dados.licao, 20), exercicio: corta(dados.exercicio, 20), acertou: dados.acertou, detalhe: corta(dados.detalhe, 300) });
  clearTimeout(timer);
  timer = setTimeout(enviar, 4000);
}

function enviar() {
  if (!fila.length) return;
  const corpo = JSON.stringify(fila.splice(0, 50));
  try {
    fetch(`${URL_SB}/rest/v1/eventos`, { method: 'POST', keepalive: true, headers: { apikey: CHAVE, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: corpo }).catch(() => {});
  } catch { /* sem rede, sem problema */ }
}

export function iniciarMetricas() {
  addEventListener('pagehide', enviar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviar(); });
  addEventListener('error', e => ev('erro', { detalhe: `${e.message || 'erro'} @${String(e.filename || '').split('/').pop()}:${e.lineno || 0}` }));
  addEventListener('unhandledrejection', e => ev('erro', { detalhe: String(e.reason?.message || e.reason) }));
  ev('inicio');
}

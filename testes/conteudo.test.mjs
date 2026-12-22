// Confere o conteúdo do jogo sem navegador: estrutura das missões, textos em PT e EN,
// e se cada etapa de terminal é resolvível (a solução cumpre todos os objetivos, e eles
// não começam cumpridos). Rodar: node testes/conteudo.test.mjs
import fs from 'node:fs';
import { shellPara, prepararEtapa, checarEtapa, marcaDe } from '../js/jogo/laboratorio.js';
import { explicarErro } from '../js/jogo/logica.js';

const raiz = new URL('../conteudo/', import.meta.url);
const ler = n => JSON.parse(fs.readFileSync(new URL(n, raiz), 'utf8'));
const mapa = ler('mundos.json'), diag = ler('diagnostico.json');
const C = { mundos: mapa.mundos, cenarios: {}, missoes: {} };
let falhas = 0, checagens = 0;
const falha = msg => { falhas++; console.error('✗ ' + msg); };
const ok = (cond, msg) => { checagens++; if (!cond) falha(msg); };

// Todo texto {pt, en} precisa ter os dois idiomas (código puro, como `pwd`, pode ter só pt).
function bilingue(o, onde) {
  if (Array.isArray(o)) return o.forEach((x, i) => bilingue(x, `${onde}[${i}]`));
  if (!o || typeof o !== 'object') return;
  if ('pt' in o) {
    ok(typeof o.pt === 'string' && o.pt.trim(), `${onde}: pt vazio`);
    const soCodigo = /^`[^`]+`$/.test(o.pt) || /^[\w.:/$@#-]+$/.test(o.pt);
    if (!soCodigo) ok(typeof o.en === 'string' && o.en.trim(), `${onde}: falta en (${o.pt.slice(0, 40)})`);
    return;
  }
  for (const [k, v] of Object.entries(o)) bilingue(v, `${onde}.${k}`);
}

const ids = mapa.mundos.flatMap(m => m.missoes);
ok(ids.length === 11, 'esperava 11 missões (10 mundos + projeto final)');
ok(new Set(mapa.mundos.map(m => m.numero)).size === mapa.mundos.length, 'números de mundo repetidos');
const slugs = new Set();
for (const id of ids) {
  const def = ler(`missoes/${id}.json`);
  C.missoes[id] = def;
  bilingue(def, id);
  ok(def.id === id, `${id}: id diferente do arquivo`);
  ok(def.seo?.slug && !slugs.has(def.seo.slug), `${id}: slug ausente ou repetido`); slugs.add(def.seo?.slug);
  ok(def.licao?.confira?.opcoes?.filter(o => o.ok).length === 1, `${id}: confira precisa de exatamente 1 certa`);
  const etapas = [...def.etapas, ...(def.transferencia ? [{ ...def.transferencia, transf: true }] : [])];
  ok(def.transferencia, `${id}: sem transferência`);
  etapas.forEach((e, i) => {
    const onde = `${id} etapa ${e.transf ? 'T' : i + 1} (${e.tipo})`;
    if (e.tipo === 'escolha' || e.tipo === 'previsao') ok(e.opcoes?.filter(o => o.ok).length === 1, `${onde}: precisa de exatamente 1 alternativa certa`);
    if (e.tipo === 'ordenar') ok(e.itens?.length >= 3, `${onde}: ordenar precisa de 3+ itens`);
    if (e.tipo === 'previsao') {
      const sh = shellPara(C, def, i);
      const r = sh.rodar(e.comando);
      ok(r.linhas.length > 0, `${onde}: o comando “${e.comando}” não mostrou nada`);
    }
    if (e.tipo === 'terminal') {
      ok(e.objetivos?.length && e.solucao?.length, `${onde}: sem objetivos ou solução`);
      const sh = shellPara(C, def, e.transf ? def.etapas.length : i);
      const marca = marcaDe(sh);
      const antes = e.objetivos.map(o => checarEtapa(sh, o, marca));
      ok(!antes.every(Boolean), `${onde}: os objetivos já começam cumpridos`);
      const saidas = [];
      for (const c of e.solucao) {
        const r = sh.rodar(c);
        saidas.push(`$ ${c}`, ...r.linhas.map(l => `  ${l.t} ${l.s}`));
        const err = r.linhas.find(l => l.t === 'err');
        if (err && r.codigo !== 0 && !e.errosEsperados) falha(`${onde}: “${c}” deu erro: ${err.s}`);
      }
      e.objetivos.forEach((o, k) => ok(checarEtapa(sh, o, marca), `${onde}: objetivo ${k + 1} (${o.tipo}) não cumprido pela solução\n${saidas.join('\n')}`));
    }
  });
}
// teste "Já sei um pouco": mundos 1 a 10, 2 ou 3 perguntas, uma certa cada
ok(diag.mundos.map(m => m.mundo).join() === '1,2,3,4,5,6,7,8,9,10', 'diagnóstico deve cobrir os mundos 1 a 10, em ordem');
for (const m of diag.mundos) {
  ok(m.perguntas.length >= 2 && m.perguntas.length <= 3, `diagnóstico mundo ${m.mundo}: 2 ou 3 perguntas`);
  m.perguntas.forEach((q, i) => ok(q.opcoes.filter(o => o.ok).length === 1, `diagnóstico mundo ${m.mundo} pergunta ${i + 1}: 1 certa`));
}
bilingue(diag, 'diagnostico'); bilingue(mapa, 'mundos');
// as mensagens de erro mais comuns têm explicação
for (const m of ['ls: cannot access \'x\': No such file or directory', 'bash: ./a.sh: Permission denied', 'foo: command not found', 'CONFLICT (content): Merge conflict in a.txt', 'fatal: not a git repository (or any of the parent directories): .git'])
  ok(explicarErro(m), `sem explicação para: ${m}`);

console.log(falhas ? `\n${falhas} falha(s) em ${checagens} checagens` : `conteúdo ok: ${ids.length} missões, ${checagens} checagens`);
process.exit(falhas ? 1 : 0);

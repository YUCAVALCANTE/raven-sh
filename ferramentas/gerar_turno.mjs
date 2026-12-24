// Gera conteudo/avancado/ (os chamados do turno da noite) a partir de ferramentas/turno/tNN.mjs.
// Uso: node ferramentas/gerar_turno.mjs [--conferir]
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const fonte = new URL('./turno/', import.meta.url), destino = new URL('../conteudo/avancado/', import.meta.url), conferir = process.argv.includes('--conferir');

// na fonte a opção certa vem primeiro e "pos" diz onde ela aparece; "erradas", "tambem" e "mostra" só servem aos testes
const arrumar = q => { const { pos = 0, opcoes, ...r } = q, c = opcoes.find(o => o.ok), resto = opcoes.filter(o => o !== c); resto.splice(pos, 0, c); return { ...r, opcoes: resto }; };
const etapa = e => { const { erradas, mostra, tambem, ...r } = e; return r.opcoes ? arrumar(r) : r; };
export function publicar(def) { return { ...def, licao: { ...def.licao, confira: arrumar(def.licao.confira) }, etapas: def.etapas.map(etapa), transferencia: etapa(def.transferencia) }; }
export async function fontes() { const r = []; for (const f of readdirSync(fonte).filter(f => /^t\d\d\.mjs$/.test(f)).sort()) r.push((await import(new URL(f, fonte))).default); return r; }

if (import.meta.url === `file://${process.argv[1]}`) {
  const defs = await fontes(), saidas = Object.fromEntries(defs.map(d => [`${d.id}.json`, JSON.stringify(publicar(d), null, 1) + '\n']));
  saidas['turno.json'] = JSON.stringify({ chamados: defs.map(d => ({ id: d.id, numero: Number(d.id.slice(1)), mundo: d.mundo, titulo: d.titulo, tema: d.tema, etapas: d.etapas.length })) }, null, 1) + '\n';
  const velhos = Object.entries(saidas).filter(([f, t]) => !existsSync(new URL(f, destino)) || readFileSync(new URL(f, destino), 'utf8') !== t).map(([f]) => f);
  if (conferir) { console.log(velhos.length ? `conteudo/avancado desatualizado: ${velhos.join(', ')}. Rode node ferramentas/gerar_turno.mjs` : `conteudo/avancado em dia (${defs.length} chamados)`); process.exit(velhos.length ? 1 : 0); }
  for (const f of velhos) writeFileSync(new URL(f, destino), saidas[f]);
  console.log(`${defs.length} chamados, ${velhos.length} arquivos escritos`);
}

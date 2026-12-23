// Testes do laboratório (js/jogo/shell.js) sem navegador. Rodar: node testes/shell.test.mjs
import { Shell, checar, normalizar, modoTexto } from '../js/jogo/shell.js';

let falhas = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { falhas++; console.error('✗ ' + msg); } };
const saida = r => r.linhas.map(l => l.s).join('\n');

ok(normalizar('../x', '/home/raven/a') === '/home/raven/x', 'normalizar ..');
ok(normalizar('~/a/./b') === '/home/raven/a/b', 'normalizar ~');
ok(modoTexto(0o640) === 'rw-r-----', 'modoTexto');

const sh = new Shell({ arquivos: { 'p/notas.txt': 'a\nb\nc\n', 'run.sh': '#!/bin/sh\nif [ -f "$1" ]; then\n  echo "tem $1"\nelse\n  echo "falta $1"\n  exit 1\nfi\nfor x in a b; do\n  echo item $x\ndone\n' },
  processos: [{ pid: 7, usuario: 'raven', cpu: 90, cmd: 'loop', ignoraTerm: true }, { pid: 8, usuario: 'root', cpu: 1, cmd: 'web' }] });
ok(saida(sh.rodar('pwd')) === '/home/raven', 'pwd');
ok(/p\//.test(saida(sh.rodar('ls'))), 'ls mostra pasta');
ok(sh.rodar('cd nada').codigo !== 0, 'cd em pasta inexistente falha');
sh.rodar('cd p'); ok(sh.cwd === '/home/raven/p', 'cd');
ok(saida(sh.rodar('cat notas.txt | wc -l')).trim() === '3', 'pipe e wc -l');
ok(saida(sh.rodar('grep b notas.txt')) === 'b', 'grep');
sh.rodar('echo x > novo.txt'); sh.rodar('echo y >> novo.txt'); ok(sh.ler('novo.txt') === 'x\ny\n', 'redirecionamento > e >>');
sh.rodar('cd ~');
ok(/Permission denied/.test(saida(sh.rodar('./run.sh p/notas.txt'))), 'script sem x é recusado');
sh.rodar('chmod +x run.sh'); ok(checar(sh, { tipo: 'modoBits', caminho: 'run.sh', padrao: '??x??????' }), 'chmod +x');
ok(/tem p\/notas.txt/.test(saida(sh.rodar('./run.sh p/notas.txt'))), 'if com $1');
ok(/item b/.test(saida(sh.rodar('./run.sh p/notas.txt'))), 'for');
ok(sh.rodar('./run.sh nada').codigo === 1, 'exit 1');
ok(/not permitted/.test(saida(sh.rodar('kill 8'))), 'não mata processo do root');
sh.rodar('kill 7'); ok(checar(sh, { tipo: 'processoVivo', pid: 7 }), 'TERM ignorado');
sh.rodar('kill -9 7'); ok(checar(sh, { tipo: 'processoFora', pid: 7 }), 'kill -9');
// git: commit, branch, conflito
sh.rodar('mkdir r'); sh.rodar('cd r'); sh.rodar('git init'); sh.rodar('echo "cafe=5" > p.txt'); sh.rodar('git add .'); sh.rodar('git commit -m base');
sh.rodar('git switch -c b'); sh.rodar('echo "cafe=4" > p.txt'); sh.rodar('git commit -am b');
sh.rodar('git switch main'); ok(sh.ler('p.txt') === 'cafe=5\n', 'switch troca os arquivos');
sh.rodar('echo "cafe=6" > p.txt'); sh.rodar('git commit -am m');
ok(/CONFLICT/.test(saida(sh.rodar('git merge b'))), 'conflito');
ok(/<<<<<<< HEAD/.test(sh.ler('p.txt')), 'marcas de conflito');
sh.rodar('git add p.txt'); ok(sh.rodar('git commit -m x').codigo !== 0, 'não deixa commitar com marcas de conflito');
sh.rodar('echo "cafe=4" > p.txt'); sh.rodar('git add p.txt'); sh.rodar('git commit -m junta');
ok(checar(sh, { tipo: 'commitDeMerge' }) && checar(sh, { tipo: 'limpo' }), 'merge resolvido');
// troca de branch com mudança local: acompanha, menos quando o arquivo é diferente na outra branch
sh.rodar('git switch -c c'); sh.rodar('echo z > z.txt'); sh.rodar('git add z.txt'); sh.rodar('git commit -m z');
sh.rodar('echo "cafe=9" > p.txt'); ok(sh.rodar('git switch main').codigo === 0 && sh.ler('p.txt') === 'cafe=9\n', 'a mudança local acompanha a troca de branch');
sh.rodar('git commit -am nove'); sh.rodar('echo "cafe=1" > p.txt'); ok(/overwritten by checkout/.test(saida(sh.rodar('git switch c'))) && sh.ler('p.txt') === 'cafe=1\n', 'recusa quando perderia a mudança');
sh.rodar('git restore p.txt');
// opção que o laboratório não faz: avisa e não altera nada
for (const c of ['grep -o a p.txt', 'wc -L p.txt']) { const r = sh.rodar(c); ok(r.codigo !== 0 && /not available in the lab/.test(saida(r)), `${c}: avisa que não faz`); }
// esteira que só testa: verde sem entregar
const est = new Shell({ arquivos: { 'e/esteira.yml': 'etapas:\n  - testar\n', 'e/c.txt': 'ok\n' }, cwd: 'e', testes: [{ nome: 'ok', arquivo: 'c.txt', regex: '^ok$' }], servico: { nome: 's' } });
est.rodar('ci run'); ok(checar(est, { tipo: 'esteiraVerde', entrega: false }) && !checar(est, { tipo: 'esteiraVerde' }) && !est.servico.versao, 'esteira sem entrega não põe versão no ar');
// cluster: o controlador recria
sh.rodar('echo "name: w" > w.yml; echo "replicas: 2" >> w.yml; echo "image: w:1" >> w.yml'); sh.rodar('kubectl apply -f w.yml');
ok(checar(sh, { tipo: 'replicas', nome: 'w', n: 2 }), 'kubectl apply');
sh.rodar('kubectl delete pod -l app=w'); ok(checar(sh, { tipo: 'recriou' }) && checar(sh, { tipo: 'replicas', nome: 'w', n: 2 }), 'controlador recria');

console.log(falhas ? `${falhas} de ${n} falharam` : `laboratório ok: ${n} testes`);
process.exit(falhas ? 1 : 0);

// O laboratório contra o bash de verdade: roda a mesma linha nos dois, numa pasta temporária, e compara
// a saída, a mensagem de erro e o código. Só Linux (usa bash, coreutils e grep da máquina).
// Rodar: node testes/shell_real.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Shell } from '../js/jogo/shell.js';

const ARQUIVOS = {
  'log.txt': 'a\n08:00 erro 404 na api\n08:01 ok\n08:02 ERRO 500 no web\n08:03 erro.4\nerro\n',
  'nomes.txt': 'raven\npatch\nrelay\n',
  'vazio.txt': '',
  'pasta/a.txt': 'a\n', 'pasta/sub/b.txt': 'b b b\n',
  'some.sh': 'n=0\nwhile [ $n -lt 3 ]; do\n  echo "volta $n"\n  n=$((n+1))\ndone\necho "fim: $n"\n',
  'le.sh': 'while read nome; do\n  echo "oi, $nome"\ndone < nomes.txt\n',
  'falha.sh': 'if [ $# -ne 1 ]; then echo "uso: falha.sh ARQ" ; exit 2; fi\necho "ok $1"\n',
};
const LINHAS = [
  'grep "erro.*4" log.txt', 'grep -c erro log.txt', 'grep -n erro log.txt', 'grep -in erro log.txt', 'grep -vc erro log.txt', 'grep -E "404|500" log.txt', 'grep "404\\|500" log.txt',
  'grep "erro\\.4" log.txt', 'grep "^erro$" log.txt', 'grep -F "erro.4" log.txt', 'grep "[45]0[04]" log.txt', 'grep nada log.txt', 'grep -l erro log.txt nomes.txt', 'grep -c a log.txt nomes.txt', 'grep a nao-existe.txt', 'cat log.txt | grep -c ok', 'grep -q erro log.txt; echo $?',
  'wc -l log.txt', 'wc -w log.txt', 'wc -c log.txt', 'wc log.txt', 'wc -lw log.txt', 'cat log.txt | wc -w', 'wc -l log.txt nomes.txt', 'wc vazio.txt', 'wc -l nao-existe.txt',
  'echo "a\\nb"', "echo 'a\\nb'", 'echo a\\nb', 'echo "aspas \\"dentro\\""', 'echo "preco: \\$5"', 'echo -e "a\\nb"', 'echo -n abc', 'echo "$HOME" | wc -l', 'echo a   b',
  'cat nao-existe.txt 2> erro.txt; cat erro.txt | wc -l', 'cat nao-existe.txt 2> /dev/null', 'cat nomes.txt nao-existe.txt > tudo.txt 2>&1; wc -l tudo.txt', 'cat nomes.txt nao-existe.txt 2> /dev/null | wc -l', 'cat nao-existe.txt 2>&1 | wc -l', 'echo some > /dev/null', 'echo a > n.txt; echo b >> n.txt; cat n.txt', 'cat < nomes.txt | wc -l',
  'echo "linhas: $(wc -l < nomes.txt)"', 'for n in $(cat nomes.txt); do echo "- $n"; done', 'x=$(echo oi); echo "$x $x"', 'n=2; echo $((n * 3 + 1))', 'echo $((7 / 2)) $((7 % 2)) $(( (1 + 2) * 3 ))', 'x="a  b"; echo $x; echo "$x"',
  'sh some.sh', 'sh le.sh', 'sh falha.sh; echo $?', 'sh falha.sh um', 'if [ -f nomes.txt ]; then echo tem; else echo falta; fi', 'n=3; while [ $n -gt 0 ]; do echo $n; n=$((n-1)); done',
  'chmod -R 700 pasta; stat -c "%a" pasta pasta/a.txt pasta/sub pasta/sub/b.txt',
];
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'raven-real-'));
const limpar = (s, casa) => s.replaceAll(casa, '/home/raven').replace(/\b(bash|sh): line \d+: /g, 'bash: ');
let falhas = 0;
LINHAS.forEach((linha, i) => {
  const casa = path.join(base, `n${i}`);
  for (const [p, c] of Object.entries(ARQUIVOS)) { fs.mkdirSync(path.dirname(path.join(casa, p)), { recursive: true }); fs.writeFileSync(path.join(casa, p), c); }
  const real = spawnSync('/bin/bash', ['-c', linha], { cwd: casa, encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: casa, LC_ALL: 'C.UTF-8' } });
  const sh = new Shell({ arquivos: ARQUIVOS });
  const jogo = sh.rodar(linha);
  const junta = t => jogo.linhas.filter(l => (l.t === 'err') === t).map(l => l.s + '\n').join('');
  const quer = [limpar(real.stdout, casa).replace(/\n$/, ''), limpar(real.stderr, casa).replace(/\n$/, ''), real.status];
  let veio = [junta(false).replace(/\n$/, ''), junta(true).replace(/\n$/, ''), jogo.codigo];
  if (/stat -c/.test(linha)) veio = [['pasta', 'pasta/a.txt', 'pasta/sub', 'pasta/sub/b.txt'].map(p => sh.fs.get('/home/raven/' + p).modo.toString(8)).join('\n'), '', 0]; // o laboratório não tem stat: compara as permissões
  if (JSON.stringify(quer) !== JSON.stringify(veio)) { falhas++; console.error(`✗ ${linha}\n    bash:  ${JSON.stringify(quer)}\n    jogo:  ${JSON.stringify(veio)}`); }
});
fs.rmSync(base, { recursive: true, force: true });
console.log(falhas ? `${falhas} de ${LINHAS.length} linhas diferentes do bash` : `igual ao bash em ${LINHAS.length} linhas`);
process.exit(falhas ? 1 : 0);

// O laboratório do turno da noite contra o Linux de verdade: cada caso roda nos dois (bash, coreutils, grep, sed, awk, find
// da máquina, numa pasta temporária) e compara saída, mensagem de erro, código e os arquivos que ficaram (conteúdo e permissão).
// Só Linux. Rodar: node testes/lab_real.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Lab } from '../js/jogo/lab/tudo.js';

const LOG = Array.from({ length: 60 }, (_, i) => `10.0.0.${i * 7 % 5} [10/Mar/2026:02:${String(i).padStart(2, '0')}:00] "GET ${['/pedidos', '/login', '/', '/pedidos/7', '/estoque'][i * 3 % 5]} HTTP/1.1" ${[200, 200, 500, 404, 200, 502, 200][i % 7]} ${i * 37 % 900}`).join('\n') + '\n';
const ARQUIVOS = {
  'acesso.log': LOG, 'nomes.txt': 'raven\npatch\nrelay\npatch\nbruno\nraven\npatch\n', 'num.txt': '10\n9\n100\n1.5\n-3\n9\n', 'vazio.txt': '', 'semfim.txt': 'a\nb', 'csv.txt': 'id,nome,valor\n3,café,10\n1,pão,7\n2,leite,12\n10,queijo,30\n',
  'tab.txt': 'x\t1\ny\t22\nz\t3\n', 'esp.txt': '  oi   mundo  \n\n\nfim da linha \n', 'conf.ini': '# comentario\nporta = 8080\nhost=localhost\n\n[db]\nuser = raven\nporta = 5432\n',
  'p/a.txt': 'a\n', 'p/b.log': 'b b b\n', 'p/sub/c.txt': 'c\nerro aqui\n', 'p/sub/fundo/d.txt': '', 'p/com espaco.txt': 'esp\n', 'p/.oculto': 'o\n', 'v1.txt': 'um\ndois\ntres\nquatro\ncinco\nseis\nsete\noito\nnove\ndez\n', 'v2.txt': 'um\ndois\nTRES\nquatro\ncinco\nseis\nsete\noito\nnove e meio\ndez\nonze\n',
  'func.sh': 'aviso() { echo "aviso: $1" >&2; return 3; }\nsoma() {\n  local t=0 n\n  for n in "$@"; do t=$((t + n)); done\n  echo "$t"\n}\naviso oi\necho "cod $?"\nsoma 1 2 3\n',
  'estrito.sh': '#!/usr/bin/env bash\nset -euo pipefail\norigem="${1:?uso: estrito.sh ORIGEM}"\n[[ -d "$origem" ]] || { echo "erro: $origem nao existe" >&2; exit 2; }\nfor f in "$origem"/*.txt; do\n  echo "$(basename "$f" .txt)"\ndone\nfalse\necho nunca\n',
  'case.sh': 'case "$1" in\n  start|up) echo ligando;;\n  st*) echo "outro: $1";;\n  "") echo vazio;;\n  *) echo "nao sei: $1"; exit 4;;\nesac\n', 'ruim.sh': 'echo antes\nif true; then\n  echo dentro\n', 'ruim2.sh': 'echo a\nfi\necho b\n', 'crlf.sh': '#!/bin/bash\r\necho oi\r\n',
  'le.sh': 'total=0\nwhile IFS=, read -r id nome valor; do\n  [ "$id" = id ] && continue\n  total=$((total + valor))\n  printf "%-8s|%3d\\n" "$nome" "$valor"\ndone < csv.txt\necho "total $total"\n', 'trap.sh': "trap 'echo limpou' EXIT\necho a\nexit 3\n",
};
const CASOS = `
cat semfim.txt nomes.txt
cat semfim.txt | wc -l
cat -n v1.txt | head -3
cat -A tab.txt
cat nao p nomes.txt
head -2 nomes.txt num.txt
head -n -8 v1.txt
tail -n +9 v1.txt
tail -n 2 v1.txt nomes.txt
head -c 5 v1.txt; echo; tail -c 4 v1.txt
head nao
tail nao
wc nomes.txt vazio.txt num.txt
wc -l < nomes.txt
wc csv.txt
wc -m csv.txt
wc p
grep -n "50[02]" acesso.log | head -3
grep -c '" 500 ' acesso.log
grep -A1 -B1 "^\\[db" conf.ini
grep -v "^#" conf.ini | grep -v "^$"
grep -E "^(porta|user) *=" conf.ini
grep -E "0{2}" acesso.log | wc -l
grep -r erro p
grep -rn a p | sort
grep -rl txt p; echo $?
grep -Eo "[0-9]{3}" acesso.log | head -7; echo "a 182 b" | grep -Eo "[0-9]+ b"
grep -o "[0-9]*$" acesso.log | head -4
grep -w a p/a.txt v1.txt
grep -i UM v1.txt
grep -E "a|b" nomes.txt num.txt
grep "" vazio.txt; echo $?
grep "[" nomes.txt
grep a nao nomes.txt; echo $?
grep a p; echo $?
grep -L a nomes.txt num.txt
grep -m1 patch nomes.txt
grep "patch\\|relay" nomes.txt
grep "^[^#[:space:]]" conf.ini
sort nomes.txt | uniq -c | sort -rn
sort -n num.txt
sort -rn num.txt | head -1
sort num.txt
sort -u nomes.txt
sort -t, -k1 -n csv.txt
sort -t, -k3,3n csv.txt
sort -t, -k2 csv.txt
sort -t, -k3,3nr -k1,1n csv.txt
sort -k2 -r acesso.log | head -2
sort nao
sort -c nomes.txt; echo $?
sort nomes.txt -o nomes.txt; cat nomes.txt
uniq nomes.txt
sort nomes.txt | uniq -d
sort nomes.txt | uniq -u
cut -d, -f2 csv.txt
cut -d, -f1,3 csv.txt
cut -d' ' -f3 acesso.log | sort | uniq -c | sort -rn | head -3
cut -d' ' -f5- acesso.log | head -2
cut -c1-3 nomes.txt
cut -f1 tab.txt
cut -d, csv.txt
cut -d,, -f1 csv.txt
awk '{print $5}' acesso.log | sort | uniq -c
awk '$5 >= 500 {n++} END {print n+0, NR}' acesso.log
awk -F, 'NR>1 {s+=$3} END {print "total", s, s/NR}' csv.txt
awk -F, '{print $NF, NF, $1}' csv.txt
awk '{c[$1]++} END {for (k in c) print k, c[k]}' acesso.log | sort
awk 'BEGIN {printf "%5.2f|%-5s|%05d\\n", 3.14159, "ab", 42}'
awk '/^\\[/,/user/' conf.ini
awk -v m=5 '$6 > m*170 {print $6; next} END {print "fim"}' acesso.log
awk '{$2=""; print}' tab.txt
awk 'length($0) > 5' v2.txt
awk '{ if ($1 == "patch") a++; else b++ } END { print a, b }' nomes.txt
awk 'BEGIN { x = "a-b-c"; n = split(x, p, "-"); print n, p[2]; gsub(/-/, "+", x); print x, toupper(x), substr(x, 2, 3), index(x, "b") }'
awk '!v[$0]++' nomes.txt
awk 'NR==2, NR==4 {print NR": "$0}' v1.txt
awk '{print $1' nomes.txt; echo $?
awk 'BEGIN { i=0; while (i<3) { print i++; } do_=1; for (j=5;j>3;j--) print j; print 2^3, 7%4, 10/4, 1e6, 0.1+0.2 }'
sed 's/patch/P/' nomes.txt
sed '1a\\    - n: M\\n      v: 2' nomes.txt
sed '1a um\\\\dois' nomes.txt
sed '2c\\  novo\\tcom tab' nomes.txt
sed '1i\\\n  recuo' nomes.txt
sed -n '2,4p' v1.txt
sed '1d;$d' v1.txt
sed 's/a/A/g; s/e$/E!/' nomes.txt
sed -E 's/^([a-z]+),?.*$/<\\1>/' csv.txt
sed 's/\\(.*\\),\\(.*\\),\\(.*\\)/\\3 \\1/' csv.txt
sed -i 's/8080/9090/' conf.ini; cat conf.ini
sed 1d nomes.txt | diff - nomes.txt; cat nomes.txt | diff -q nomes.txt - && echo igual
printf 'a=1\\nb="dois tres" c=\\nx=$(echo oi)\\nd=$(echo $(echo y) z)\\n[ "$a" -lt 3 ] && echo "a*b" ""\\nset -e\\nn=$(grep -c nada x.sh)\\necho nunca\\n' > x.sh; bash -x x.sh 2>&1; echo $?
sed -i.bak '/^#/d' conf.ini; cat conf.ini conf.ini.bak | wc -l
sed '/db/,$d' conf.ini
sed '/porta/s/[0-9][0-9]*/1/' conf.ini
sed 's|/pedidos|/p|' acesso.log | head -2
sed -n '/user/=' conf.ini
sed 's/a/&&/2' nomes.txt
sed '3i\\nova' v1.txt | head -4
sed '2a depois' v1.txt | head -4
sed '/dois/c trocado' v1.txt | head -3
sed 's/a/b' nomes.txt
sed -i 's/x/y/' nao
sed 3q v1.txt
sed -n '$p' v1.txt
sed 's/um/a/' semfim.txt
sed 'y/abc/xyz/' nomes.txt
sed '2!d' v1.txt
tr a-z A-Z < nomes.txt
tr -d '\\r' < crlf.sh
tr -s ' ' < esp.txt
echo "a b  c" | tr ' ' '\\n'
tr ',' '\\t' < csv.txt | head -2
echo abc123 | tr -cd '0-9'; echo
tr -d
echo oi | tee x1 x2; cat x1 x2
echo oi | tee -a nomes.txt > /dev/null; tail -1 nomes.txt
printf 'a\\nb c\\n' | xargs echo x
printf 'a\\nb\\n' | xargs -I{} echo "[{}]"
printf '1 2 3' | xargs -n1 echo n
find p -name "*.txt" | sort | xargs wc -c
find p -name "*.txt" -print0 | xargs -0 ls
find p -type f | sort
find p -type d | sort
find p -name "*.log" -o -name "d*" | sort
find p -maxdepth 1 -type f | sort
find p -empty
find . -name nomes.txt -size -1k
mkdir pf; touch pf/a pf/b pf/c; chmod 666 pf/a; chmod 600 pf/b; chmod 664 pf/c; find pf -type f -perm -o+w; echo --; find pf -type f -perm -o=w; echo --; find pf -type f -perm /g+w,o+w | sort; echo --; find pf -type f -perm -002
find . -size +2k
find . -type f -name "*.txt" -size +1c | wc -l
find p -name "*.txt" -exec basename {} \\; | sort
find p -name a.txt -exec cat {} +
find p -not -name "*.txt" -type f | sort
find nao -name x
find p -name *.txt
find p -type x
find p -name "*.log" -delete; ls p
touch -d "2020-01-01" velho; find . -mtime +30
touch -d "2020-01-01 10:20" velho; date -r velho +%F_%H:%M; ls -l velho | cut -c1-10
diff v1.txt v2.txt
diff -u v1.txt v2.txt | tail -n +3
diff v1.txt v1.txt; echo $?
diff -q v1.txt v2.txt
diff v1.txt nao
diff semfim.txt v1.txt
comm -12 <(sort -u nomes.txt) <(sort -u nomes.txt)
seq 3
seq 2 3 10
seq -w 8 11
seq 3 -1 1 | tr '\\n' ' '
basename /a/b/c.txt .txt; dirname /a/b/c.txt; dirname x; basename /a/
tac v1.txt | head -2
rev nomes.txt | head -2
nl nomes.txt | head -2
paste -d, nomes.txt num.txt
ls
ls p
ls -a p
ls -1 p/sub
ls p nao v1.txt
ls -d p/*
ls p/*.txt
ls -R p
ls nao*
echo p/* p/.* *.nao
mkdir a/b
mkdir p
mkdir -p a/b/c && ls -R a
mkdir -m 750 q; stat -c %a q
rmdir p
rmdir nao
rm nao
rm -f nao; echo $?
rm p
rm
rm -r p/sub; ls p
rm -rf p; ls -d p
cp nao x
cp p q
cp -r p q; ls q
cp -r p/. q; ls q
cp v1.txt v2.txt q
cp v1.txt q/x
cp v1.txt v1.txt
cp v1.txt p; cat p/v1.txt | wc -l
cp
cp v1.txt
mv v1.txt novo.txt; ls *.txt
mv v1.txt p/; ls p
mv nao x
mv p p/sub
mv v1.txt v2.txt nao
mv v1.txt nao/x
touch x y; ls -l x y | cut -c1-10
touch nao/x
chmod 640 v1.txt; stat -c "%a %A %n %s" v1.txt
chmod u+x,go-r v1.txt; stat -c %a v1.txt
chmod +x v1.txt; stat -c %a v1.txt
chmod a=r v1.txt; stat -c %A v1.txt
chmod -R go-rwx p; stat -c "%a %n" p p/sub p/a.txt
chmod -R u=rwX,g=rX,o= p; stat -c "%a %n" p p/sub p/a.txt
chmod 2775 p; stat -c "%a %A" p; mkdir p/n; stat -c %a p/n; chmod 750 p; stat -c %a p
chmod g+s p; ls -ld p | cut -c1-10; chmod g-s p; stat -c %a p
chmod 1777 p; ls -ld p | cut -c1-10
chmod 9 v1.txt
chmod zz v1.txt
chmod 644 nao
chmod 000 v1.txt; cat v1.txt; echo x > v1.txt; ls -l v1.txt | cut -c1-10
chmod -x p; ls p/a.txt; cat p/a.txt; cd p
chmod -w p; touch p/novo; rm p/a.txt; echo $?
chmod -r p; ls p; cat p/a.txt
chown ninguem123 v1.txt
echo a > /nao/x
echo a > p
cat < nao
echo $?; false; echo $?
false || echo ou; true && echo e; ! true; echo $?
true | false; echo $?; set -o pipefail; false | true; echo $?
echo "\${PIPESTATUS[0]}"
x=5; echo "$((x*2)) $((x/2)) $((x%2)) $((x>3)) $((x==5?1:0))"
x=abc.tar.gz; echo \${x%.*} \${x%%.*} \${x#*.} \${x##*.} \${#x} \${x/a/A} \${x//a/A} \${x:1:3} \${x^^}
h=08; echo $((10#$h + 1)) $((2#101)) $((16#ff)); echo $((h + 1)); echo $((10#0a))
x=/a/b/c.db; echo "\${x##*/}" "\${x%/*}" "\${x/b/[Z]}" "p-\${x##*/}-\${x#'/'}"
echo \${nada:-padrao} "\${nada:-com espaco}" \${nada-x}; nada=; echo "[\${nada-x}]" "[\${nada:-y}]"
echo {a,b}{1,2} {1..5} {01..03} x{,y}
a=(um "dois tres" quatro); echo \${#a[@]} "\${a[1]}"; for i in "\${a[@]}"; do echo "<$i>"; done
a=(1 2); a+=(3); echo "\${a[@]}" "\${a[-1]}"
for i in 1 2 3; do [ $i = 2 ] && continue; echo $i; done
i=0; until [ $i -ge 3 ]; do i=$((i+1)); done; echo $i
while read -r a b; do echo "$b-$a"; done <<< "1 2 3"
read -r a b < nomes.txt; echo "$a|$b"
cat <<FIM | tr a-z A-Z
cat <<'FIM'
[[ abc == a* ]] && echo casa; [[ abc =~ ^a(.)c$ ]] && echo "\${BASH_REMATCH[1]}"
[ -f nomes.txt ] && [ -d p ] && [ ! -e nao ] && echo ok
[ -s vazio.txt ]; echo $?; [ -n "" ]; echo $?; [ 3 -gt 20 ]; echo $?
[ a -gt 2 ]; echo $?
test -x func.sh || echo "sem x"
bash func.sh
bash estrito.sh; echo $?
bash estrito.sh nao; echo $?
bash estrito.sh p; echo $?
bash case.sh start; bash case.sh stop; bash case.sh; bash case.sh xx; echo $?
bash ruim.sh; echo $?
bash ruim2.sh; echo $?
bash -n ruim.sh; echo $?
bash le.sh
bash trap.sh; echo $?
./func.sh
chmod +x func.sh; ./func.sh 2>/dev/null
chmod +x crlf.sh; ./crlf.sh
bash nao.sh; echo $?
bash -c 'echo "$0 $1 $#"' zero um dois
nadadisso; echo $?
nadadisso 2>/dev/null; echo $?
echo "aberto
x=1; (x=2; echo $x); echo $x
x=1; { x=2; }; echo $x
f() { return 7; }; f; echo $?
f() { echo "$# $*"; }; f a "b c" d
set -- a b c; shift; echo "$1 $#"
set -u; echo "$naotem"; echo depois
set -e; false; echo depois
echo a; exit 3; echo b
x=$(false); echo $?
x=$(cat nao 2>&1); echo "$x"
echo "$(echo "a b" | wc -w)" "\`echo velho\`"
printf "%s\\n" a b c
printf "%-10s|%5d|%05.1f|%x\\n" ab 42 3.14159 255
printf "%d\\n" abc
printf "%s %s\\n" a b c
echo 'a"b' "c'd" e\\ f
echo a; echo b >&2
{ echo a; cat nao; } > t 2>&1; cat t
cat nao > t 2>&1; cat t
cat nao 2>&1 > t | wc -l
ls nao p/a.txt > ok.txt 2> err.txt; cat ok.txt; cat err.txt
echo a >> t; echo b >> t; cat t; echo c > t; cat t
date -d "2026-03-10" +%d/%m/%Y; date -d "2026-03-10 1 day ago" +%F; date -d "2026-03-01 -1 day" "+%a %j %b"
export X=1; bash -c 'echo "$X"'; Y=2; bash -c 'echo "[$Y]"'; Z=3 bash -c 'echo $Z'; echo "[$Z]"
env X=5 bash -c 'echo $X'
cd p; pwd | xargs basename; cd ..; cd nao; cd nomes.txt; cd -
type nadadisso
command -v nadadisso; echo $?
echo $((1/0)); echo $?
echo $((08))
x="a b"; [ $x = a ]; echo $?
IFS=,; x="a,b"; for i in $x; do echo $i; done
echo ~ | wc -l; echo "~"
ls | while read -r f; do [ -d "$f" ] && echo "pasta $f"; done
n=0; for f in p/*; do n=$((n+1)); done; echo $n
grep -c patch nomes.txt || echo nada; grep -c zzz nomes.txt || echo nada
cat nomes.txt | sort | uniq | wc -l
tar czf t.tgz p && tar tzf t.tgz | sort; mkdir z; tar xzf t.tgz -C z; ls z/p
tar czf t.tgz nao; echo $?
tar xzf nao.tgz; echo $?
du -s nao
truncate -s 0 v1.txt; wc -c v1.txt
echo a b c | (read x y; echo "$y")
for ((i=0; i<3; i++)); do echo $i; done
diff <(sort v1.txt) <(sort v2.txt)
time_=3; ((time_++)); echo $time_; ((time_ > 9)); echo $?
let_=1; echo $((let_ += 4)) $let_
sha256sum v1.txt > s.txt; sha256sum -c s.txt; echo x >> v1.txt; sha256sum -c s.txt; echo $?
printf 'patch\\nbruno\\n' > f.txt; grep -f f.txt nomes.txt | sort | uniq -c
basename -s .txt v1.txt v2.txt; basename -- p/a.txt; basename p/a.txt .txt; dirname -- p/sub/c.txt
expr 3 + 4 \\* 2; expr 1 = 2; echo $?; expr length abc; expr abc : 'a\\(.\\)c'
expr \\( 2 + 3 \\) \\* 4 - 1; expr 7 / 0; echo $?; expr a + 1; echo $?; expr substr abcdef 2 3; expr index abc c; expr 3; expr 1 +; expr 5 5; expr 0; echo $?
let x=3+4; echo $x; let "x -= 7"; echo $?
declare -i n=5; n=n+2; echo $n; declare -r fixo=1; fixo=2; echo $?
mapfile -t L < nomes.txt; echo \${#L[@]} "\${L[2]}"; echo "\${L[@]:1:2}"
x=$(< v1.txt); echo "$x" | head -n 2
set -a; Q=oi; set +a; bash -c 'echo $Q'
[ a \\< b ] && echo menor; [ b \\< a ] || echo maior
f() { local OPTIND o; while getopts "ab:" o; do case $o in a) echo A;; b) echo "B=$OPTARG";; *) echo ruim;; esac; done; shift $((OPTIND - 1)); echo "resto: $*"; }; f -a -b 3 x y
readlink -f p/../v1.txt | sed 's|.*/||'; realpath p/sub/../a.txt | sed 's|.*/p/|p/|'
mkdir -- vaziap && rmdir -- vaziap && ls -d vaziap; echo $?
date -d '2026-03-10 05:00' -I; date -u -d '2026-03-10T05:00:00-03:00' '+%F %T %Z'
du -b v1.txt; du -sb v1.txt v2.txt | awk '{ s += $1 } END { print s }'
cd -- p && ls a.txt
`.trim().split('\n').map(l => l === "cat <<FIM | tr a-z A-Z" ? 'x=oi\ncat <<FIM | tr a-z A-Z\nvalor $x $(echo y)\n  recuo\nFIM' : l === "cat <<'FIM'" ? "cat <<'FIM'\n$x fica\nFIM" : l);

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'raven-lab-'));
fs.chmodSync(base, 0o755);
const raiz = process.getuid() === 0; // as permissões só valem para quem não é root
const limpar = (s, casa) => s.replaceAll(casa, '/home/raven').replace(/^\/bin\/bash: (-c: )?(line \d+: (?=unexpected EOF))?/gm, 'bash: ').replace(/\b(bash|environment): line \d+: /g, 'bash: ').replace(/^awk: line \d+: (?=missing)/gm, 'awk: ').replace(/^(\S+: line \d+: .*)$/gm, '$1').replace(/\/tmp\/tmp\.\w+/g, '/tmp/x').replace(/temporary file \S+/, 'temporary file').replace(/^mawk: /gm, 'awk: ');
function arvore(dir) {
  const out = {}; const vai = (d, p) => { for (const n of fs.readdirSync(d).sort()) { const c = path.join(d, n), q = p + n, st = fs.statSync(c); const m = (st.mode & 0o7777).toString(8); if (st.isDirectory()) { out[q + '/'] = m; vai(c, q + '/'); } else out[q] = m + ' ' + (n.endsWith('gz') ? '' : fs.readFileSync(c, 'utf8')); } }; vai(dir, ''); return out;
}
function arvoreLab(sh) { const out = {}; for (const [p, n] of sh.fs) if (p.startsWith('/home/raven/')) { const q = p.slice(12), m = n.modo.toString(8); if (n.tipo === 'd') out[q + '/'] = m; else out[q] = m + ' ' + (q.endsWith('gz') ? '' : n.conteudo); } return Object.fromEntries(Object.entries(out).sort()); }
let falhas = 0;
const so = process.argv[2];
CASOS.forEach((linha, i) => {
  if (so && !linha.includes(so)) return;
  const casa = path.join(base, `n${i}`);
  for (const [p, c] of Object.entries(ARQUIVOS)) { fs.mkdirSync(path.dirname(path.join(casa, p)), { recursive: true }); fs.writeFileSync(path.join(casa, p), c); }
  if (raiz) spawnSync('chown', ['-R', '1000:1000', casa]);
  const args = ['/bin/bash', '-c', 'umask 022; ' + linha];
  if (raiz) args.unshift('setpriv', '--reuid=1000', '--regid=1000', '--clear-groups');
  const real = spawnSync(args[0], args.slice(1), { cwd: casa, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: '/usr/bin:/bin', HOME: casa, LC_ALL: 'C.UTF-8', TZ: 'America/Sao_Paulo' } });
  const sh = new Lab({ arquivos: ARQUIVOS });
  let jogo; try { jogo = sh.capturar(linha, { entrada: '' }); } catch (e) { jogo = { saida: 'EXCECAO ' + e.stack, erro: '', codigo: -1 }; }
  const ordena = linha.startsWith('find') && !/sort|\|/.test(linha) ? s => s.split('\n').sort().join('\n') : s => s;
  const quer = { saida: ordena(limpar(real.stdout, casa)), erro: ordena(limpar(real.stderr, casa)), codigo: real.status };
  const veio = { saida: ordena(limpar(jogo.saida, casa)), erro: ordena(limpar(jogo.erro, casa)), codigo: jogo.codigo };
  if (raiz) spawnSync('chmod', ['-R', 'u+rwX', casa + '/__']); // nada: só para não esconder erro de leitura abaixo
  const a = JSON.stringify(arvore(casa)), b = JSON.stringify(Object.fromEntries(Object.entries(arvoreLab(sh)).sort((x, y) => 0)));
  const ta = JSON.parse(a), tb = JSON.parse(b), dif = [...new Set([...Object.keys(ta), ...Object.keys(tb)])].filter(k => ta[k] !== tb[k]);
  if (JSON.stringify(quer) !== JSON.stringify(veio) || dif.length) { falhas++; console.error(`✗ ${linha}\n    real: ${JSON.stringify(quer).slice(0, 700)}\n    jogo: ${JSON.stringify(veio).slice(0, 700)}${dif.length ? `\n    arquivos: ${dif.map(k => `${k}: ${JSON.stringify(ta[k])?.slice(0, 200)} / ${JSON.stringify(tb[k])?.slice(0, 200)}`).join('; ')}` : ''}`); }
});
fs.rmSync(base, { recursive: true, force: true });
console.log(falhas ? `${falhas} de ${CASOS.length} casos diferentes do Linux de verdade` : `igual ao Linux de verdade em ${CASOS.length} casos`);
process.exit(falhas ? 1 : 0);

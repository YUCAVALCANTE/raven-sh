// Peças usadas por mais de um chamado do turno da noite.
export const _ = (pt, en) => ({ pt, en });
// uma pergunta: a primeira opção escrita é a certa; "pos" diz em que lugar ela aparece na tela
export const op = (texto, fb) => ({ texto, ok: false, fb });
export const certa = (texto, fb) => ({ texto, ok: true, fb });
export const dois = n => String(n).padStart(2, '0');
// números sempre iguais, para o log sair igual em toda máquina
export function dado(semente) { let s = semente; return n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); }; }
export const hora = s => `${dois(Math.floor(s / 3600) % 24)}:${dois(Math.floor(s / 60) % 60)}:${dois(s % 60)}`;
export const FAROL = 'git@github.com:centro/farol.git';
// comandos dos cenários: escrever um arquivo linha a linha e fazer um commit com o nome de um colega
export const gravar = (arq, linhas) => `cat > ${arq} <<'FIM'\n${linhas.join('\n')}\nFIM`;
export const como = nome => `git -c user.name=${nome} -c user.email=${nome.toLowerCase()}@centro.local`;

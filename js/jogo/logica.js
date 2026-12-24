// Raven.sh: regras puras (sem tela), testadas no Node: nível da missão, XP e a explicação
// em português das mensagens do terminal, que ficam em inglês como num Linux de verdade.

// Nível da missão (rubrica do GDD): 1 Reconhecer: concluiu, mas abriu algum exemplo completo;
// 2 Aplicar: sem exemplo completo; 3 Transferir: e resolveu a transferência sem exemplo completo.
export function nivel(reg, totalEtapas) {
  if (!reg || !reg.concluida) return 0;
  const etapas = Object.values(reg.etapas || {});
  if (etapas.length < totalEtapas) return 0;
  if (etapas.some(e => e.demo)) return 1;
  return reg.transf && !reg.transf.demo ? 3 : 2;
}

// XP: 10 por etapa, 20 pela transferência, só na primeira vez. XP não libera nada.
export function xp(reg) {
  if (!reg) return 0;
  return Object.keys(reg.etapas || {}).length * 10 + (reg.transf ? 20 : 0);
}

// Cada regra recebe a linha de erro e devolve { pt, en } com o que ela quer dizer e o que tentar.
const ERROS = [
  [/broke the simulator/, () => ({ pt: 'Esse comando derrubou o simulador: o defeito é do laboratório, seu trabalho está guardado. Escreva de outro jeito e siga.', en: 'That command crashed the simulator: the fault is the lab\'s, and your work is safe. Write it another way and carry on.' })],
  [/this command is not available in the lab/, () => ({ pt: 'Esse comando existe de verdade, mas o laboratório ainda não faz. Nada foi alterado. Digite help para ver os que ele conhece.', en: 'That command is real, but the lab doesn\'t do it yet. Nothing was changed. Type help to see the ones it knows.' })],
  [/is not available in the lab/, () => ({ pt: 'Essa opção existe no Linux, mas o laboratório ainda não faz. Nada foi alterado: tente de outro jeito ou digite help para ver o que ele entende.', en: 'That option exists on Linux, but the lab doesn\'t do it yet. Nothing was changed: try another way or type help to see what it understands.' })],
  [/^(?:bash: |sh: )?(?:line \d+: )?(\S+): (?:command )?not found/, m => ({ pt: `O terminal não conhece o comando “${m[1]}”. Confira a grafia (letras minúsculas contam) ou digite help para ver os comandos do laboratório.`, en: `The terminal doesn't know the command “${m[1]}”. Check the spelling (lower case matters) or type help to see the lab's commands.` })],
  [/['‘ ]\/proc\b.*No such file/, () => ({ pt: 'O laboratório não mostra a pasta /proc. O que ela traria está em ps, em ss e em lsof.', en: 'The lab does not show the /proc folder. What it would hold is in ps, ss and lsof.' })],
  [/No such file or directory/, () => ({ pt: 'Esse caminho não existe a partir de onde você está. Use pwd para ver onde está e ls para ver o que há aqui. Caminhos sem / no começo são relativos à pasta atual.', en: 'That path doesn\'t exist from where you are. Use pwd to see where you are and ls to see what\'s here. Paths without a leading / are relative to the current folder.' })],
  // ferramentas do turno da noite
  [/no space left on device/i, () => ({ pt: 'O disco encheu. df -h mostra qual partição; du -xh --max-depth=1 / | sort -h mostra o que ocupa.', en: 'The disk is full. df -h shows which partition; du -xh --max-depth=1 / | sort -h shows what takes the space.' })],
  [/address already in use/i, () => ({ pt: 'Outro programa já usa essa porta. ss -ltnp (com sudo, para ver o nome) mostra quem é.', en: 'Another program already uses that port. ss -ltnp (with sudo, to see the name) shows which one.' })],
  [/unbound variable/, () => ({ pt: 'O script usou uma variável que ninguém definiu, e o set -u parou ali em vez de seguir com vazio.', en: 'The script used a variable nobody set, and set -u stopped there instead of carrying on with an empty value.' })],
  [/\[rejected\].*fetch first|\(non-fast-forward\)/, () => ({ pt: 'O remoto tem commits que você ainda não tem. Traga-os (git fetch), leia, junte e só então envie de novo. Não force.', en: 'The remote has commits you don\'t have yet. Bring them (git fetch), read them, integrate, and only then push again. Don\'t force it.' })],
  [/GH006|protected branch/, () => ({ pt: 'Essa branch é protegida: mudança só entra por pull request.', en: 'That branch is protected: changes only get in through a pull request.' })],
  [/no upstream branch/, () => ({ pt: 'O Git não sabe para qual branch do remoto enviar. Na primeira vez: git push -u origin nome-da-branch.', en: 'Git doesn\'t know which remote branch to push to. The first time: git push -u origin branch-name.' })],
  [/bad address|could not resolve host/i, () => ({ pt: 'O nome não foi encontrado na rede: quem pede não enxerga ninguém chamado assim. Confira o nome e se os dois estão na mesma rede.', en: 'The name wasn\'t found on the network: whoever is asking can\'t see anyone called that. Check the name and that both are on the same network.' })],
  [/connection refused/i, () => ({ pt: 'A máquina respondeu, mas ninguém escuta nessa porta. Ou o programa não está no ar, ou a porta é outra.', en: 'The machine answered, but nobody is listening on that port. Either the program is down or the port is a different one.' })],
  [/pull access denied|manifest unknown/, () => ({ pt: 'Não existe imagem com esse nome e essa etiqueta. Confira a grafia e a tag.', en: 'There is no image with that name and tag. Check the spelling and the tag.' })],
  [/is already in use by container/, () => ({ pt: 'Já existe um contêiner com esse nome, mesmo parado. docker ps -a mostra; docker rm nome libera.', en: 'A container with that name already exists, even if stopped. docker ps -a shows it; docker rm name frees it.' })],
  [/strict decoding error|unknown field/, () => ({ pt: 'O manifesto tem um campo que não existe nesse lugar: quase sempre é grafia, maiúscula ou recuo.', en: 'The manifest has a field that doesn\'t exist there: it is nearly always spelling, a capital letter or indentation.' })],
  [/does not match template/, () => ({ pt: 'O selector precisa procurar as mesmas labels que o modelo do pod carrega.', en: 'The selector has to look for the same labels the pod template carries.' })],
  [/error converting YAML|yaml:/, () => ({ pt: 'O arquivo não é YAML válido. Olhe a linha indicada e a de cima: recuo com espaços (nunca Tab) e dois-pontos seguidos de espaço.', en: 'The file is not valid YAML. Look at the line it names and the one above: indent with spaces (never Tab) and put a space after the colon.' })],
  [/Permission denied/, () => ({ pt: 'Permissão negada: o seu usuário não tem o direito de fazer isso com esse arquivo. Veja as permissões com ls -l. Um script precisa do x (executar): chmod +x arquivo.', en: 'Permission denied: your user isn\'t allowed to do that with this file. Check the permissions with ls -l. A script needs x (execute): chmod +x file.' })],
  [/Operation not permitted/, () => ({ pt: 'Operação não permitida: esse processo ou arquivo pertence a outro usuário. Só o dono (ou o administrador, com sudo) pode mexer nele.', en: 'Operation not permitted: that process or file belongs to another user. Only the owner (or the administrator, with sudo) can touch it.' })],
  [/Is a directory/, () => ({ pt: 'Isso é uma pasta, não um arquivo. Para ver o que tem dentro use ls; para apagar uma pasta com conteúdo, rm -r.', en: 'That\'s a folder, not a file. To see what\'s inside use ls; to delete a folder with content, rm -r.' })],
  [/Not a directory/, () => ({ pt: 'Esse caminho é um arquivo, não uma pasta: não dá para entrar nele com cd.', en: 'That path is a file, not a folder: you can\'t cd into it.' })],
  [/Directory not empty/, () => ({ pt: 'A pasta não está vazia. rmdir só apaga pasta vazia; para apagar com tudo dentro, rm -r (com cuidado).', en: 'The folder isn\'t empty. rmdir only removes empty folders; to remove it with everything inside, rm -r (carefully).' })],
  [/missing operand/, () => ({ pt: 'Faltou dizer em qual arquivo ou pasta o comando deve agir.', en: 'You didn\'t say which file or folder the command should act on.' })],
  [/not a git repository/, () => ({ pt: 'Esta pasta não é um repositório Git. Entre na pasta do projeto com cd ou crie o repositório com git init.', en: 'This folder isn\'t a Git repository. Move into the project folder with cd or create the repository with git init.' })],
  [/nothing to commit/, () => ({ pt: 'Não há nada preparado para registrar. Primeiro mude algo e prepare com git add; depois git commit.', en: 'There\'s nothing staged to record. First change something and stage it with git add; then git commit.' })],
  [/needs a message/, () => ({ pt: 'Todo commit precisa de uma mensagem curta dizendo o que mudou: git commit -m "o que mudou".', en: 'Every commit needs a short message saying what changed: git commit -m "what changed".' })],
  [/CONFLICT/, () => ({ pt: 'Conflito: as duas branches mudaram a mesma linha, e o Git não sabe qual versão fica. Abra o arquivo (nano), escolha o texto final, apague as marcas <<<<<<< ======= >>>>>>>, depois git add e git commit.', en: 'Conflict: both branches changed the same line and Git can\'t tell which version wins. Open the file (nano), choose the final text, delete the markers <<<<<<< ======= >>>>>>>, then git add and git commit.' })],
  [/unmerged files|still has conflict markers/, () => ({ pt: 'Ainda há conflito para resolver. Edite o arquivo, tire as marcas <<<<<<< ======= >>>>>>> e prepare com git add.', en: 'There\'s still a conflict to resolve. Edit the file, remove the markers <<<<<<< ======= >>>>>>> and stage it with git add.' })],
  [/would be overwritten/, () => ({ pt: 'Você tem mudanças ainda não registradas que se perderiam. Registre-as com git add e git commit antes de trocar de branch ou juntar.', en: 'You have unrecorded changes that would be lost. Record them with git add and git commit before switching branches or merging.' })],
  [/invalid reference|not a valid object name/, () => ({ pt: 'Essa branch não existe. Veja as que existem com git branch; para criar uma nova, git switch -c nome.', en: 'That branch doesn\'t exist. List them with git branch; to create a new one, git switch -c name.' })],
  [/pathspec/, () => ({ pt: 'O Git não achou esse arquivo ou essa branch. Confira o nome com ls ou git status.', en: 'Git couldn\'t find that file or branch. Check the name with ls or git status.' })],
  [/no commits yet/, () => ({ pt: 'O repositório ainda não tem nenhum commit. Faça o primeiro com git add e git commit.', en: 'The repository has no commits yet. Make the first one with git add and git commit.' })],
  [/Cannot delete branch/, () => ({ pt: 'Não dá para apagar a branch em que você está. Troque para outra com git switch antes.', en: 'You can\'t delete the branch you\'re on. Switch to another with git switch first.' })],
  [/syntax error/, () => ({ pt: 'O terminal não entendeu a linha. Confira aspas, o > e o que vem depois dele.', en: 'The terminal couldn\'t parse the line. Check quotes, the > and what follows it.' })],
  [/depends on/, () => ({ pt: 'Esse serviço depende de outro que ainda não foi aplicado. Aplique primeiro a dependência.', en: 'This service depends on another that hasn\'t been applied yet. Apply the dependency first.' })],
];

export function explicarErro(linha) {
  const texto = String(linha || '');
  for (const [re, f] of ERROS) { const m = texto.match(re); if (m) return f(m); }
  return null;
}

# Raven.sh

**Command your world.**

Raven.sh é o jogo da [Code Fauna](https://yucavalcante.com/code-fauna/) para aprender **Linux, Git e DevOps**. Um centro de computação antigo guarda projetos que precisam ser recuperados, reorganizados e colocados em operação. Raven, o corvo curador dos sistemas, guia a exploração de arquivos, processos, históricos de código e entregas automatizadas.

> Situação: **jogável.** Os 10 mundos do GDD e o projeto final estão no ar: 11 consoles, cada um com lição curta, missão no terminal simulado e um caso de transferência. Junto do curso há o **turno da noite**, o nível avançado, com 14 chamados. No total são 11 missões do curso e 14 chamados avançados.

Jogo: <https://yucavalcante.com/raven-sh/> · Ementa: <https://yucavalcante.com/raven-sh/ementa/>

## Ementa

| Ato | Mundo | Competência |
|---|---|---|
| 1 · Reativação | 01 Terminal | Shell, caminhos e navegação |
| | 02 Files | Arquivos, diretórios e permissões |
| 2 · Automação | 03 Processes | Processos, sinais e estado |
| | 04 Scripts | Automação de tarefas |
| 3 · Colaboração | 05 History | Git, commits e diffs |
| | 06 Branches | Branches, merges e conflitos |
| 4 · Entrega | 07 Build | Testes e integração contínua |
| | 08 Release | Entrega contínua e rollback |
| | 09 Containers | Docker, imagens e containers |
| | 10 Operations | Kubernetes introdutório e infraestrutura como código |

### Nível avançado: turno da noite

| Chamado | Tema |
|---|---|
| 01 Onde foi que falhou? | ler log com grep e pipe |
| 02 As dez linhas que contam | contar e ordenar com sort, uniq, cut e find |
| 03 A pasta da equipe | dono, grupo e quem consegue entrar |
| 04 O serviço que não sobe | systemctl, journalctl, disco e porta |
| 05 O script que falha direito | conferir entrada, código de saída e cron |
| 06 Desfazer sem pânico | restore, amend, revert, stash e reflog |
| 07 O que não entra no Git | .gitignore, arquivo já rastreado e senha vazada |
| 08 O repositório dos outros | clone, push recusado, fetch, pull e pull request |
| 09 A revisão da Patch | ler um diff, pedir mudança e resolver conflito de regra |
| 10 A esteira de verdade | log do GitHub Actions, YAML e o teste que faltava |
| 11 Dois contêineres conversando | Dockerfile, rede entre contêineres, compose e volume |
| 12 O pod que reinicia sem parar | manifesto, sondas, diagnóstico e volta no Kubernetes |
| 13 O arquivo é a verdade | divergência entre o declarado e o que está no ar |
| 14 Plantão no Farol | um incidente do começo ao fim, sem roteiro |

Cada chamado abre quando o console da mesma matéria é ligado no curso. O turno tem progresso próprio e acende o selo "Nível avançado", sem mudar as 11 missões nem a regra do certificado.

Nenhum comando do jogo toca a máquina de quem joga: tudo acontece num laboratório simulado, que pode ser reiniciado a qualquer momento.

A referência oficial é o [GDD do Raven.sh](https://github.com/YUCAVALCANTE/code-fauna/blob/main/docs/gdd/raven-sh.md) e o [documento mestre](https://github.com/YUCAVALCANTE/code-fauna/blob/main/docs/documento-mestre.md). Mudanças de escopo ou identidade são registradas em [decisoes/](https://github.com/YUCAVALCANTE/code-fauna/tree/main/decisoes) no repositório da coleção.

## Como o jogo funciona

- **Sala:** o centro de computação desligado, com Raven pousado no monitor. Primeira visita: "Começar a jornada" ou "Já sei um pouco" (diagnóstico que liga vários consoles de uma vez).
- **Consoles (mapa):** uma trilha de monitores CRT ligados por um cabo que acende conforme o progresso, com as placas dos quatro atos. Cada console é um mundo; o 11º é o projeto final.
- **Lição:** a ideia, um exemplo comentado e uma pergunta para conferir, dentro de um monitor.
- **Missão:** uma estação de trabalho com o personagem pousado no monitor. Na tela, dois painéis como no tmux: o terminal (com objetivos que se marcam sozinhos) e o estado do laboratório (árvore de arquivos, Git com grafo, processos, serviço, containers, cluster). Etapas de previsão, terminal, escolha e ordenar. Pistas em degraus saem impressas embaixo do monitor; a última é o exemplo completo. No fim, a transferência: um caso novo, sem copiar.
- **Turno da noite:** cada chamado tem uma lição curta e etapas de investigação, conserto e conferência num laboratório mais completo.
- **Revisão espaçada** (Leitner), meta semanal, 10 conquistas num painel de lâmpadas, caderno de comandos, certificado com código pela conta Code Fauna.
- **Laboratório isolado:** `js/jogo/shell.js` simula shell, arquivos e permissões, processos e sinais, scripts (`if`, `for`, `$1`), Git (commit, branch, merge, conflito, tag), esteira de CI, release e rollback, Docker e Kubernetes. Nada toca a máquina de quem joga.
- **Laboratório do turno:** `js/jogo/lab/` vai mais fundo (`sed`, `awk`, `systemctl`, `journalctl`, Git com remoto, GitHub Actions, compose, `kubectl`). Só é carregado quando alguém abre um chamado, e os testes comparam a saída com as ferramentas de verdade.

## Estrutura

```
index.html                 o jogo (SPA sem build; bloco de SEO gerado)
ementa/index.html          página do curso (ementa) em PT/EN
aulas/<slug>/index.html    uma página por console, para busca (gerada)
conteudo/                  mundos.json, diagnostico.json e missoes/m01..m11.json (fonte do conteúdo)
conteudo/avancado/         turno.json e t01..t14.json, gerados a partir de ferramentas/turno/
js/jogo/                   app (rotas e telas), motor (lição e missão), shell (laboratório), terminal, painel,
                           mascote, cena, revisão, conquistas, estado, conta (Supabase), métricas, certificado
js/jogo/lab/               laboratório do turno da noite
css/jogo.css               tema CRT do jogo; css/raven.css é o da ementa
fontes/                    IBM Plex Mono e VT323 servidas localmente (licenças OFL junto)
supabase/esquema.sql       tabela progresso_sh com regras por linha e a linha do certificado
ferramentas/               gerar_paginas.mjs (SEO, aulas e sitemap), gerar_turno.mjs (chamados de turno/),
                           gerar_imagens.mjs (ícone e imagem de compartilhamento),
                           arte/ (Blender: salas e aves em retículo de fósforo, em img/fosforo/)
testes/                    verificar, shell.test, conteudo.test, turno.test, estado.test, lab_real, git_real,
                           lab_entrega, docker_real, kube_real, acessibilidade, e2e/jogar, e2e/turno
docs/telas/                capturas das telas (computador e celular)
```

Site estático, sem build. Para ver localmente:

```sh
mkdir -p code-fauna/js && echo "" > code-fauna/js/medicao.js   # contador comum do hub, vazio no local
python3 -m http.server 8000
# abra http://localhost:8000/
```

Verificações (também rodam no GitHub Actions, jobs "conteudo", "laboratorio" e "acessibilidade"):

```sh
node testes/verificar.mjs          # traduções, links locais, CSP e manifesto
node testes/shell.test.mjs         # o laboratório simulado
node testes/conteudo.test.mjs      # toda solução das missões cumpre os objetivos
node ferramentas/gerar_turno.mjs --conferir     # chamados gerados em dia (a fonte é ferramentas/turno/)
node testes/turno.test.mjs         # as soluções resolvem os 14 chamados
node testes/lab_real.test.mjs      # laboratório do turno igual ao bash e às ferramentas (idem git_real e lab_entrega)
node testes/estado.test.mjs        # progresso antigo, no meio e completo
node ferramentas/gerar_paginas.mjs --conferir   # páginas geradas em dia (rode sem --conferir depois de mudar o conteúdo)
node testes/acessibilidade.mjs http://localhost:8000/
node testes/e2e/jogar.mjs http://localhost:8000/   # joga os 11 consoles do começo ao certificado
node testes/e2e/turno.mjs http://localhost:8000/   # joga os 14 chamados do turno da noite
```

## Acessibilidade

Filtro CRT, sons e animações desligáveis (animações desligadas automaticamente com "reduzir movimento"), terminal com histórico, Tab e teclas de atalho na tela, objetivos anunciados para leitores de tela, navegação por teclado e textos em PT e EN. Auditoria automática em todas as telas: ver [ACESSIBILIDADE.md](ACESSIBILIDADE.md). São metas a testar com pessoas, não declarações de conformidade.

## Licenças

- Código: [AGPL-3.0](LICENSE)
- Conteúdo (textos, missões, personagens, arte): [CC BY-NC-SA 4.0](LICENSE-CONTEUDO)
- Nomes e logos: [política de marca da Code Fauna](https://github.com/YUCAVALCANTE/code-fauna/blob/main/MARCA.md)

---

## English

Raven.sh is the [Code Fauna](https://yucavalcante.com/code-fauna/) game for learning **Linux, Git and DevOps** in a simulated terminal: ten worlds in four acts, from the shell to infrastructure as code. No command ever touches the player's real machine. The game is playable: 11 consoles (10 worlds and a final project), each with a short lesson, a mission in the simulated terminal and a transfer case. Alongside the course there is the night shift, an advanced level with 14 calls (logs, services, remote Git, CI, containers and a cluster). Code under AGPL-3.0, content under CC BY-NC-SA 4.0, names and logos under the Code Fauna trademark policy.

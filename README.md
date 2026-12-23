# Raven.sh

**Command your world.**

Raven.sh é o jogo da [Code Fauna](https://yucavalcante.com/code-fauna/) para aprender **Linux, Git e DevOps**. Um centro de computação antigo guarda projetos que precisam ser recuperados, reorganizados e colocados em operação. Raven, o corvo curador dos sistemas, guia a exploração de arquivos, processos, históricos de código e entregas automatizadas.

> Situação: **jogável.** Os 10 mundos do GDD e o projeto final estão no ar: 11 consoles, cada um com lição curta, missão no terminal simulado e um caso de transferência.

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

Nenhum comando do jogo toca a máquina de quem joga: tudo acontece num laboratório simulado, que pode ser reiniciado a qualquer momento.

A referência oficial é o [GDD do Raven.sh](https://github.com/YUCAVALCANTE/code-fauna/blob/main/docs/gdd/raven-sh.md) e o [documento mestre](https://github.com/YUCAVALCANTE/code-fauna/blob/main/docs/documento-mestre.md). Mudanças de escopo ou identidade são registradas em [decisoes/](https://github.com/YUCAVALCANTE/code-fauna/tree/main/decisoes) no repositório da coleção.

## Como o jogo funciona

- **Sala:** o centro de computação desligado, com Raven pousado no monitor. Primeira visita: "Começar a jornada" ou "Já sei um pouco" (diagnóstico que liga vários consoles de uma vez).
- **Consoles (mapa):** uma trilha de monitores CRT ligados por um cabo que acende conforme o progresso, com as placas dos quatro atos. Cada console é um mundo; o 11º é o projeto final.
- **Lição:** a ideia, um exemplo comentado e uma pergunta para conferir, dentro de um monitor.
- **Missão:** uma estação de trabalho com o personagem pousado no monitor. Na tela, dois painéis como no tmux: o terminal (com objetivos que se marcam sozinhos) e o estado do laboratório (árvore de arquivos, Git com grafo, processos, serviço, containers, cluster). Etapas de previsão, terminal, escolha e ordenar. Pistas em degraus saem impressas embaixo do monitor; a última é o exemplo completo. No fim, a transferência: um caso novo, sem copiar.
- **Revisão espaçada** (Leitner), meta semanal, 10 conquistas num painel de lâmpadas, caderno de comandos, certificado com código pela conta Code Fauna.
- **Laboratório isolado:** `js/jogo/shell.js` simula shell, arquivos e permissões, processos e sinais, scripts (`if`, `for`, `$1`), Git (commit, branch, merge, conflito, tag), esteira de CI, release e rollback, Docker e Kubernetes. Nada toca a máquina de quem joga.

## Estrutura

```
index.html                 o jogo (SPA sem build; bloco de SEO gerado)
ementa/index.html          página do curso (ementa) em PT/EN
aulas/<slug>/index.html    uma página por console, para busca (gerada)
conteudo/                  mundos.json, diagnostico.json e missoes/m01..m11.json (fonte do conteúdo)
js/jogo/                   app (rotas e telas), motor (lição e missão), shell (laboratório), terminal, painel,
                           mascote, cena, revisão, conquistas, estado, conta (Supabase), métricas, certificado
css/jogo.css               tema CRT do jogo; css/raven.css é o da ementa
fontes/                    IBM Plex Mono e VT323 servidas localmente (licenças OFL junto)
supabase/esquema.sql       tabela progresso_sh com regras por linha e a linha do certificado
ferramentas/               gerar_paginas.mjs (SEO, aulas e sitemap), gerar_imagens.mjs (ícone e imagem de compartilhamento),
                           arte/ (Blender: salas e aves em retículo de fósforo, em img/fosforo/)
testes/                    verificar, shell.test, conteudo.test, acessibilidade, e2e/jogar
docs/telas/                capturas das telas (computador e celular)
```

Site estático, sem build. Para ver localmente:

```sh
mkdir -p code-fauna/js && echo "" > code-fauna/js/medicao.js   # contador comum do hub, vazio no local
python3 -m http.server 8000
# abra http://localhost:8000/
```

Verificações (também rodam no GitHub Actions, job "conteudo" e job "acessibilidade"):

```sh
node testes/verificar.mjs          # traduções, links locais, CSP e manifesto
node testes/shell.test.mjs         # o laboratório simulado
node testes/conteudo.test.mjs      # toda solução das missões cumpre os objetivos
node ferramentas/gerar_paginas.mjs --conferir   # páginas geradas em dia (rode sem --conferir depois de mudar o conteúdo)
node testes/acessibilidade.mjs http://localhost:8000/
node testes/e2e/jogar.mjs http://localhost:8000/   # joga os 11 consoles do começo ao certificado
```

## Acessibilidade

Filtro CRT, sons e animações desligáveis (animações desligadas automaticamente com "reduzir movimento"), terminal com histórico, Tab e teclas de atalho na tela, objetivos anunciados para leitores de tela, navegação por teclado e textos em PT e EN. Auditoria automática em todas as telas: ver [ACESSIBILIDADE.md](ACESSIBILIDADE.md). São metas a testar com pessoas, não declarações de conformidade.

## Licenças

- Código: [AGPL-3.0](LICENSE)
- Conteúdo (textos, missões, personagens, arte): [CC BY-NC-SA 4.0](LICENSE-CONTEUDO)
- Nomes e logos: [política de marca da Code Fauna](https://github.com/YUCAVALCANTE/code-fauna/blob/main/MARCA.md)

---

## English

Raven.sh is the [Code Fauna](https://yucavalcante.com/code-fauna/) game for learning **Linux, Git and DevOps** in a simulated terminal: ten worlds in four acts, from the shell to infrastructure as code. No command ever touches the player's real machine. The game is playable: 11 consoles (10 worlds and a final project), each with a short lesson, a mission in the simulated terminal and a transfer case. Code under AGPL-3.0, content under CC BY-NC-SA 4.0, names and logos under the Code Fauna trademark policy.

# Raven.sh

**Command your world.**

Raven.sh é o jogo da [Code Fauna](https://yucavalcante.com/code-fauna/) para aprender **Linux, Git e DevOps**. Um centro de computação antigo guarda projetos que precisam ser recuperados, reorganizados e colocados em operação. Raven, o corvo curador dos sistemas, guia a exploração de arquivos, processos, históricos de código e entregas automatizadas.

> Situação: **em construção.** Por enquanto o site mostra a ementa do curso. O jogo ainda não foi lançado.

Site: <https://yucavalcante.com/raven-sh/>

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

## Estrutura

```
index.html            página da ementa (PT/EN)
404.html              página de erro no tema do terminal
css/raven.css         tema CRT: paleta do GDD, filtro desligável, alto contraste
js/i18n.js            troca PT/EN (mesma chave de idioma do hub)
js/preferencias.js    painel Exibição: CRT, animações, contraste, tamanho do texto
js/efeitos.js         boot do terminal, digitação, revelar ao rolar, filtro por ato
img/                  corvo em traço vetorial, favicon, ícone e imagem de compartilhamento
ferramentas/          gerar_corvo.py (corvo, favicon e versão animada da página) e gerar_imagens.mjs (PNG)
testes/verificar.mjs  traduções completas, links locais e manifesto
```

Site estático, sem build. Para ver localmente:

```sh
python3 -m http.server 8000
# abra http://localhost:8000/
```

Verificações (também rodam no GitHub Actions):

```sh
node testes/verificar.mjs
```

## Acessibilidade

Filtro CRT e animações desligáveis (e desligados automaticamente com "reduzir movimento" no sistema), alto contraste, tamanho de texto ajustável, navegação por teclado e textos alternativos em PT e EN. São metas a testar com pessoas, não declarações de conformidade.

## Licenças

- Código: [AGPL-3.0](LICENSE)
- Conteúdo (textos, missões, personagens, arte): [CC BY-NC-SA 4.0](LICENSE-CONTEUDO)
- Nomes e logos: [política de marca da Code Fauna](https://github.com/YUCAVALCANTE/code-fauna/blob/main/MARCA.md)

---

## English

Raven.sh is the [Code Fauna](https://yucavalcante.com/code-fauna/) game for learning **Linux, Git and DevOps** in a simulated terminal: ten worlds in four acts, from the shell to infrastructure as code. No command ever touches the player's real machine. The site currently shows the course syllabus; the game is under construction. Code under AGPL-3.0, content under CC BY-NC-SA 4.0, names and logos under the Code Fauna trademark policy.

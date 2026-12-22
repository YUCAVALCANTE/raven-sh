# Auditoria de UI/UX do Raven.sh

Régua da coleção: cada tela tem que parecer **um lugar, não um formulário**. A identidade da ementa (o centro de computação antigo, monitor CRT com brilho de fósforo, Raven pousado no monitor) vale para todas as telas de dentro do jogo. Capturas em `docs/telas/` (computador 1280 × 900 e celular 390 × 844).

| Tela | Como ficou | Captura |
|---|---|---|
| Sala | O centro desligado: monitor grande com o boot digitado, Raven pousado em cima, Patch e Relay nos cantos, LEDs piscando e o placar como a barra de status do terminal. | [computador](docs/telas/sala.png) · [celular](docs/telas/sala-celular.png) |
| Consoles (mapa) | Uma trilha de monitores CRT em zigue-zague, ligados por um cabo que acende até o console atual; placas penduradas marcam os atos; Raven pousa no console da vez; as conquistas são lâmpadas num rack. | [computador](docs/telas/mapa.png) · [celular](docs/telas/mapa-celular.png) |
| Lição | Dentro de um monitor, com o personagem do console pousado em cima; as seções aparecem como `cat` de arquivos no terminal. | [computador](docs/telas/licao.png) · [celular](docs/telas/licao-celular.png) |
| Missão (terminal e previsão) | Estação de trabalho: o personagem pousado no monitor fala num balão; dentro da tela, dois painéis como no tmux (terminal à esquerda, estado à direita) e a barra de status verde com a contagem do pedido; botões físicos com LED embaixo da tela; as pistas saem impressas em papel de formulário contínuo. | [terminal](docs/telas/terminal.png) · [previsão](docs/telas/previsao.png) · [celular](docs/telas/terminal-celular.png) |
| Escolha e ordenar | No monitor de leitura; alternativas como menu de terminal (`[A]`), ordenar como editor com números de linha. | [ordenar](docs/telas/ordenar.png) · [celular](docs/telas/ordenar-celular.png) |
| Fim da missão | Raven comemora com confete de pixels e fala num balão; a conquista nova acende como uma lâmpada; o caderno vem como `caderno.txt`. | [computador](docs/telas/fim.png) · [celular](docs/telas/fim-celular.png) |
| Revisão, diagnóstico, certificado | Também dentro do monitor com Raven pousado. | [revisão](docs/telas/revisao.png) · [celular](docs/telas/revisao-celular.png) |

## Decisões

- Nenhuma grade de cartões: o mapa é um caminho, as conquistas são lâmpadas, as alternativas são linhas de menu.
- Uma ação principal fixa embaixo (Seguir) e o progresso da missão no topo, um passo por vez.
- O efeito CRT, os sons e o movimento podem ser desligados em Ajustes; "reduzir movimento" do sistema desliga as animações.
- Mensagens de erro do terminal vêm com uma linha em âmbar explicando o erro em português simples (`js/jogo/logica.js`).

## Ainda a observar com pessoas

- Se a dica em degraus chega cedo ou tarde demais nas missões de Git (06) e Kubernetes (10).
- Se quem nunca viu um terminal entende o painel de estado sem explicação.

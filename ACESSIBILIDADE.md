# Acessibilidade do Raven.sh

Este arquivo registra o que já foi conferido, o que foi corrigido e o que ainda falta. Ele **não é uma declaração de conformidade** com a WCAG: é o registro de uma auditoria automática e de conferências à mão, no mesmo padrão do Silk.web.

## Auditoria automática de 13/12/2026

**Como foi feita:** axe-core 4.14 no Chromium (Playwright), com as regras WCAG 2.0, 2.1 e 2.2 A/AA e as boas práticas do axe. Rodou em três tamanhos: computador (1280 × 900), celular emulado (iPhone 13) e tela estreita de 320 px. Além do axe, o teste confere a rolagem horizontal (reflow, WCAG 1.4.10) e os alvos de toque menores que 24 px (WCAG 2.5.8; links no meio do texto são exceção). O script está em `testes/acessibilidade.mjs` e roda no GitHub a cada envio e a cada pull request (job "acessibilidade"). O teste roda sem rede externa (sem Supabase e sem CDN), como quem joga sem conta.

**Telas auditadas:** a página do curso (ementa) em português e em inglês, nos temas claro e escuro, e a página 404. O jogo ainda não é jogável; quando for, as telas dele entram no teste.

### O que foi encontrado e corrigido

Antes das correções: 14 apontamentos somando as telas e os três tamanhos.

| Problema | Critério | Correção |
|---|---|---|
| No celular, o botão "⚙ Exibição" escondia o texto com `display: none` e ficava sem nome para leitores de tela | 4.1.2 | O texto continua escondido na tela, mas fica disponível para leitores de tela. |
| O prompt "raven@centro: ~" na barra do monitor tinha contraste baixo (cinza-esverdeado sobre grafite) | 1.4.3 | O texto usa o tom "apagado" da paleta (#A7B5AA), com contraste AA. |
| Em 320 px, a página rolava 24 px para o lado (cartões dos mundos com largura mínima de 320 px, botões do topo e o título "infraestrutura" em fonte monoespaçada) | 1.4.10 | Os cartões encolhem até a largura da tela, o topo quebra linha e títulos longos quebram a palavra. |
| A página 404 não tinha título de nível 1 | 1.3.1 (boa prática) | Título de nível 1 só para leitores de tela. |

**Resultado depois das correções:** 0 problemas em todas as telas, nos três tamanhos.

### Conferido à mão

- Teclado: o foco aparece em todos os links e botões, com o realce em fósforo.
- Movimento e efeito CRT: o painel "Exibição" desliga o efeito de tela antiga, liga alto contraste e troca a fonte; a cena respeita "reduzir movimento" do sistema.

## Auditoria do jogo (22/12/2026)

**Telas auditadas:** sala (primeira visita e com progresso), mapa dos consoles, diagnóstico "Já sei um pouco", lição, cada tipo de etapa da missão (previsão, terminal, escolha, ordenar) antes e depois de responder, fim de missão, revisão, caderno e certificado, em português e em inglês; mais a ementa (temas claro e escuro), uma página de aula e a 404. Três tamanhos: computador, iPhone 13 emulado e 320 px. O teste joga as missões de verdade (`testes/jogador.mjs`), então cada estado é auditado como alguém o veria.

| Problema | Critério | Correção |
|---|---|---|
| Consoles do mapa com nome acessível diferente do texto visível | 2.5.3 | O link usa o próprio texto do monitor como nome. |
| "< Code Fauna" no celular com menos de 24 px de largura | 2.5.8 | Largura mínima de 32 px. |
| Links "anterior/próxima" das aulas pequenos demais | 2.5.8 | Viraram botões de 44 px de altura. |
| Em 320 px, o topo rolava 31 a 39 px para o lado | 1.4.10 | A troca de idioma fica só em Ajustes nessa largura. |
| Blocos de código com rolagem não recebiam foco | 2.1.1 | Recebem foco pelo teclado. |

**Resultado:** 0 problemas em todas as telas, nos três tamanhos.

**Pensado para leitores de tela e teclado:** o terminal é um campo de texto com rótulo (o prompt); a saída fica numa região que pode receber foco; cada objetivo cumprido é anunciado ("Objetivo cumprido: 1 de 2"); a lista de ordenar usa botões "Subir/Descer" com o nome do item e anuncia a nova posição; o personagem e a cena são decorativos (`aria-hidden`); o foco vai para o título de cada etapa.

## Turno da noite (24/12/2026)

**Telas auditadas:** a entrada do turno na sala e no mapa, a lista dos 14 chamados, lição, etapas e fim de chamado, nos mesmos três tamanhos. Uma correção: os blocos do painel que rolam para os lados ou para baixo agora recebem foco pelo teclado (2.1.1). **Resultado:** 0 problemas.

## O que ainda falta

1. Leitor de tela de verdade (NVDA, VoiceOver, TalkBack), principalmente o terminal simulado.
2. Celular real: o teste usa emulação.

## Como rodar

```
python -m http.server 8000
npm i --no-save playwright axe-core
node testes/acessibilidade.mjs http://localhost:8000/
```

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

## O que ainda falta

1. Quando o jogo existir: auditar todas as telas dele (modelo de experiência do Coral.py e do Silk.web) e acrescentar ao teste.
2. Leitor de tela de verdade (NVDA, VoiceOver, TalkBack), principalmente o terminal simulado.
3. Celular real: o teste usa emulação.

## Como rodar

```
python -m http.server 8000
npm i --no-save playwright axe-core
node testes/acessibilidade.mjs http://localhost:8000/
```

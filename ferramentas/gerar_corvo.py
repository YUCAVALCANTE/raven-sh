"""Gera img/raven.svg e img/favicon.svg: o corvo em pixels de fósforo.

Uso: python3 ferramentas/gerar_corvo.py
"""
from pathlib import Path

# . vazio  # corpo (fósforo)  o olho (âmbar)  = bico (papel)  - pena da asa
CORVO = """
.................#####........
...............########.......
..............###o#####===....
.............###########====..
.............##########...==..
............#########.........
..........###########.........
........######--#####.........
......######---######.........
....#######---#######.........
..#######---########..........
.#######--#########...........
######...#########............
####.....########.............
##.........#..#...............
...........#..#...............
..........##.##...............
""".strip().splitlines()
CORVO = [l.ljust(max(map(len, CORVO)), ".") for l in CORVO]

CORES = {"#": "var(--fosforo, #B2D582)", "-": "var(--grafite-claro, #64766D)",
         "o": "var(--ambar, #D8AE63)", "=": "var(--papel, #F2EEE4)"}

RAIZ = Path(__file__).resolve().parent.parent


def retangulos(mapa, cores):
    partes = []
    for y, linha in enumerate(mapa):
        x = 0
        while x < len(linha):
            c = linha[x]
            if c in cores:
                ini = x
                while x < len(linha) and linha[x] == c:
                    x += 1
                partes.append(f'<rect x="{ini}" y="{y}" width="{x - ini}" height="1" fill="{cores[c]}"/>')
            else:
                x += 1
    return "\n  ".join(partes)


def main():
    w, h = len(CORVO[0]), len(CORVO)
    corpo = retangulos(CORVO, CORES)
    (RAIZ / "img/raven.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" shape-rendering="crispEdges">\n  {corpo}\n</svg>\n',
        encoding="utf-8")
    fixas = {k: v.split(", ")[1].rstrip(")") for k, v in CORES.items()}
    corpo_fixo = retangulos(CORVO, fixas)
    (RAIZ / "img/favicon.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -6 {w + 4} {w + 4}" shape-rendering="crispEdges">\n'
        f'  <rect x="-2" y="-6" width="{w + 4}" height="{w + 4}" rx="4" fill="#252D2C"/>\n  {corpo_fixo}\n</svg>\n',
        encoding="utf-8")
    # Versão embutida no index.html, para herdar as cores do tema e piscar o olho.
    pagina = RAIZ / "index.html"
    html = pagina.read_text(encoding="utf-8")
    ini, fim = "<!--CORVO-->", "<!--/CORVO-->"
    a, b = html.index(ini) + len(ini), html.index(fim)
    embutido = corpo.replace('fill="var(--ambar, #D8AE63)"/>', 'fill="var(--ambar, #D8AE63)" class="olho"/>', 1)
    svg = (f'<svg class="corvo" viewBox="0 0 {w} {h}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">'
           f'{embutido.replace(chr(10) + "  ", "")}</svg>')
    pagina.write_text(html[:a] + svg + html[b:], encoding="utf-8")


if __name__ == "__main__":
    main()

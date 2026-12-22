"""Gera o corvo do Raven.sh em traço vetorial de fósforo (como um monitor vetorial antigo).

Saídas:
- img/raven.svg     corvo completo, cores fixas (README, imagem de compartilhamento)
- img/favicon.svg   cabeça do corvo sobre grafite
- ementa/index.html versão embutida entre <!--CORVO--> e <!--/CORVO-->, que herda as
                    cores do tema e é animada pelo CSS (traço que se desenha, olho que pisca)

Uso: python3 ferramentas/gerar_corvo.py
"""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# Silhueta: bico pesado e levemente curvo, penas eriçadas na garganta,
# asas dobradas até a cauda em cunha, pés agarrados ao poleiro.
SILHUETA = (
    "M166 30 C178 25 194 27 210 36 C206 37 203 39 201 42 C192 45 180 47 170 48 "
    "C169 51 171 53 168 55 L165 54 C165 57 166 59 163 61 L160 59 C160 63 160 66 157 69 "
    "C150 84 140 94 126 101 C118 105 110 108 100 110 C88 112 76 114 66 117 "
    "L22 140 L14 136 L18 128 L50 104 C68 84 90 64 110 50 "
    "C122 42 128 30 136 23 C146 15 160 15 166 30 Z"
)
ARESTA_BICO = "M172 38 C184 34 198 34 209 36"
TRACOS = [  # (d, espessura relativa: 1 = traço principal)
    ("M170 48 C182 45 194 42 201 42", .67),                                   # boca
    ("M138 40 C128 50 116 62 104 72 C92 82 80 94 66 106 C60 111 54 116 46 122", 1),  # dorso da asa
    ("M146 58 C136 70 126 80 112 90 C100 98 86 106 72 112", 1),              # borda inferior da asa
    ("M140 46 C138 52 136 56 132 60", .67),                                   # coberteiras
    ("M130 56 C128 62 124 66 120 70", .67),
    ("M120 66 C117 72 113 76 108 80", .67),
    ("M104 84 L74 110", 1),                                                   # primárias
    ("M96 88 L64 114", 1),
    ("M88 92 L56 118", 1),
    ("M50 112 L22 134", .67),                                                 # cauda
]
PERNAS = [
    "M104 108 L108 126", "M118 104 L122 126",
    "M100 128 C104 125 112 125 116 128 M108 126 L104 131",
    "M114 128 C118 125 126 125 130 128 M122 126 L118 131",
]
OLHO = (158, 29)
FILTRO = ('<defs><filter id="brilho-corvo" x="-20%" y="-20%" width="140%" height="140%">'
          '<feGaussianBlur stdDeviation="1.4" result="b"/><feMerge><feMergeNode in="b"/>'
          '<feMergeNode in="SourceGraphic"/></feMerge></filter></defs>')
VIEWBOX = "4 8 214 138"  # inclui a ponta da cauda, que pende abaixo do poleiro (dedos em y=131)


def corvo(fosforo, papel, ambar, fundo, traco=1.5, animado=False, brilho=True):
    """Monta o corvo. Com animado=True cada traço ganha pathLength=1, para o CSS
    desenhar o contorno, e as partes recebem classes."""
    pl = ' pathLength="1"' if animado else ''

    def tr(d, k=1, extra=''):
        return f'<path{pl} d="{d}" stroke-width="{round(traco * k, 2)}"{extra}/>'

    partes = [f'<path{pl} class="corpo" d="{SILHUETA}" fill="{fundo}" stroke-width="{traco}"/>',
              tr(ARESTA_BICO, .75, f' stroke="{papel}"')]
    partes += [tr(d, k) for d, k in TRACOS]
    partes += [tr(d) for d in PERNAS]
    x, y = OLHO
    olho = (f'<g class="olho"><circle cx="{x}" cy="{y}" r="2.4" fill="{ambar}"/>'
            f'<circle cx="{x + .8}" cy="{y - .8}" r=".8" fill="{papel}"/></g>')
    filtro = ' filter="url(#brilho-corvo)"' if brilho else ''
    return (f'<g class="ave"><g class="tracos" fill="none" stroke="{fosforo}" stroke-linejoin="round" '
            f'stroke-linecap="round"{filtro}>{"".join(partes)}</g>{olho}</g>')


def main():
    fixo = corvo("#B2D582", "#F2EEE4", "#D8AE63", "#141B19")
    (RAIZ / "img/raven.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VIEWBOX}">{FILTRO}{fixo}</svg>\n', encoding="utf-8")

    cabeca = corvo("#B2D582", "#F2EEE4", "#D8AE63", "#141B19", traco=4, brilho=False)
    (RAIZ / "img/favicon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="122 10 96 96">'
        '<rect x="122" y="10" width="96" height="96" rx="18" fill="#252D2C"/>'
        f'<g transform="translate(-4 8)">{cabeca}</g></svg>\n', encoding="utf-8")

    embutido = corvo("var(--fosforo)", "var(--papel)", "var(--ambar)", "var(--corvo-corpo)", animado=True)
    svg = f'<svg class="corvo" viewBox="{VIEWBOX}" aria-hidden="true" focusable="false">{FILTRO}{embutido}</svg>'
    pagina = RAIZ / "ementa" / "index.html"
    html = pagina.read_text(encoding="utf-8")
    ini, fim = "<!--CORVO-->", "<!--/CORVO-->"
    a, b = html.index(ini) + len(ini), html.index(fim)
    pagina.write_text(html[:a] + svg + html[b:], encoding="utf-8")


if __name__ == "__main__":
    main()

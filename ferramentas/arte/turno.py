# O turno da noite: o centro cortado ao meio, visto de lado. A superfície com a mata e a entrada, e as salas de baixo,
# uma por chamado. A boca de cada sala coincide com a borda da imagem, para as imagens encostarem como andares de um corte.
from fosforo import *
from salas import F, M, terminal, mesa, cadeira, rolo, fita, caixote, pinheiros, lua, hera, folhas

ALTO = 3.15


def quarto(l=5.04, fundo=3.6, alto=ALTO, luz_='ambar', w=70, xs=(0,), piso='medio'):
    cx(0, fundo / 2, -.1, l + 1, fundo + .4, .1, (F, 'escuro'), 0); n = max(6, int(l / .84)); p = l / n
    for i in range(n):
        for j in range(int(fundo / .84) + 1): cx(-l / 2 + p * (i + .5), .42 + j * .84, -.03, p - .03, .81, .04, ('brilho' if (i + j) % 2 else F, piso if (i + j) % 2 else 'ferro'), .012)
    n = max(3, int(l / 1.3)); p = l / n; [cx(-l / 2 + p * (i + .5), fundo, 0, p - .04, .12, alto, (F, 'grafite'), .02) for i in range(n)]
    for s in (-1, 1): [cx(s * l / 2, .6 + 1.2 * j, 0, .1, 1.16, alto, (F, 'grafite'), .02) for j in range(3)]
    cx(0, fundo / 2, alto, l + 1, fundo + .4, .1, (F, 'escuro'), 0); [cx(0, y, alto - .2, l, .1, .1, (M, 'ferro'), .02) for y in (1.1, 2.6)]
    for x in xs: tubo([(x, 1.3, alto), (x, 1.3, alto - .42)], .012, (F, 'preto'), suave=False); cil(x, 1.3, alto - .66, .3, .22, (M, 'ferro'), .07, chanfro=.01); esf(x, 1.3, alto - .64, .09, ('luz', luz_, 1.6)); foco((x, 1.3, alto - .68), (x, 1.4, 0), w * 9, luz_, 125, .12, .6)
    d = l / 36 * (50 if l < 6 else 32 if l < 12 else 24); camera((0, -d, alto / 2), (0, 5, alto / 2), 50 if l < 6 else 32 if l < 12 else 24); area(0, -d * .7, alto * .8, 22 * l, 3, 'fosforo', (0, 2, 1))


def papel(P, larg=.5, cor='papel', eixo='x'):
    """uma tira contínua de papel seguindo o caminho"""
    S = curva(P, 14); V, f = [], []; d = Vector((larg / 2, 0, 0)) if eixo == 'x' else Vector((0, larg / 2, 0))
    for i, q in enumerate(S): V += [q - d, q + d]; i and f.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
    malha(V, f, (F, cor)); return S


def t01():
    """Onde foi que falhou? A impressora de log despejou metros de papel; uma linha, em âmbar, é a que importa"""
    quarto(xs=(-1.2,)); cx(-1.1, 2.2, 0, 1.5, .9, .95, (F, 'medio'), .06); cx(-1.1, 2.2, .95, 1.3, .7, .36, (F, 'claro'), .1); cil(-1.7, 2.05, 1.3, .1, 1.2, (M, 'papel'), rot=(0, math.radians(90), 0)); [cx(-1.55 + k * .15, 1.73, .6, .07, .03, .07, ('luz', 'ambar' if k == 4 else 'fosforo', 6), .01) for k in range(7)]
    S = papel([(-1.1, 2.0, 1.42), (-1.1, 1.72, 1.5), (-1.1, 1.5, 1.1), (-1.1, 1.36, .35), (-1.0, 1.0, .03), (-.4, .8, .2), (.3, .95, .04), (.9, .75, .32), (1.5, .95, .04), (2.2, .8, .2)], .95)
    papel([(.62, 3.5, 2.75), (.62, 3.46, 1.6), (.62, 3.44, .5)], 1.15); papel([(1.75, 3.5, 2.75), (1.75, 3.46, 1.6), (1.75, 3.44, .5)], .9)
    for x, l in ((.62, .95), (1.75, .72)):
        for k in range(17): c = random.uniform(.35, 1) * l; a = x < 1 and k == 9; cx(x - l / 2 + c / 2, 3.42, 2.56 - k * .118, l if a else c, .012, .062 if a else .03, ('luz', 'ambar', 2) if a else (F, 'ferro'), 0)
    anel(1.02, 3.1, 1.5, .27, .035, (M, 'ambar'), (math.radians(90), 0, 0)); tubo([(1.2, 3.1, 1.3), (1.5, 3.05, .98)], .04, (F, 'madeira')); foco((.6, 1.2, 2.6), (.75, 3.5, 1.5), 170, 'papel', 60, .1, .7)


def t02():
    """As dez linhas que contam: a separadora de cartões, com pilhas em ordem decrescente"""
    quarto(xs=(0,), luz_='fosforo'); cx(0, 2.4, 0, 4.2, .9, .62, (F, 'medio'), .05); cx(0, 2.75, .62, 4.2, .2, 1.9, (F, 'grafite'), .03)
    for k in range(7):
        x = -1.74 + k * .58; h = (1.5, 1.08, .8, .56, .36, .24, .14)[k]; cx(x, 2.3, .62, .46, .62, .03, (M, 'claro'), .01); [cx(x + random.uniform(-.012, .012), 2.3, .66 + i * .045, .38, .5, .036, (F, 'ambar' if k == 0 else 'papel'), .003) for i in range(int(h / .045))]; cx(x, 1.93, .4, .3, .03, .12, ('luz', 'ambar' if k == 0 else 'fosforo', 4 if k < 3 else 1), .01); cx(x + .29, 2.45, .62, .03, .62, 1.7, (M, 'ferro'), .004)
    cx(-1.75, 2.35, 2.55, .7, .5, .22, (F, 'claro'), .05); tubo([(-1.4, 2.4, 2.65), (1.9, 2.4, 2.65)], .03, (M, 'papel')); [cx(1.6 + random.uniform(-.5, .5), .9 + random.uniform(-.4, .4), .02 + i * .012, .34, .2, .008, (F, 'papel'), 0, (0, 0, random.uniform(0, 3))) for i in range(9)]


def t03():
    """A pasta da equipe: a porta com o crachá do grupo, os três ganchos e as chaves"""
    quarto(xs=(1.3,)); cx(-1.2, 3.45, 0, 1.7, .2, 2.55, (M, 'ferro'), .03); cx(-1.2, 3.33, .05, 1.45, .08, 2.35, (F, 'verde'), .02); cx(-1.2, 3.27, 1.35, .72, .04, .62, ('luz', 'fosforo', .9), .02); [cil(-1.42 + k * .22, 3.24, 1.72 - (k % 2) * .05, .075, .03, (F, 'preto'), rot=(math.radians(90), 0, 0), n=20) for k in range(3)]; [cx(-1.42 + k * .22, 3.24, 1.45 - (k % 2) * .05, .17, .03, .2, (F, 'preto'), .05) for k in range(3)]
    cx(-.62, 3.2, 1.0, .16, .14, .26, (M, 'ambar'), .02); cil(-.62, 3.1, 1.15, .035, .05, (F, 'preto'), rot=(math.radians(90), 0, 0)); cx(-1.2, 3.3, 2.66, .5, .08, .14, ('luz', 'fosforo', 3), .02)
    cx(1.25, 3.48, 1.95, 2.0, .06, .3, (F, 'madeira'), .02)
    for k, cor in enumerate(('ambar', 'fosforo', None)):
        x = .6 + k * .65; tubo([(x, 3.42, 2.05), (x, 3.3, 2.02), (x, 3.28, 2.1)], .02, (M, 'papel'))
        if cor: anel(x, 3.26, 1.86, .1, .018, (M, cor if cor == 'ambar' else 'papel'), (math.radians(90), 0, 0)); [(cx(x + d, 3.24, 1.36, .05, .03, .4, (M, cor if cor == 'ambar' else 'claro'), .008), cx(x + d + .05, 3.24, 1.38, .08, .03, .05, (M, 'claro'), 0), cx(x + d + .05, 3.24, 1.48, .06, .03, .05, (M, 'claro'), 0)) for d in (-.05, .06)]
    cx(1.4, 2.5, 0, 1.7, .8, .8, (F, 'medio'), .04)
    for k in range(5): cx(.85 + k * .2, 2.4, .8, .13, .5, .5 + .05 * (k % 2), (F, 'papel' if k % 2 else 'ambar'), .01)
    cx(1.95, 2.45, .8, .5, .4, .07, (F, 'claro'), .02); foco((-1.2, 1, 2.8), (-1.2, 3.4, 1.4), 140, 'fosforo', 60, .1, .7)


def t04():
    """O serviço que não sobe: o gerador parado, com a lâmpada âmbar, e a estante de rolos que lotou e transbordou"""
    quarto(10.08, xs=(-3.1, 2.7), w=80); cil(-3.4, 2.5, .95, .85, 2.1, (F, 'medio'), rot=(0, math.radians(90), 0), n=48, chanfro=.04); cx(-2.35, 2.5, 0, 2.5, 1.2, .2, (M, 'ferro'), .02); [cx(-3.0 + k * .62, 2.5, .2, .16, 1.0, .25, (M, 'ferro'), .02) for k in range(3)]; [anel(-3.15 + k * .42, 2.5, .95, .87, .035, (M, 'claro'), (0, math.radians(90), 0)) for k in range(5)]
    cil(-1.28, 2.5, .95, .5, .3, (M, 'claro'), rot=(0, math.radians(90), 0), n=40); cil(-.98, 2.5, .95, .12, .4, (M, 'papel'), rot=(0, math.radians(90), 0)); cx(-2.35, 2.5, 1.8, .7, .6, .3, (F, 'claro'), .05); esf(-2.35, 2.35, 2.24, .16, ('luz', 'ambar', 6)); ponto(-2.35, 1.6, 2.3, 120, 'ambar', .2)
    tubo([(-3.9, 2.9, 1.6), (-4.2, 3.2, 2.3), (-4.2, 3.4, 3.1)], .13, (M, 'ferro')); cx(-.25, 2.9, 0, .8, .5, 1.75, (F, 'claro'), .05); [cil(-.42 + k * .34, 2.63, 1.4, .13, .04, (F, 'papel'), rot=(math.radians(90), 0, 0)) for k in range(2)]; [cx(-.42 + k * .34, 2.6, 1.4, .016, .01, .11, (F, 'preto'), 0, (0, 1.1, 0)) for k in range(2)]; cx(-.25, 2.64, .75, .5, .03, .3, ('luz', '#86632A', .8), .02)
    # a estante lotada
    for x in (.75, 2.05, 3.35, 4.6): cx(x, 3.0, 0, .08, .8, 2.75, (M, 'ferro'), .01)
    for j in range(5): cx(2.68, 3.0, .08 + j * .62, 3.9, .8, .05, (M, 'claro'), .01)
    for j in range(4):
        for i in range(12): x = .92 + i * .315; cil(x, 2.95, .4 + j * .62, .25, .2, (M if (i + j) % 3 else F, random.choice(['papel', 'claro', 'ambar', 'ferro'])), rot=(0, math.radians(90), 0), n=28, chanfro=.01)
    for k in range(11): cil(random.uniform(.9, 4.3), random.uniform(1.0, 2.2), .03 + .05 * (k % 3), .25, .07, (M, random.choice(['papel', 'claro', 'ambar'])), rot=(random.uniform(-.3, .3), random.uniform(-.3, .3), 0), n=28)
    papel([(3.2, 2.4, 2.3), (3.3, 2.1, 1.2), (3.0, 1.7, .05), (2.2, 1.2, .2), (1.2, 1.4, .04), (.4, 1.0, .16)], .16, 'papel', 'y')


def t05():
    """O script que falha direito: o autômato guarda caixas datadas; a vazia foi recusada, em âmbar"""
    quarto(10.08, xs=(-1.2, 3.2), luz_='fosforo', w=80); cil(-1.2, 2.3, 0, .55, .34, (M, 'ferro')); J = [(-1.2, 2.3, .34), (-1.5, 2.3, 1.5), (-.3, 2.2, 2.35), (.75, 2.1, 1.75)]; tubo(J, [.14, .12, .1, .07], (M, 'ambar')); [esf(*p, .17, (M, 'claro')) for p in J[1:3]]; [tubo([(.75, 2.1, 1.75), (.75 + d, 2.1, 1.56), (.75 + d * .85, 2.1, 1.36)], .035, (M, 'claro')) for d in (-.3, .3)]; caixote(.75, 2.1, .86, .52, .46, 0, 'madeira', 'fosforo')
    for x in (2.2, 3.4, 4.6): cx(x, 3.0, 0, .07, .8, 2.6, (M, 'ferro'), .01)
    for j in range(4): cx(3.4, 3.0, .1 + j * .78, 2.5, .8, .05, (M, 'claro'), .01)
    for j in range(3):
        for i in range(4):
            if (i, j) in ((3, 2), (2, 2)): continue
            caixote(2.52 + (i % 2) * .53 + (i // 2) * 1.2, 2.9, .15 + j * .78, .47, .5, 0, 'madeira' if (i + j) % 3 else 'medio', 'fosforo')
    cx(-3.6, 2.6, 0, 1.9, .9, 1.2, (F, 'medio'), .05); rolo(-4.05, 2.1, 1.65, .36, .8, 'y', 'claro'); rolo(-3.15, 2.1, 1.65, .36, .45, 'y', 'claro'); cx(-3.6, 2.12, 1.12, .5, .1, .18, (M, 'papel'), .02); [cx(-4.25 + k * .16, 2.14, .78, .07, .03, .07, ('luz', 'ambar' if k == 6 else 'fosforo', 6), .01) for k in range(9)]
    papel([(-4.38, 2.08, 1.6), (-3.85, 2.04, 1.2), (-3.35, 2.04, 1.2), (-2.8, 2.08, 1.5), (-2.5, 1.7, .5), (-2.8, 1.1, .04), (-3.6, 1.0, .24), (-4.4, 1.2, .05)], .13, 'papel', 'y')
    cx(1.4, 1.1, 0, .95, .7, .36, (F, 'escuro'), .03); caixote(1.4, 1.1, .36, .62, .5, 8, 'madeira', 'ambar'); ponto(1.4, .3, .9, 50, 'ambar', .2); cil(-.1, 3.5, 2.3, .4, .08, (F, 'papel'), rot=(math.radians(90), 0, 0), n=48); anel(-.1, 3.44, 2.3, .4, .035, (M, 'ambar'), (math.radians(90), 0, 0)); cx(-.1, 3.43, 2.3, .035, .02, .3, (F, 'preto'), 0); cx(-.0, 3.43, 2.28, .22, .02, .04, (F, 'preto'), 0)


def t06():
    """Desfazer sem pânico: a moviola volta o filme quadro a quadro"""
    quarto(xs=(-1.3,)); cx(0, 2.4, 0, 3.7, 1.0, .85, (F, 'medio'), .05); cx(0, 2.4, .85, 3.8, 1.1, .08, (M, 'claro'), .02); rolo(-1.35, 2.5, 1.62, .58, .85, 'y', 'claro'); rolo(1.35, 2.5, 1.62, .58, .4, 'y', 'claro'); [cx(x, 2.62, .93, .1, .1, .7, (M, 'ferro'), .01) for x in (-1.35, 1.35)]
    cx(0, 2.6, .93, 1.0, .5, 1.05, (F, 'grafite'), .06); cx(0, 2.33, 1.1, .8, .03, .66, ('luz', '#6E9A4C', .7), .05); cx(0, 2.3, 1.1, .3, .02, .26, (F, 'preto'), 0); malha([(-.24, 2.29, 1.36), (.24, 2.29, 1.36), (0, 2.29, 1.6)], [(0, 1, 2)], (F, 'preto'))
    tubo([(-1.2, 2.42, 1.08), (-.5, 2.25, 1.0), (.5, 2.25, 1.0), (1.2, 2.42, 1.3)], .025, (F, 'papel')); P = [(1.0 * math.cos(a), 3.42, 2.3 + .42 * math.sin(a)) for a in np.linspace(.35, 2.9, 14)]; tubo(P, .05, ('luz', 'ambar', 2)); malha([(-1.28, 3.42, 2.38), (-.78, 3.42, 2.5), (-1.0, 3.42, 2.1)], [(0, 1, 2)], ('luz', 'ambar', 2))
    [cx(-1.9 + k * .27, 1.5, .02, .22, .3, .006, (F, 'papel' if k % 2 else 'claro'), 0, (0, 0, .15 * k)) for k in range(6)]; [cil(1.0 + k * .2, 2.0, .93, .06, .05, (M, 'ambar' if k == 1 else 'papel')) for k in range(4)]


def t07():
    """O que não entra no Git: a caçamba do que se joga fora, o triturador e o cofre da senha"""
    quarto(xs=(.2,)); cx(-1.35, 2.3, 0, 1.6, 1.1, .95, (M, 'ferro'), .04); cx(-1.35, 1.72, .3, 1.0, .03, .36, ('luz', 'ambar', .7), .02); [tubo([(-1.35 - .15 * s, 1.68, .36), (-1.35 + .15 * s, 1.68, .6)], .025, (F, 'preto'), suave=False) for s in (-1, 1)]
    for k in range(26): esf(-1.35 + random.uniform(-.65, .65), 2.3 + random.uniform(-.4, .4), .95 + random.uniform(0, .34), random.uniform(.1, .17), (F, random.choice(['papel', 'papel', 'claro', 'ambar'])), sub=2, irr=.7)
    cx(1.35, 2.75, 0, 1.75, 1.2, 1.95, (M, 'medio'), .06); cx(1.35, 2.12, .15, 1.45, .06, 1.65, (M, 'claro'), .04); anel(1.35, 2.0, 1.0, .3, .045, (M, 'ambar'), (math.radians(90), 0, 0)); [tubo([(1.35, 2.0, 1.0), (1.35 + math.cos(a) * .3, 2.0, 1.0 + math.sin(a) * .3)], .03, (M, 'ambar'), suave=False) for a in (.5, 2.6, 4.7)]; cil(1.35, 2.08, 1.0, .1, .1, (M, 'papel'), rot=(math.radians(90), 0, 0)); cx(1.9, 2.06, 1.45, .12, .05, .12, ('luz', 'fosforo', 6), .01)
    cx(1.35, 2.7, 1.95, .6, .4, .32, (F, 'grafite'), .04); [papel([(1.1 + k * .1, 2.48, 2.05), (1.1 + k * .1, 2.36, 2.0), (1.1 + k * .1 + random.uniform(-.03, .03), 2.33, 1.9)], .03) for k in range(6)]


def t08():
    """O repositório dos outros: os tubos pneumáticos; duas cápsulas chegaram ao mesmo tempo na mesma boca"""
    quarto(xs=(1.6,), luz_='fosforo')
    for k, x in enumerate((-1.9, -1.2, .55, 1.25, 1.95)): tubo([(x, 3.2, 3.2), (x, 3.2, 1.7), (x, 3.0, 1.25)], .16, (M, 'claro' if k % 2 else 'ferro')); anel(x, 3.2, 2.5, .17, .04, (M, 'ambar'), (0, .0001, 0))
    cx(0, 2.8, 0, 4.6, 1.0, .9, (F, 'medio'), .05); cx(0, 2.6, .9, 4.6, 1.2, .07, (F, 'madeira'), .02); cx(-.35, 3.1, .97, 1.1, .7, 1.25, (F, 'grafite'), .08); cil(-.35, 2.78, 1.62, .36, .1, (M, 'ambar'), rot=(math.radians(90), 0, 0), n=40); cil(-.35, 2.72, 1.62, .27, .1, (F, 'preto'), rot=(math.radians(90), 0, 0), n=40)
    for d, c, g in ((-.62, 'fosforo', .5), (.62, 'ambar', -.5)): cil(-.35 + d, 2.3, 1.25, .13, .5, ('luz', c, 1.2), rot=(0, g * 1.5, 0), n=24); [esf(-.35 + d + math.sin(g * 1.5) * h, 2.3, 1.25 + math.cos(g * 1.5) * h, .135, (M, 'papel'), sub=3) for h in (0, .5)]
    ponto(.3, 1.6, 1.6, 40, 'ambar', .2); ponto(-1, 1.6, 1.6, 40, 'fosforo', .2); [cil(1.0 + k * .32, 2.35, .97, .12, .42, (M, 'claro' if k % 2 else 'ambar'), n=24) for k in range(4)]; [cx(-1.9 + k * .05, 2.3, .97 + k * .02, .5, .36, .015, (F, 'papel'), 0, (0, 0, .12 * k)) for k in range(4)]


def t09():
    """A revisão do Patch: a mesa de luz com a folha aberta e três marcas"""
    quarto(xs=(-1.7, 1.7), w=45); cx(0, 2.3, 0, 3.4, 1.2, .7, (F, 'medio'), .05); cx(0, 3.3, 1.0, 3.3, .12, 1.95, (F, 'claro'), .04); cx(0, 3.22, 1.1, 3.05, .04, 1.72, ('luz', '#B9C2AC', .55), .02)
    for k in range(13):
        y = 2.68 - k * .122; m = k in (3, 7, 10); c = random.uniform(.9, 2.3); cx(-1.35 + c / 2, 3.18, y, c, .012, .038, ('luz', 'ambar', 1.4) if m else (F, 'ferro'), 0); cx(-1.45, 3.18, y, .05, .012, .05, (F, 'verde' if k % 3 else 'madeira'), 0)
        if m: anel(-1.35 + c + .16, 3.15, y + .02, .1, .02, ('luz', 'ambar', 2), (math.radians(90), 0, 0))
    [(cil(x, 2.1, .7, .1, .17, (F, 'papel'), .12), anel(x + .13, 2.1, .79, .055, .015, (F, 'papel'), (math.radians(90), 0, 0))) for x in (-1.2, 1.25)]; tubo([(-.3, 1.95, .73), (.25, 2.1, .73)], .025, (F, 'ambar')); [cx(.55 + .06 * k, 2.2, .7 + .012 * k, .42, .5, .01, (F, 'papel'), 0, (0, 0, .1 * k)) for k in range(4)]; ponto(0, 2.2, 1.9, 60, 'papel', .5)


def t10():
    """A esteira de verdade: a caixa parou no arco que acusou o erro"""
    quarto(xs=(-1.6,), luz_='fosforo', w=55); cx(0, 2.3, .55, 5.2, .9, .16, (F, 'escuro'), .03); [cil(-2.5 + k * .25, 2.3, .7, .06, .84, (M, 'claro'), rot=(math.radians(90), 0, 0), n=16, chanfro=0) for k in range(21)]; cx(0, 1.83, .57, 5.2, .06, .2, (M, 'ambar'), .01); [cx(x, 2.3, 0, .12, .7, .55, (M, 'ferro'), .01) for x in (-2, 0, 2)]
    for x, cor in ((-1.45, 'fosforo'), (.95, 'ambar')): [cx(x, 2.3 + s * .66, .1, .36, .18, 2.0, (F, 'medio'), .05) for s in (-1, 1)]; cx(x, 2.3, 2.1, .4, 1.55, .38, (F, 'medio'), .06); [cx(x + d * .2, 1.53, .5, .03, .03, 1.4, ('luz', cor, 5), 0) for d in (-1, 1)]; cx(x, 1.5, 2.17, .28, .05, .24, ('luz', cor, 4), .02); ponto(x, 1.0, 1.4, 45 if cor == 'fosforo' else 110, cor, .2)
    caixote(-2.2, 2.3, .77, .6, .5, 0, 'madeira', 'fosforo'); caixote(-.3, 2.3, .77, .6, .5, 0, 'madeira', None); caixote(.95, 2.3, .77, .6, .5, 0, 'madeira', 'ambar'); [caixote(1.75 + (k % 2) * .5, 3.2, .42 * (k // 2), .46, .4, random.uniform(-6, 6)) for k in range(4)]


def t11():
    """Dois contêineres conversando: duas caixas de aço ligadas por um cabo, e o tambor do volume embaixo"""
    quarto(xs=(0,))
    for x, c, l, g in ((-1.4, 'verde', 'fosforo', 6), (1.4, 'madeira', 'ambar', -6)):
        def f():
            cx(0, 0, 0, 1.9, 1.3, 1.6, (F, c), .02); [cx(-.86 + k * .143, -.67, .14, .06, .05, 1.32, (F, c), .01) for k in range(13)]; [cx(0, -.67, h, 1.92, .07, .1, (M, 'claro'), .01) for h in (0, 1.5)]; [cx(d * .91, -.67, 0, .1, .07, 1.6, (M, 'claro'), .01) for d in (-1, 1)]; cx(0, -.72, .35, .95, .02, .85, ('luz', l, 1.2), .02); [cx(-.2, -.74, .5 + k * .16, .3 + .12 * (k % 2), .01, .05, (F, 'preto'), 0) for k in range(4)]
        grupo(f, x=x, y=2.5, z=.35, gira=g); ponto(x, 1.0, 1.1, 35, l, .3); [cx(x + d, 2.4, 0, .16, 1.0, .35, (M, 'ferro'), .01) for d in (-.7, .7)]
    tubo([(-.5, 1.75, 1.45), (-.2, 1.5, 1.2), (.2, 1.5, 1.2), (.5, 1.75, 1.45)], .07, ('luz', 'fosforo', 1.6)); [esf(x, 1.78, 1.47, .13, (M, 'papel')) for x in (-.53, .53)]; cil(0, 2.4, 0, .4, .85, (M, 'claro'), n=40, chanfro=.03); [anel(0, 2.4, z, .41, .03, (M, 'ambar'), (0, .0001, 0)) for z in (.2, .45, .7)]; tubo([(.4, 2.4, .5), (.75, 2.0, .3), (.95, 1.9, .5)], .045, (F, 'papel'))


def t12():
    """O pod que reinicia sem parar: três cápsulas; a do meio pisca e volta ao começo"""
    quarto(xs=(-1.9, 1.9), w=40)
    for k, x in enumerate((-1.55, 0, 1.55)):
        q = k == 1; cor = 'ambar' if q else 'fosforo'; cil(x, 2.5, 0, .62, .35, (M, 'ferro'), n=40, chanfro=.03); cil(x, 2.5, .35, .5, 1.35, ('luz', '#5E4720' if q else '#34502F', .75), n=40); [tubo([(x + .54 * math.cos(a), 2.5 + .54 * math.sin(a), .35), (x + .54 * math.cos(a), 2.5 + .54 * math.sin(a), 1.7)], .03, (M, 'claro'), suave=False) for a in np.linspace(0, 6.28, 9)]; cil(x, 2.5, 1.7, .62, .2, (M, 'claro'), n=40, chanfro=.03); esf(x, 2.5, 1.9, .5, (M, 'medio'), (1, 1, .5), sub=4); ponto(x, 1.4, 1.1, 90 if q else 30, cor, .2)
        for j in range(5): cx(x, 1.96, .6 + j * .2, .5 if not q or j < 2 else .14, .02, .07, ('luz', cor, 5), 0)
    P = [(.88 * math.cos(a), 1.6, 1.1 + .98 * math.sin(a)) for a in np.linspace(-1.1, 3.9, 26)]; tubo(P, .035, ('luz', 'ambar', 2)); x, _, z = P[-1]; malha([(x - .2, 1.58, z + .05), (x + .16, 1.58, z + .13), (x + .08, 1.58, z - .26)], [(0, 1, 2)], ('luz', 'ambar', 2))


def t13():
    """O arquivo é a verdade: a planta manda duas torres; na maquete alguém pôs uma terceira"""
    quarto(xs=(1.2,)); cx(-1.25, 3.45, .75, 2.0, .06, 1.8, (F, 'madeira'), .02); cx(-1.25, 3.4, .84, 1.82, .02, 1.62, (F, '#3E5A3A'), 0); [cx(-1.25, 3.385, .95 + k * .2, 1.7, .006, .008, (F, 'verde'), 0) for k in range(8)]; [cx(-2.05 + k * .2, 3.385, .9, .008, .006, 1.5, (F, 'verde'), 0) for k in range(9)]
    for x in (-1.65, -.85): [cx(x + d, 3.375, 1.1, .03, .01, .95, ('luz', 'papel', 1.2), 0) for d in (-.2, .2)]; [cx(x, 3.375, z, .43, .01, .03, ('luz', 'papel', 1.2), 0) for z in (1.1, 1.4, 1.7, 2.04)]
    cx(1.05, 2.3, 0, 2.4, 1.2, .8, (F, 'medio'), .05); cx(1.05, 2.3, .8, 2.5, 1.3, .06, (F, 'madeira'), .02)
    for k, x in enumerate((.3, 1.05, 1.8)):
        cor = 'ambar' if k == 2 else 'fosforo'; cx(x, 2.35, .86, .42, .42, 1.1, (F, 'claro' if k < 2 else 'madeira'), .03); [cx(x + d * .1, 2.12, 1.0 + j * .28, .1, .02, .14, ('luz', cor, 3), 0) for d in (-1, 1) for j in range(3)]
    ponto(1.8, 1.3, 1.5, 70, 'ambar', .2); tubo([(-2.0, 1.4, .02), (-1.4, 1.1, .02)], .05, (F, 'papel')); foco((-1.2, .9, 2.8), (-1.25, 3.4, 1.6), 130, 'papel', 60, .1, .7); tubo([(.0, 1.8, .9), (.35, 1.75, .9)], .02, (F, 'ambar'))


def t14():
    """Plantão no Farol: a casa de máquinas embaixo do farol, com a lente girando no centro"""
    a = 4.2; quarto(17.92, 5, a, xs=(-7.2, -3.6, 3.6, 7.2), w=95)
    cil(0, 3.0, 0, 1.7, .5, (M, 'ferro'), n=64, chanfro=.04); cil(0, 3.0, .5, 1.3, .3, (M, 'claro'), n=64, chanfro=.03); cil(0, 3.0, .8, .42, 2.3, ('luz', 'ambar', 9), n=40)
    for k in range(13): z = 1.0 + k * .16; anel(0, 3.0, z, .98 + .16 * math.sin(math.pi * k / 12), .045, ('brilho', 'papel'), (0, .0001, 0), seg=72) if False else anel(0, 3.0, z, .98 + .16 * math.sin(math.pi * k / 12), .045, ('brilho', 'papel'), (0, .0001, 0))
    [tubo([(1.2 * math.cos(q), 3.0 + 1.2 * math.sin(q), .8), (1.2 * math.cos(q), 3.0 + 1.2 * math.sin(q), 3.1)], .04, (M, 'ambar'), suave=False) for q in np.linspace(0, 6.28, 9)]; cil(0, 3.0, 3.1, 1.3, .22, (M, 'claro'), n=64, chanfro=.03); cil(0, 3.0, 3.3, .5, 1, (M, 'ferro')); ponto(0, 1.2, 2.0, 520, 'ambar', .5); ponto(-2.2, 2.6, 2.2, 160, 'ambar', .4); ponto(2.2, 2.6, 2.2, 160, 'ambar', .4)
    # painel de réplicas à esquerda, alavanca de voltar, mesa de controle, mapas e tubos à direita
    cx(-5.6, 4.6, 1.2, 5.2, .25, 2.4, (F, 'escuro'), .04)
    for i in range(6):
        for j in range(2):
            x, z = -7.55 + i * .78, 1.4 + j * 1.05; c = i == 3 and j == 0; cx(x, 4.42, z, .7, .08, .86, (F, 'medio'), .04); cx(x, 4.37, z + .1, .58, .03, .64, ('luz', '#7A5C2A' if c else '#34502F', .8), .03); tubo([(x - .25 + k * .07, 4.34, z + .42 + ((.16 * (-1) ** k if 2 < k < 6 else 0) if not c else -.02 * k)) for k in range(8)], .012, ('luz', 'ambar' if c else 'fosforo', 5), n=6, suave=False)
    for x, g, c in ((-6.6, 14, 'fosforo'), (-4.4, 0, 'ambar')): mesa(x, 2.4, 2.0, .95, gira=g); terminal(x, 2.45, .78, g, 1.05, c)
    cadeira(-5.4, 1.5, 200); cx(-2.75, 2.2, 0, .8, .7, 1.0, (F, 'medio'), .06); tubo([(-2.75, 2.1, .98), (-2.98, 2.05, 1.4), (-3.14, 2.0, 1.72)], .045, (M, 'papel')); esf(-3.17, 2.0, 1.8, .13, ('brilho', 'ambar'))
    cx(5.6, 4.6, 1.1, 4.4, .12, 2.3, (F, 'madeira'), .03); cx(5.6, 4.52, 1.2, 4.2, .03, 2.1, (F, '#2A3A36'), 0); [tubo([(3.7 + k * .45, 4.49, 1.5 + .3 * math.sin(k * .9 + j)) for k in range(9)], .014, ('luz', 'fosforo', 1), n=6) for j in range(3)]; cil(6.6, 4.48, 2.6, .12, .04, ('luz', 'ambar', 5), rot=(math.radians(90), 0, 0)); [anel(6.6, 4.48, 2.6, r, .014, ('luz', 'ambar', 1.5), (math.radians(90), 0, 0)) for r in (.28, .45)]
    fita(3.0, 4.1, 0); mesa(5.0, 2.3, 2.6, 1.0); terminal(4.6, 2.35, .78, -8, 1.05); [cx(5.7 + .1 * k, 2.2, .78 + .02 * k, .5, .36, .018, (F, 'papel'), 0, (0, 0, .16 * k)) for k in range(5)]; cx(7.6, 3.6, 0, 1.2, 1.0, 2.1, (F, 'medio'), .05); [cx(7.2 + (k % 5) * .2, 3.08, 1.3 + .22 * (k // 5), .1, .03, .1, ('luz', 'ambar' if k in (3, 8, 11) else 'fosforo', 6), .01) for k in range(15)]
    [tubo([(-8.8, 4.7, 3.9 - k * .24), (-1.6, 4.7, 3.9 - k * .24), (-1.2, 3.8, 3.7 - k * .2)], .07, (M, 'ferro' if k else 'claro')) for k in range(3)]; [tubo([(8.8, 4.7, 3.9 - k * .24), (1.6, 4.7, 3.9 - k * .24), (1.2, 3.8, 3.7 - k * .2)], .07, (M, 'ferro' if k else 'claro')) for k in range(3)]


def superficie():
    """em cima da terra: a mata, a lua, a casinha da entrada com a porta acesa e o poste"""
    cx(0, 60, -30, 220, .1, 90, ('luz', '#2F443D', .3), 0); lua(17, 52, 13.4, 2.6); [esf(random.uniform(-34, 34), 56, random.uniform(5.5, 17), random.uniform(.05, .13), ('luz', 'papel', 3), sub=1) for _ in range(80)]
    cx(0, 20, -1, 80, 60, 1, (F, '#2D3E35'), 0); pinheiros((-22, -3.6), 6, 16, 30, 0, (3.2, 6.4)); pinheiros((4.6, 22), 6, 16, 28, 0, (3.2, 6.4)); pinheiros((-26, 26), 18, 30, 34, 0, (4, 7))
    cx(0, 4.2, 0, 4.6, 2.6, 2.3, (F, 'claro'), .05); cx(0, 4.1, 2.3, 5.2, 3.1, .22, (F, 'medio'), .04); cx(-.9, 2.86, 0, 1.0, .1, 1.75, ('luz', 'ambar', 1.4), .02); cx(-.9, 2.83, 1.95, .9, .08, .2, ('luz', 'fosforo', 3), .02); [cx(x, 2.86, 1.0, .62, .08, .55, ('luz', 'ambar', .8), .02) for x in (.75, 1.6)]
    tubo([(1.7, 4.2, 2.5), (1.7, 4.2, 5.0)], .04, (M, 'claro'), suave=False); [tubo([(1.7 - d, 4.2, z), (1.7 + d, 4.2, z)], .025, (M, 'claro'), suave=False) for d, z in ((.7, 4.6), (.5, 4.25), (.32, 3.9))]; esf(1.7, 4.2, 5.05, .09, ('luz', 'ambar', 8)); foco((-.9, 2.6, 1.8), (-1.2, 0, 0), 420, 'ambar', 110, .3, .7)
    [cx(-.9 - k * .02, 2.4 - k * .7, .01, 1.1, .5, .03, (F, 'papel'), .02) for k in range(5)]; tubo([(-3.4, 2.2, 0), (-3.4, 2.2, 2.5), (-3.0, 2.2, 2.75)], .045, (M, 'ferro')); esf(-2.95, 2.2, 2.66, .15, ('luz', 'ambar', 6)); ponto(-2.95, 2.0, 2.4, 160, 'ambar', .2)
    n = 5200; P = np.stack([np.random.uniform(-13, 13, n), np.random.uniform(-2.2, 5.5, n), np.zeros(n)], 1); P = P[(np.abs(P[:, 0] + .95) > .75) | (P[:, 1] > 2.8)]; laminas(P, np.random.normal(size=(len(P), 3)) * .3 + np.array([0, 0, 1]), np.random.uniform(.1, .3, len(P)), .02, mistura(('#4C6B38', '#2D3E35', 'verde'), len(P)))
    area(16, 20, 14, 5200, 8, '#CFE3C4', (0, 3, 0)); area(-4, -10, 7, 420, 6, 'fosforo', (0, 4, 1)); camera((0, -13.5, 1.75), (0, 6, 2.0), 24)


CHAMADOS = {1: t01, 2: t02, 3: t03, 4: t04, 5: t05, 6: t06, 7: t07, 8: t08, 9: t09, 10: t10, 11: t11, 12: t12, 13: t13, 14: t14, 0: superficie}
TAMANHO = {4: (640, 200), 5: (640, 200), 14: (1280, 300), 0: (1280, 260)}

# As salas do centro de computação: a entrada e uma para cada console (mundo) do jogo.
# Cada sala conta o assunto do console e tem a sua própria luz.
from fosforo import *

F = 'fosco'; M = 'metal'


def caixa_sala(l=5, fundo=5, alto=3.6, piso='medio', parede='grafite', teto=True, painel=1.25):
    """piso elevado de placas, paredes de painéis e canaletas no teto"""
    cx(0, fundo / 2 - 2, -.1, l * 2, fundo + 10, .1, (F, 'escuro'), 0)
    for i in range(int(-l / .8), int(l / .8) + 1):
        for j in range(-4, int(fundo / .8) + 1): cx(i * .8, j * .8, -.03, .775, .775, .04, ('brilho' if (i + j) % 2 else F, piso if (i + j) % 2 else 'ferro'), .012)
    n = int(l * 2 / painel); lp = l * 2 / n
    for i in range(n): cx(-l + lp * (i + .5), fundo, 0, lp - .04, .12, alto, (F, parede), .02)
    for s in (-1, 1):
        for j in range(int((fundo + 6) / painel)): cx(s * l, fundo - painel * (j + .5), 0, .12, painel - .04, alto, (F, parede), .02)
    if teto:
        cx(0, fundo / 2 - 2, alto, l * 2, fundo + 10, .1, (F, 'escuro'), 0)
        for x in (-l * .5, l * .5): cx(x, fundo / 2 - 1, alto - .28, .34, fundo + 6, .1, (M, 'ferro'), .02)


def luminaria(x, y, z, alto=3.6, cor='ambar', w=60, r=.34):
    tubo([(x, y, alto), (x, y, z + .2)], .012, (F, 'preto'), suave=False); cil(x, y, z, r, .24, (M, 'ferro'), .07, chanfro=.01); esf(x, y, z + .02, .1, ('luz', cor, 1.6)); foco((x, y, z - .02), (x, y, 0), w * 11, cor, 120, .12, .6)


def terminal(x, y, z, gira=0, esc=1, cor='fosforo', texto=True, aceso=True):
    """terminal de vídeo dos anos 70: gabinete arredondado, tela funda e teclado"""
    def f():
        cx(0, .1, 0, 1.0, .8, .12, (F, 'claro'), .05); cx(0, .12, .1, .96, .74, .74, (F, 'claro'), .09); cx(0, -.262, .2, .8, .06, .56, (F, 'preto'), .06)
        cx(0, -.285, .24, .7, .03, .47, ('luz', '#4C7038' if aceso and cor == 'fosforo' else '#86632A' if aceso else 'preto', .8 if aceso else 0), .05)
        if aceso and texto:
            for k in range(7): c = random.uniform(.12, .5); cx(-.29 + c / 2, -.306, .635 - k * .056, c, .006, .022, ('luz', cor, 7), 0)
        cx(0, -.62, .0, .94, .34, .07, (F, 'claro'), .03)
        for i in range(12):
            for j in range(4): cx(-.4 + i * .073, -.73 + j * .072, .065, .056, .054, .03, (F, 'grafite' if (i + j) % 7 else 'ambar'), .008)
        cil(.36, -.28, .14, .02, .02, ('luz', 'ambar', 8), rot=(math.radians(90), 0, 0), n=12, chanfro=0)
    grupo(f, x=x, y=y, z=z, gira=gira, esc=esc)
    if aceso: r = math.radians(gira); ponto(x + math.sin(r) * .75 * esc, y - math.cos(r) * .75 * esc, z + .5 * esc, 9 * esc, cor, .25)


def mesa(x, y, l=2.2, p=1.0, alto=.78, gira=0):
    def f():
        cx(0, 0, alto - .06, l, p, .06, (F, 'claro'), .02)
        for s in (-1, 1): cx(s * (l / 2 - .06), 0, 0, .07, p * .9, alto - .06, (M, 'ferro'), .015)
        cx(l / 2 - .36, 0, alto - .5, .5, p * .85, .42, (F, 'medio'), .015); [cx(l / 2 - .36, -p * .43, alto - .5 + .14 * k + .06, .16, .02, .02, (M, 'papel'), .004) for k in range(3)]
    grupo(f, x=x, y=y, gira=gira)


def cadeira(x, y, gira=0):
    def f():
        for k in range(5): a = k * 2 * math.pi / 5; tubo([(0, 0, .12), (math.cos(a) * .3, math.sin(a) * .3, .05)], .025, (M, 'ferro'), suave=False)
        cil(0, 0, .1, .03, .36, (M, 'ferro')); cx(0, 0, .45, .48, .46, .09, (F, 'madeira'), .04); cx(0, .25, .62, .44, .07, .42, (F, 'madeira'), .04, (-.12, 0, 0)); tubo([(0, .18, .46), (0, .3, .5), (0, .3, .75)], .02, (M, 'ferro'))
    grupo(f, x=x, y=y, gira=gira)


def rolo(x, y, z, r=.3, cheio=.75, eixo='y', cor='papel'):
    """carretel de fita"""
    rot = (math.radians(90), 0, 0) if eixo == 'y' else (0, math.radians(90), 0) if eixo == 'x' else (0, 0, .0001)
    cil(x, y, z, r, .05, (M, cor), rot=rot, n=48, chanfro=.008); d = Vector((0, -.032, 0)) if eixo == 'y' else Vector((-.032, 0, 0)) if eixo == 'x' else Vector((0, 0, .032)); p = Vector((x, y, z)) + d
    cil(*p, r * cheio, .02, (F, 'preto'), rot=rot, n=40, chanfro=0); cil(*(p + d * .5), r * .34, .03, (M, 'papel'), rot=rot, n=24, chanfro=0)
    for k in range(3):
        a = k * 2 * math.pi / 3 + .5; q = Vector((math.cos(a) * r * .2, 0, math.sin(a) * r * .2)) if eixo == 'y' else Vector((0, math.cos(a) * r * .2, math.sin(a) * r * .2)) if eixo == 'x' else Vector((math.cos(a) * r * .2, math.sin(a) * r * .2, 0))
        esf(*(p + d + q), r * .07, (F, 'preto'), sub=2)


def fita(x, y, gira=0, luzes=True, alto=2.2):
    """armário de fita magnética: dois carretéis, janela e fileiras de luzes"""
    def f():
        cx(0, 0, 0, 1.0, .8, alto, (F, 'medio'), .03); cx(0, -.4, alto * .44, .86, .03, alto * .5, (F, 'escuro'), .02)
        rolo(-.21, -.44, alto * .76, .2); rolo(.21, -.44, alto * .76, .2, .5); cx(0, -.43, alto * .5, .3, .05, .16, (M, 'claro'), .02); tubo([(-.21 - .14, -.45, alto * .74), (-.12, -.46, alto * .56), (.12, -.46, alto * .56), (.21 + .1, -.45, alto * .74)], .012, (F, 'preto'), n=6)
        cx(0, -.4, .12, .8, .02, alto * .26, (F, 'grafite'), .02); [cx(0, -.415, .18 + k * .07, .66, .012, .02, (F, 'preto'), 0) for k in range(6)]
        for j in range(2):
            for i in range(10):
                if luzes and random.random() < .62: cx(-.36 + i * .08, -.412, alto * .955 - j * .055, .034, .012, .024, ('luz', 'ambar' if random.random() < .3 else 'fosforo', 9), 0)
    grupo(f, x=x, y=y, gira=gira)


def caixote(x, y, z, l=.6, a=.5, gira=0, cor='madeira', faixa=None):
    def f():
        cx(0, 0, 0, l, l * .8, a, (F, cor), .02); [cx(0, -l * .41, a * k, l * 1.02, .03, a * .12, (F, cor), .008) for k in (.04, .84)]; cx(0, 0, a - .005, l * .16, l * .82, .012, (F, 'papel'), 0)
        if faixa: cx(0, -l * .415, a * .34, l * .5, .02, a * .32, ('luz', faixa, 1.6), .004)
    grupo(f, x=x, y=y, z=z, gira=gira)


def folhas(P, comp=.16, cores=('verde', 'fosforo', '#4C6B38')):
    P = np.array(P); n = len(P); D = np.random.normal(size=(n, 3)) * .6 + np.array([0, -.5, -.25]); laminas(P, D, comp * np.random.uniform(.5, 1.2, n), comp * .22, mistura(cores, n), curvatura=.5)


def hera(caminho, n=260, solta=.13, comp=.16):
    """trepadeira que entrou no centro enquanto ele esteve desligado"""
    S = curva(caminho, 14); tubo(caminho, .014, (F, '#4C6B38'), n=6); folhas([S[random.randrange(len(S))] + Vector((random.gauss(0, solta), random.gauss(0, solta * .4), random.gauss(0, solta))) for _ in range(n)], comp)


def pinheiros(faixa, y0, y1, n, z=0, a=(4, 7)):
    """mata do lado de fora das janelas"""
    for _ in range(n):
        x, y, h = random.uniform(*faixa), random.uniform(y0, y1), random.uniform(*a); cil(x, y, z, .06, h * .3, (F, 'preto'), n=8)
        for k in range(6): t = k / 6; cil(x, y, z + h * (.14 + .8 * t * .95), h * .19 * (1 - t) ** .8 + .05, h * .24, (F, ('#22302B', '#2D3E35', '#1C2824')[k % 3]), .01, n=11, chanfro=0)


def lua(x, y, z, r=1.1):
    esf(x, y, z, r, ('luz', 'papel', 1.15), sub=5); [esf(x + a * r, y - r * .94, z + b * r, r * c, ('luz', '#B9C2AC', .8), (1, .25, 1)) for a, b, c in ((-.3, .25, .2), (.25, -.1, .27), (-.1, -.45, .15), (.4, .4, .12))]


# ---------- as salas ----------
def entrada():
    """salão principal: corredor de armários de fita, janelão com a mata e a lua, hera subindo pelas máquinas"""
    l = 7.4; caixa_sala(l, 7, 4.6, teto=True); 
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and abs(o.location.y - 7) < .1 and abs(o.location.x) < 3.4 and o.location.z > 1]: bpy.data.objects.remove(o)
    for x in np.arange(-3.2, 3.3, 1.28): cx(x, 7, .5, .09, .16, 3.9, (M, 'ferro'), .01)
    for z in (.5, 1.75, 3.0, 4.3): cx(0, 7, z, 6.5, .14, .08, (M, 'ferro'), .01)
    cx(0, 7, 0, 6.7, .3, .55, (F, 'medio'), .02); pinheiros((-9, 9), 13, 24, 30, -1.5, (4.5, 8)); cx(0, 40, -8, 90, .1, 40, ('luz', '#3A5148', .32), 0); lua(3.4, 30, 6.35, 1.9)
    for k, (x, y) in enumerate([(-4.0, 4.9), (-5.1, 4.9), (4.0, 4.9), (5.1, 4.9), (6.2, 4.9), (-6.2, 4.9)]): fita(x, y, 0)
    for s in (-1, 1):
        for k in range(4): fita(s * 6.5, 3.4 - k * 1.25, s * -90)
    mesa(-3.6, 1.6, 2.0); terminal(-3.6, 1.65, .78, 8); cadeira(-3.4, .5, 200); mesa(3.7, 1.7, 2.0); terminal(3.7, 1.75, .78, -10, cor='ambar'); cadeira(3.2, .55, 160)
    luminaria(-3.7, 1.2, 2.7, 4.6); luminaria(3.7, 1.2, 2.7, 4.6); luminaria(0, 4.2, 3.1, 4.6, 'fosforo', 40)
    hera([(-3.3, 6.8, .5), (-3.2, 6.75, 2), (-2.4, 6.75, 3.4), (-.6, 6.75, 4.2), (.9, 6.75, 4.1)], 520, .16); hera([(5.6, 4.4, 0), (5.55, 4.42, 1.3), (5.2, 4.42, 2.25), (4.3, 4.4, 2.35), (3.6, 4.35, 1.6)], 420, .13); hera([(-6.6, 4.4, 2.3), (-5.8, 4.42, 2.28), (-5.55, 4.4, 1.2)], 260, .12)
    area(0, 12, 6, 900, 5, '#CFE3C4', (0, 2, 0)); area(0, -6, 5, 90, 6, 'fosforo', (0, 3, 1)); camera((0, -5.2, 1.95), (0, 4, 1.95), 18)


def s1():
    """Terminal: uma mesa, um terminal aceso no escuro e o corredor de portas para as pastas"""
    caixa_sala(4.4, 5, 3.4); mesa(-.2, 1.7, 2.6, 1.1); terminal(-.45, 1.75, .78, 10, 1.45); cadeira(.55, .35, 195)
    for k, x in enumerate((1.75, 2.95)): cx(x, 4.9, 0, .95, .12, 2.3, (F, 'medio'), .02); cx(x, 4.83, .06, .8, .06, 2.1, ('luz', 'ambar', .7 if k == 0 else .12), .01); cx(x, 4.8, 2.42, .6, .05, .2, ('luz', 'fosforo', 2.2), .01)
    fita(-3.5, 3.6, 30); cil(.75, 1.9, .78, .09, .2, (F, 'papel')); anel(.86, 1.9, .89, .055, .014, (F, 'papel'), (math.radians(90), 0, 0)); [cx(.62 + random.uniform(-.04, .04), 1.45, .78 + k * .012, .42, .3, .01, (F, 'papel'), 0, (0, 0, random.uniform(-.2, .2))) for k in range(6)]
    tubo([(-1.35, 1.95, .78), (-1.35, 1.95, 1.4), (-1.1, 1.75, 1.75), (-.85, 1.6, 1.68)], .022, (M, 'papel')); cil(-.8, 1.55, 1.56, .17, .16, (M, 'ambar'), .06); foco((-.8, 1.55, 1.6), (-.7, 1.3, .7), 130, 'ambar', 105); foco((1.75, 4.5, 1.6), (1.2, 1, 0), 160, 'ambar', 80, .5)
    area(-3, -3, 4, 60, 3, 'fosforo', (0, 2, 1)); camera((.35, -3.1, 1.75), (.25, 2.2, 1.12), 30)


def s11():
    """O Farol: o serviço no ar, farol aceso sobre o mar, pombo-correio a caminho"""
    cx(0, 60, -30, 220, .1, 90, ('luz', '#2F443D', .3), 0); lua(-15, 56, 15, 3.2)
    for _ in range(90): x, z = random.uniform(-48, 48), random.uniform(5, 32); esf(x, 58, z, random.uniform(.06, .16), ('luz', 'papel', 3), sub=1)
    n = 90; V = [(x, y, .16 * math.sin(x * 1.1 + y * .8) + .22 * noise.noise(Vector((x * .5, y * .35, 1)))) for y in np.linspace(-6, 55, n) for x in np.linspace(-45, 45, n)]; malha(V, [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(n - 1) for j in range(n - 1)], ('brilho', '#2A3A36'))
    for k in range(34): a = random.uniform(0, 6.28); d = random.random() ** .6 * 4.6; esf(4.4 + d * math.cos(a), 9 + d * .7 * math.sin(a), 1.4 * (1 - d / 5) - .2, random.uniform(.8, 1.7), (F, random.choice(['medio', 'ferro', 'grafite'])), (1.2, 1, .8), sub=3, irr=.5)
    for k in range(6): cil(4.4, 9, 1.9 + k * 1.25, 1.12 - k * .085, 1.25, (F, 'papel' if k % 2 == 0 else 'ferro'), 1.12 - (k + 1) * .085, chanfro=0)
    cil(4.4, 9, 9.4, .95, .16, (M, 'claro')); [cil(4.4 + .86 * math.cos(a), 9 + .86 * math.sin(a), 9.56, .02, .42, (M, 'claro'), n=8) for a in np.linspace(0, 6.28, 14)]; anel(4.4, 9, 9.98, .86, .025, (M, 'claro')); cil(4.4, 9, 9.56, .5, .95, ('luz', 'ambar', 9)); [cil(4.4 + .52 * math.cos(a), 9 + .52 * math.sin(a), 9.56, .035, .95, (M, 'ferro'), n=8) for a in np.linspace(0, 6.28, 9)]; cil(4.4, 9, 10.5, .72, .6, (M, 'ambar'), .08); esf(4.4, 9, 11.15, .1, (M, 'ambar'))
    cx(2.1, 7.6, 1.0, 1.9, 1.3, 1.0, (F, 'papel'), .02); malha([(1.05, 6.85, 2), (3.15, 6.85, 2), (3.15, 8.35, 2), (1.05, 8.35, 2), (1.05, 7.6, 2.75), (3.15, 7.6, 2.75)], [(0, 1, 5, 4), (3, 2, 5, 4), (0, 3, 4), (1, 2, 5)], (F, 'madeira')); [cx(x, 6.93, 1.35, .34, .04, .4, ('luz', 'ambar', 6), .01) for x in (1.65, 2.55)]
    # fachos: dois cones de luz
    for s, L in ((-1, 26), (1, 16)):
        m = bpy.data.materials.get('facho') or bpy.data.materials.new('facho'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o_ = nt.nodes.new('ShaderNodeOutputMaterial'); mx = nt.nodes.new('ShaderNodeAddShader'); t = nt.nodes.new('ShaderNodeBsdfTransparent'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb('ambar'); e.inputs[1].default_value = .16; nt.links.new(t.outputs[0], mx.inputs[0]); nt.links.new(e.outputs[0], mx.inputs[1]); nt.links.new(mx.outputs[0], o_.inputs[0])
        malha([(4.4, 9, 10.35), (4.4, 9, 9.7), (4.4 + s * L, 9 - 2, 10.0 + 2.2), (4.4 + s * L, 9 - 2, 10.0 - 2.6)], [(0, 1, 3, 2)], m)
    ponto(4.4, 7.6, 10, 900, 'ambar', .4); area(-14, 6, 16, 5200, 8, '#CFE3C4', (3, 9, 3)); camera((-1.2, -6.5, 3.6), (.6, 9, 5.4), 26)


def s2():
    """Arquivos: corredor de gavetas de aço, uma aberta com pastas em ordem, a caixa de lixo e o cofre com cadeado"""
    caixa_sala(4.2, 6.5, 3.6)
    def gaveteiro(x, y, g, aberta=None):
        def f():
            cx(0, 0, 0, .95, .8, 2.5, (F, 'medio'), .02)
            for k in range(5):
                p = .55 if aberta == k else 0; cx(0, -.42 - p, .06 + k * .485, .86, .04, .45, (M, 'claro'), .015); cx(0, -.46 - p, .3 + k * .485, .26, .04, .05, (M, 'papel'), .01); cx(0, -.445 - p, .4 + k * .485, .22, .01, .07, (F, 'papel'), 0)
                if p:
                    cx(0, -.42 - p / 2, .06 + k * .485, .8, p, .3, (F, 'grafite'), .01); [cx(random.uniform(-.02, .02), -.46 - .05 * i, .12 + k * .485, .72, .012, .4 + .05 * (i % 3), (F, 'ambar' if i % 3 else 'papel'), 0) for i in range(1, 10)]
        grupo(f, x=x, y=y, gira=g)
    for i in range(6): gaveteiro(-3.6, 5.4 - i * .98, 90, 2 if i == 3 else None); gaveteiro(3.6, 5.4 - i * .98, -90, 3 if i == 4 else None)
    # o cofre no fundo: porta redonda, volante e cadeado
    cx(0, 6.2, 0, 2.6, .6, 2.9, (F, 'ferro'), .05); cil(0, 5.86, 1.5, 1.05, .16, (M, 'claro'), rot=(math.radians(90), 0, 0), n=64); anel(0, 5.77, 1.5, .92, .05, (M, 'papel'), (math.radians(90), 0, 0)); anel(0, 5.6, 1.5, .4, .045, (M, 'ambar'), (math.radians(90), 0, 0)); [tubo([(0, 5.6, 1.5), (math.cos(a) * .4, 5.6, 1.5 + math.sin(a) * .4)], .03, (M, 'ambar'), suave=False) for a in np.linspace(0, 6.28, 6)[:5]]; [cil(math.cos(a) * .74, 5.74, 1.5 + math.sin(a) * .74, .05, .05, (M, 'papel'), rot=(math.radians(90), 0, 0), n=16) for a in np.linspace(0, 6.28, 13)]
    cx(1.28, 5.7, 1.3, .3, .12, .3, (M, 'ambar'), .03); tubo([(1.18, 5.7, 1.6), (1.18, 5.7, 1.75), (1.28, 5.7, 1.85), (1.38, 5.7, 1.75), (1.38, 5.7, 1.6)], .03, (M, 'papel'))
    mesa(-.9, 2.2, 1.5, .8); [cx(-1.2 + (k % 3) * .3, 2.15, .78, .26, .36, .05 + .05 * (k % 3), (F, 'papel' if k % 2 else 'ambar'), .004, (0, 0, .1 * k)) for k in range(5)]; cil(1.0, 1.9, 0, .28, .6, (M, 'ferro'), .33, chanfro=.01); [esf(1.0 + random.uniform(-.2, .2), 1.9 + random.uniform(-.2, .2), .6 + random.uniform(0, .12), .1, (F, 'papel'), sub=2, irr=.7) for _ in range(9)]
    for y in (4.8, 1.6): luminaria(0, y, 2.85, 3.6, 'ambar', 55)
    foco((0, 3.6, 3.4), (0, 6, 1.4), 420, 'fosforo', 60, .3); area(0, -4, 3.2, 60, 3, 'fosforo', (0, 3, 1)); camera((.1, -2.9, 1.8), (0, 4, 1.5), 27)


def s3():
    """Processos: parede de ventoinhas girando em ordem e uma, em brasa, comendo toda a energia"""
    caixa_sala(5, 4.4, 4, painel=1.7)
    for i in range(6):
        for j in range(3):
            x, z = -3.6 + i * 1.44, .75 + j * 1.2; q = (i, j) == (4, 1); cor = 'ambar' if q else 'fosforo'; r = .62 if q else .5
            cx(x, 4.2, z - .55, 1.24, .3, 1.1, (F, 'grafite'), .04); anel(x, 4.0, z, r, .05, (M, 'papel' if not q else 'ambar'), (math.radians(90), 0, 0)); cil(x, 4.08, z, r * .95, .02, ('luz', cor, 2.6 if q else .16), rot=(math.radians(90), 0, 0), chanfro=0); cil(x, 3.97, z, .13, .1, (M, 'claro'), rot=(math.radians(90), 0, 0))
            a0 = random.uniform(0, 2)
            for k in range(6): a = a0 + k * math.pi / 3; u = Vector((math.cos(a), 0, math.sin(a))); t = Vector((-math.sin(a), 0, math.cos(a))); c = Vector((x, 4.0, z)); malha([c + u * .1 - t * .04, c + u * r * .9 - t * .02, c + u * r * .84 + t * r * .4 + Vector((0, .05, 0)), c + u * .12 + t * .13], [(0, 1, 2, 3)], (M, 'medio' if not q else 'preto'))
            cx(x + .48, 4.03, z - .5, .07, .03, .07, ('luz', cor, 7), .01)
    ponto(2.16, 3.2, 1.95, 420, 'ambar', .3); [esf(2.16 + random.gauss(0, .16) + k * .012, 3.75, 2.7 + k * .07, .07 + k * .012, (F, 'claro'), sub=2, irr=.5) for k in range(16)]
    # painel de medidores e o operador ausente
    mesa(-1.4, 1.9, 2.6, .9); terminal(-1.7, 1.95, .78, 14, 1.15); cx(2.2, 2.2, 0, 1.5, .7, 1.05, (F, 'medio'), .05, (0, 0, 0)); [cil(1.72 + k * .48, 1.86, .74, .17, .04, (F, 'papel'), rot=(math.radians(90), 0, 0)) for k in range(3)]; [cx(1.72 + k * .48 + d * .05, 1.83, .72 + .03, .02, .01, .12, (F, 'preto'), 0, (0, d * .7, 0)) for k, d in enumerate((-1, -.6, 1.4))]; [cil(1.6 + k * .24, 1.86, .28, .06, .05, ('luz', 'ambar' if k == 4 else 'fosforo', 4), rot=(math.radians(90), 0, 0), n=16) for k in range(6)]
    for k in range(5): tubo([(-4.6 + .16 * k, 4.2, 4), (-4.6 + .16 * k, 4.1, 2.6), (-4.3 + .2 * k, 3.6, .2), (-2 + .3 * k, 2.6, .05)], .05, (F, 'preto' if k % 2 else 'ferro'))
    luminaria(-1.6, 1.3, 2.9, 4, 'fosforo', 45); area(-1, -3, 4, 150, 4, 'fosforo', (0, 4, 1.5)); camera((.3, -3.5, 1.95), (.15, 3, 1.75), 27)


def s4():
    """Scripts: madrugada; o autômato de fita perfurada trabalha sozinho, relógio às três, lua na janela"""
    caixa_sala(4.6, 4.6, 3.6)
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and abs(o.location.y - 4.6) < .1 and -3.2 < o.location.x < -.6 and o.location.z > 1]: bpy.data.objects.remove(o)
    cx(-1.9, 4.6, 0, 2.9, .14, .95, (F, 'grafite'), .02); cx(-1.9, 4.6, 3.1, 2.9, .14, .5, (F, 'grafite'), .02); [cx(x, 4.55, .95, .07, .12, 2.2, (M, 'claro'), .01) for x in (-3.2, -1.9, -.65)]; cx(-1.9, 4.55, 2.0, 2.6, .1, .06, (M, 'claro'), .01); cx(0, 40, -8, 90, .1, 40, ('luz', '#3A5148', .32), 0); lua(-11.5, 34, 7.7, 1.9); pinheiros((-18, 0), 12, 20, 16, -2, (3, 5))
    cil(.85, 4.5, 2.6, .46, .08, (F, 'papel'), rot=(math.radians(90), 0, 0), n=48); anel(.85, 4.45, 2.6, .46, .04, (M, 'ambar'), (math.radians(90), 0, 0)); cx(.85, 4.44, 2.6, .035, .02, .34, (F, 'preto'), 0); cx(.96, 4.44, 2.58, .24, .02, .045, (F, 'preto'), 0); [cx(.85 + math.sin(a) * .38, 4.445, 2.58 + math.cos(a) * .38, .03, .01, .05, (F, 'preto'), 0, (0, a, 0)) for a in np.linspace(0, 6.28, 13)]
    # leitora de fita perfurada com a fita em ondas pelo chão, braço que carrega o relatório até o cofre
    cx(1.3, 2.6, 0, 1.7, .8, 1.25, (F, 'medio'), .05); rolo(.85, 2.12, 1.55, .34, .8, 'y', 'claro'); rolo(1.75, 2.12, 1.55, .34, .45, 'y', 'claro'); cx(1.3, 2.16, 1.05, .5, .1, .16, (M, 'papel'), .02); [cx(.65 + k * .14, 2.19, .8, .07, .03, .07, ('luz', 'ambar' if k % 3 == 0 else 'fosforo', 6), .01) for k in range(10)]
    P = curva([(.52, 2.1, 1.5), (1.05, 2.06, 1.13), (1.55, 2.06, 1.13), (2.05, 2.1, 1.45), (2.3, 1.9, .9), (1.9, 1.3, .03), (1.0, 1.0, .25), (.2, 1.2, .03), (-.7, .8, .28), (-1.6, 1.2, .03), (-2.4, .9, .2)], 16); V, f = [], []
    for i, p in enumerate(P): V += [p + Vector((0, -.07, 0)), p + Vector((0, .07, 0))]; i and f.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
    malha(V, f, (F, 'papel')); [esf(*(p + Vector((0, random.choice((-.03, 0, .03)), .012))), .012, (F, 'preto'), sub=1) for p in P[50:]]
    cil(-1.55, 2.7, 0, .42, .3, (M, 'ferro')); tubo([(-1.55, 2.7, .3), (-1.7, 2.7, 1.2), (-1.0, 2.6, 1.75), (-.35, 2.5, 1.35)], [.11, .09, .07, .05], (M, 'ambar')); [esf(*p, .13, (M, 'claro')) for p in ((-1.7, 2.7, 1.2), (-1.0, 2.6, 1.75))]; [tubo([(-.35, 2.5, 1.35), (-.35 + d, 2.5, 1.22), (-.35 + d * .7, 2.5, 1.08)], .025, (M, 'papel')) for d in (-.13, .13)]; cx(-.35, 2.5, .86, .34, .04, .24, (F, 'papel'), .004)
    cx(3.3, 3.4, 0, 1.3, 1.1, 1.6, (F, 'ferro'), .06); anel(3.3, 2.8, .9, .24, .035, (M, 'ambar'), (math.radians(90), 0, 0)); cil(3.3, 2.84, .9, .4, .05, (M, 'claro'), rot=(math.radians(90), 0, 0))
    luminaria(1.3, 1.7, 2.75, 3.6, 'ambar', 60); area(-2.5, 9, 6, 1300, 3, '#CFE3C4', (0, 1.5, 0)); area(1, -3, 3, 60, 3, 'fosforo', (0, 3, 1)); camera((-.1, -3.2, 1.8), (.05, 3, 1.5), 27)


def s5():
    """Histórico: varal de fotografias em ordem (cada commit é uma foto), projetor e estante de fitas"""
    caixa_sala(4.6, 4.8, 3.6)
    def cena_foto(x, z, k, w=.72):
        cx(x, 4.0, z, w, .02, w * .86, (F, 'papel'), .004); y = 3.985; b = z + w * .16; cx(x, y, b, w * .86, .012, w * .6, ('luz', '#6E9A4C' if k < 5 else 'ambar', .5 if k < 5 else .8), 0); y -= .012
        if k > 0: cx(x, y, b, w * .4, .01, w * .2, (F, 'preto'), 0)
        if k > 1: malha([(x - w * .26, y - .006, b + w * .2), (x + w * .26, y - .006, b + w * .2), (x, y - .006, b + w * .38)], [(0, 1, 2)], (F, 'preto'))
        if k > 2: cx(x + w * .02, y - .01, b, w * .1, .01, w * .13, ('luz', 'papel', 1), 0)
        if k > 3: [cx(x + d * w * .33, y - .005, b, w * .03, .01, w * .16, (F, 'preto'), 0) for d in (-1, 1)]; [esf(x + d * w * .33, y - .005, b + w * .22, w * .085, (F, 'preto'), (1, .1, 1), sub=2) for d in (-1, 1)]
        cx(x, 3.97, z + w * .82, .05, .05, .14, (F, 'madeira'), .01)
    S = curva([(-4.4, 4, 2.75), (-1.6, 4, 2.42), (1.6, 4, 2.42), (4.4, 4, 2.75)], 20); tubo([(-4.4, 4, 2.75), (-1.6, 4, 2.42), (1.6, 4, 2.42), (4.4, 4, 2.75)], .014, (F, 'papel'), n=6)
    for k in range(6): x = -2.9 + k * 1.16; z = min(S, key=lambda p: abs(p.x - x)).z; cena_foto(x, z - .72, k, .8)
    for s in (-1, 1): cx(s * 4.1, 2.6, 0, .5, 3, 2.6, (F, 'medio'), .02); [cil(s * 3.84, 1.35 + i * .42, .42 + j * .52, .18, .1, (M, random.choice(['claro', 'papel', 'ferro'])), rot=(0, math.radians(90), 0), n=24) for i in range(7) for j in range(4)]
    mesa(0, 1.7, 2.4, .9); cx(-.1, 1.8, .78, .6, .5, .34, (F, 'medio'), .05); cil(-.1, 2.12, 1.0, .1, .22, (M, 'papel'), rot=(math.radians(90), 0, 0)); rolo(-.1, 1.62, 1.42, .3, .7, 'y', 'claro'); [cx(.62 + k * .02, 1.5 + k * .02, .78 + k * .014, .3, .26, .012, (F, 'papel'), 0, (0, 0, .25 * k)) for k in range(5)]
    terminal(-.95, 1.7, .78, 22, .8, 'ambar'); foco((-.1, 2.3, 1.15), (.2, 4, 2.1), 520, 'papel', 100, .1, .8); luminaria(.9, 1.3, 2.7, 3.6, 'ambar', 50); area(0, -3, 3.2, 110, 4, 'fosforo', (0, 4, 1.6)); camera((0, -3.0, 1.8), (0, 3.4, 1.72), 27)


def s6():
    """Branches: mesa de ligação telefônica; um cabo se divide em dois, segue por caminhos separados e volta a se juntar"""
    caixa_sala(4.6, 3.6, 3.6)
    cx(0, 3.2, .9, 6.4, .5, 2.3, (F, 'medio'), .05); cx(0, 2.93, 1.1, 6.0, .06, 1.95, (F, 'escuro'), .02); [cil(-2.75 + i * .39, 2.89, 1.3 + j * .32, .055, .05, (M, 'ambar' if (i * 7 + j * 3) % 11 == 0 else 'claro'), rot=(math.radians(90), 0, 0), n=16, chanfro=.005) for i in range(15) for j in range(6)]
    cx(0, 2.5, .75, 6.4, 1.2, .16, (F, 'madeira'), .03); [cx(-2.8 + k * .37, 2.2, .91, .05, .05, .16, (M, 'papel'), .01, (.3, 0, 0)) for k in range(16)]
    def cabo(P, cor, r=.045): tubo([(x, 2.72 - d, z) for x, z, d in P], r, ('luz', cor, 1.5), n=10)
    cabo([(-2.75, 2.26, .1), (-2.2, 2.2, .16), (-1.58, 2.26, .1)], 'fosforo', .055); cabo([(-1.58, 2.26, .1), (-1.0, 2.72, .2), (0, 2.88, .22), (1.0, 2.72, .2), (1.54, 2.26, .1)], 'ambar', .055); cabo([(-1.58, 2.26, .1), (-1.0, 1.7, .2), (0, 1.46, .26), (1.0, 1.7, .2), (1.54, 2.26, .1)], 'fosforo', .055); cabo([(1.54, 2.26, .1), (2.1, 2.2, .16), (2.7, 2.26, .1)], 'fosforo', .055)
    for x, z, c in ((-2.75, 2.26, 'fosforo'), (-1.58, 2.26, 'papel'), (-.55, 2.84, 'ambar'), (.55, 2.84, 'ambar'), (0, 1.46, 'fosforo'), (1.54, 2.26, 'papel'), (2.7, 2.26, 'fosforo')): esf(x, 2.55 if c != 'papel' else 2.6, z, .13, ('luz', c, 1.7), sub=3)
    for k in range(7): x = random.uniform(-2.8, 2.8); tubo([(x, 2.3, .95), (x + .1, 2.1, 1.35), (x + random.uniform(-.7, .7), 2.75, 1.32)], .022, (F, 'papel' if k % 2 else 'preto'))
    # dois banquinhos, um para cada pessoa que mexeu na mesma linha, e as xícaras do café em promoção
    for x in (-1.2, 1.3): cil(x, .9, .55, .28, .09, (F, 'madeira')); cil(x, .9, 0, .04, .56, (M, 'claro')); anel(x, .9, .2, .2, .02, (M, 'claro'), (0, .0001, 0)); cil(x, .9, 0, .24, .04, (M, 'ferro'))
    for x in (-.35, .45): cil(x, 2.15, .91, .1, .16, (F, 'papel'), .12); anel(x + .13, 2.15, .99, .055, .015, (F, 'papel'), (math.radians(90), 0, 0))
    luminaria(-2.5, 1.7, 2.95, 3.6, 'ambar', 45); luminaria(2.5, 1.7, 2.95, 3.6, 'fosforo', 45); area(0, -3, 3.4, 130, 4, 'papel', (0, 3, 1.4)); camera((0, -3.4, 1.95), (0, 3, 1.68), 27)


def s7():
    """Build: a esteira leva as caixas por arcos de teste; a que falhou ficou em âmbar"""
    caixa_sala(5.4, 5, 4)
    cx(0, 2.6, .62, 10.6, 1.1, .2, (F, 'escuro'), .04); [cil(-5.2 + k * .3, 2.6, .8, .07, 1.02, (M, 'claro'), rot=(math.radians(90), 0, 0), n=16, chanfro=0) for k in range(36)]; [cx(0, 2.6 + s * .57, .66, 10.6, .07, .26, (M, 'ambar' if s < 0 else 'ferro'), .01) for s in (-1, 1)]; [cx(x, 2.6, 0, .14, .9, .62, (M, 'ferro'), .01) for x in (-4, -1.4, 1.4, 4)]
    for k, x in enumerate((-2.55, .1, 2.75)):
        cor = 'ambar' if k == 1 else 'fosforo'; [cx(x, 2.6 + s * .82, .1, .42, .22, 2.1, (F, 'medio'), .05) for s in (-1, 1)]; cx(x, 2.6, 2.1, .46, 1.9, .42, (F, 'medio'), .06); [cx(x + d * .23, 1.66, .5, .03, .03, 1.5, ('luz', cor, 5), 0) for d in (-1, 1)]; cx(x, 1.63, 2.18, .3, .05, .26, ('luz', cor, 4), .02); cil(x, 2.6, 2.52, .12, .2, ('luz', cor, 6), .09)
        ponto(x, 1.4, 1.5, 60 if k != 1 else 130, cor, .2)
    for x, f in ((-4.2, None), (-3.3, None), (-1.3, 'fosforo'), (.95, 'ambar'), (3.9, 'fosforo')): caixote(x, 2.6, .87, .72, .58, 0, 'madeira', f)
    for k in range(6): caixote(-4.5 + (k % 3) * .75, 4.4, .6 * (k // 3), .7, .58, random.uniform(-6, 6))
    [tubo([(-5.2, 4.6, 3.6 - k * .2), (0, 4.7, 3.6 - k * .2), (5.2, 4.6, 3.6 - k * .2)], .05, (M, 'ferro' if k else 'claro')) for k in range(3)]; mesa(3.6, .6, 1.5, .8, gira=-20); terminal(3.55, .65, .78, -24, .95, 'ambar')
    luminaria(-3.6, 1.6, 3.1, 4, 'fosforo', 50); luminaria(-1.2, 1.4, 3.2, 4, 'ambar', 50); area(0, -4, 4, 170, 4, 'papel', (0, 3, 1)); camera((-.4, -3.4, 2.25), (.1, 2.8, 1.3), 27)


def s8():
    """Release: dois elevadores; o da versão nova parou com alerta, o da versão estável está pronto para voltar"""
    caixa_sala(4.8, 4.8, 4.4, painel=1.6)
    for s, cor, z in ((-1, 'fosforo', .35), (1, 'ambar', 1.75)):
        x = s * 1.75; cx(x, 4.55, 0, 2.5, .2, 4.0, (F, 'preto'), .02); [cx(x + d * 1.2, 3.6, 0, .14, .14, 4.2, (M, 'claro'), .01) for d in (-1, 1)]; [cx(x, 3.6, h, 2.4, .1, .08, (M, 'ferro'), .01) for h in (4.0, .05)]; [tubo([(x + d * .5, 3.7, 4.3), (x + d * .5, 3.7, z + 1.9)], .018, (M, 'papel'), suave=False) for d in (-1, 1)]
        cx(x, 3.7, z, 2.15, 1.3, .12, (M, 'claro'), .02); cx(x, 3.7, z + 1.85, 2.15, 1.3, .08, (M, 'claro'), .02); [cx(x + d * 1.04, 3.7, z, .06, 1.2, 1.9, (M, 'ferro'), .01) for d in (-1, 1)]
        caixote(x, 3.6, z + .12, 1.05, .95, -8 * s, 'madeira', cor); cx(x, 3.45, 4.02, .6, .1, .3, (F, 'medio'), .03); malha([(x - .14, 3.39, 4.11 if s < 0 else 4.24), (x + .14, 3.39, 4.11 if s < 0 else 4.24), (x, 3.39, 4.25 if s < 0 else 4.1)], [(0, 1, 2)], ('luz', cor, 6)); ponto(x, 2.7, z + 1.3, 130, cor, .25)
    # alavanca de voltar, no meio
    cx(0, 2.2, 0, .8, .6, 1.0, (F, 'medio'), .06); cx(0, 2.15, 1.0, .5, .1, .03, (F, 'preto'), 0); tubo([(0, 2.15, .98), (-.22, 2.1, 1.35), (-.36, 2.08, 1.62)], .035, (M, 'papel')); esf(-.38, 2.08, 1.68, .1, ('brilho', 'ambar')); [cx(d * .24, 1.89, .62, .12, .03, .12, ('luz', c, 5), .02) for d, c in ((-1, 'fosforo'), (1, 'ambar'))]
    cil(1.75, 3.3, 3.78, .13, .2, ('luz', 'ambar', 5), .1); [caixote(-3.9 + k * .1, 2.2 - k * .9, 0, .8, .66, 12 * k) for k in range(2)]; [cx(-2.6 + k * .5, 1.2, -.0, .3, .16, .012, ('luz', 'ambar', .5), 0, (0, 0, .7)) for k in range(12)]
    luminaria(0, 1.6, 3.4, 4.4, 'ambar', 45); area(0, -4, 4, 150, 4, 'fosforo', (0, 4, 2)); camera((0, -3.6, 2.1), (0, 3.6, 2.02), 26)


def s9():
    """Containers: caixas de aço iguais por fora, cada uma com a sua luz dentro, e a ponte rolante"""
    caixa_sala(6, 7, 5, painel=2)
    def cont(x, y, z, cor, aberto=None, g=0):
        def f():
            cx(0, 0, 0, 2.5, 1.25, 1.25, (F, cor), .02); [cx(-1.16 + k * .145, -.64, .12, .06, .05, 1.0, (F, cor), .01) for k in range(17)]; [cx(0, -.64, h, 2.52, .07, .1, (M, 'claro'), .01) for h in (0, 1.15)]; [cx(d * 1.21, -.64, 0, .1, .07, 1.25, (M, 'claro'), .01) for d in (-1, 1)]
            if aberto: cx(0, -.69, .2, 1.0, .02, .82, ('luz', aberto, 1.4), 0); [cx(d * .74, -.72, .16, .44, .04, .9, (M, 'ferro'), .01) for d in (-1, 1)]
        grupo(f, x=x, y=y, z=z, gira=g)
        if aberto: ponto(x, y - 1.3, z + .6, 55, aberto, .3)
    C = ['ferro', 'medio', 'madeira', 'verde']
    for z, xs in ((0, (-3.9, -1.3, 1.3, 3.9)), (1.27, (-3.9, -1.3, 1.3)), (2.54, (-3.9,))):
        for k, x in enumerate(xs): cont(x, 4.7, z, C[(k + int(z)) % 4], ('fosforo', None, 'ambar', 'fosforo')[k] if z == 0 else ('ambar', 'fosforo', None)[k] if z < 2 else None)
    cx(0, 4.2, 4.5, 11.6, .4, .34, (M, 'ambar'), .03); cx(2.9, 4.2, 4.2, .8, .7, .34, (F, 'medio'), .04); [tubo([(2.9 + d, 4.2, 4.2), (2.9 + d * 1.8, 4.5, 3.05)], .02, (M, 'papel'), suave=False) for d in (-.5, .5)]; cont(2.9, 4.6, 1.95, 'madeira', None, 5)
    for k, x in enumerate((-2.6, -1.95)): caixote(x, 1.6, 0, .6, .5, 10 * k)
    mesa(3.7, 1.2, 1.5, .8, gira=-18); terminal(3.65, 1.25, .78, -24, .95); [cx(-5 + k * .6, 2.6, .0, .4, .09, .012, ('luz', 'ambar', .6), 0) for k in range(18)]
    luminaria(-3, 2.2, 4.1, 5, 'fosforo', 70); luminaria(1.8, 2, 4.1, 5, 'ambar', 70); area(0, -4, 5, 260, 5, 'papel', (0, 4, 1.5)); camera((.2, -4.4, 2.5), (0, 4, 1.95), 27)


def s10():
    """Operação: sala de controle com parede de réplicas; uma caiu e outra igual já está nascendo no lugar"""
    caixa_sala(5.4, 5, 4.2, painel=1.8)
    cx(0, 4.8, .9, 8.4, .3, 2.9, (F, 'escuro'), .04)
    for i in range(7):
        for j in range(3):
            x, z = -3.5 + i * 1.17, 1.05 + j * .92; caiu = (i, j) == (4, 1); nova = (i, j) == (5, 1); cx(x, 4.62, z, 1.06, .1, .82, (F, 'medio'), .05); cx(x, 4.56, z + .08, .9, .04, .66, ('luz', 'preto' if caiu else '#7A5C2A' if nova else '#34502F', 0 if caiu else .8), .04)
            if caiu: [tubo([(x - .2 * s, 4.52, z + .22), (x + .2 * s, 4.52, z + .6)], .02, ('luz', 'ambar', 2), suave=False) for s in (-1, 1)]
            elif nova: [cx(x - .27 + k * .18, 4.53, z + .3, .12, .01, .2, ('luz', 'ambar', 3 if k < 2 else .3), 0) for k in range(4)]
            else: P = [(x - .4 + k * .1, 4.53, z + .4 + (.16 * (-1) ** k if 2 < k < 6 else 0) + random.uniform(-.02, .02)) for k in range(9)]; tubo(P, .012, ('luz', 'fosforo', 5), n=6, suave=False)
    # console em curva com três terminais
    for k, (x, y, g) in enumerate(((-2.4, 1.7, 24), (0, 2.1, 0), (2.4, 1.7, -24))): mesa(x, y, 2.3, 1.0, gira=g); terminal(x, y + .05, .78, g, 1.05, 'ambar' if k == 1 else 'fosforo')
    cadeira(-.1, .85, 176); cadeira(-2.0, .45, 215); [cx(3.0 + .2 * k, .9 - .1 * k, .78, .28, .2, .02 + .01 * k, (F, 'papel'), 0, (0, 0, .4 * k)) for k in range(3)]
    luminaria(-2.5, 1.0, 3.2, 4.2, 'ambar', 45); luminaria(2.5, 1.0, 3.2, 4.2, 'ambar', 45); area(0, 3.6, 3.9, 60, 4, 'fosforo', (0, 1, 0)); area(0, -4, 4, 90, 4, 'fosforo', (0, 4, 1.5)); camera((0, -3.7, 2.2), (0, 4, 1.85), 27)


SALAS = {0: entrada, 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6, 7: s7, 8: s8, 9: s9, 10: s10, 11: s11}

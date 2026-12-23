# As aves do centro, com penas de verdade: Raven (corvo-comum, Corvus corax), Patch (pega-rabuda, Pica pica) e Relay (pombo-correio).
# Todas de perfil, olhando para a direita. aberta=True levanta as asas (usada quando comemoram).
from fosforo import *


def penas(P, D, comp, larg, cores, varia=.1): return laminas(P, D, comp, larg, mistura(cores, len(P), varia), curvatura=.1)


def corpo(S, R, regra, comp=.17, larg=.034, dens=15000):
    """corpo em tubo pela espinha S com raios R, coberto de penas que correm para a cauda; regra(ponto) -> (cores, comprimento) ou None"""
    o = tubo(S, R, ('fosco', '#0D1312'), n=36, res=12); P, N = espalha(o, dens); C = np.array([tuple(p) for p in curva(S, 12)]); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    i = np.argmin(((P[:, None] - C[None]) ** 2).sum(-1), 1); D = -T[i] + N * .22 + np.random.normal(size=P.shape) * .06; grupos = {}
    for k in range(len(P)): grupos.setdefault(regra(P[k], N[k]), []).append(k)
    for (cores, e), ks in grupos.items(): ks = np.array(ks); penas(P[ks] + N[ks] * .012, D[ks], comp * e * np.random.uniform(.75, 1.2, len(ks)), larg * min(1, e * 1.1), cores)
    return o


def pena(b0, d, lado, L, w, cor, borda, sai, curva_=.05, alto=.02):
    """uma pena longa: lâmina abaulada, ponta redonda, raque e um fio de luz na borda de baixo"""
    d = Vector(d).normalized(); lado = (Vector(lado) - d * Vector(lado).dot(d)).normalized(); sai = Vector(sai); V, F, G = [], [], []; n = 14
    for i in range(n):
        u = i / (n - 1); r = w * min(1, .45 + u * 1.6) * math.sqrt(max(.0004, 1 - max(0, (u - .74) / .26) ** 2)); c = b0 + d * L * u + lado * curva_ * u * u * L; V += [c - lado * r, c + sai * alto, c + lado * r * .84 + sai * alto * .3, c + lado * r]
    for i in range(n - 1): F += [(i * 4 + k, i * 4 + k + 1, i * 4 + k + 5, i * 4 + k + 4) for k in (0, 1)]; G.append((i * 4 + 2, i * 4 + 3, i * 4 + 7, i * 4 + 6))
    malha(V, F, ('pena', cor), liso=True); malha(V, G, ('pena', borda), liso=True); tubo([b0 + sai * alto, b0 + d * L * .5 + lado * curva_ * .25 * L + sai * alto * 1.1, b0 + d * L * .92 + lado * curva_ * .85 * L + sai * alto], [.007, .005, .002], ('pena', borda), n=5, res=4)


def asa(y, ombro, ponta, n, comp, larg, cores, claras=None, alto=.42, borda='#4F6A58'):
    """asa fechada: três fileiras de cobertura sobre as rêmiges longas, em leque"""
    A, B = Vector(ombro), Vector(ponta); s = -1 if y < 0 else 1; e = (B - A).normalized(); baixo = Vector((e.z, 0, -e.x)); baixo = baixo if baixo.z < 0 else -baixo
    for f in (3, 2, 1, 0):
        m = n + 3 * f if f < 3 else n + 2
        for k in range(m):
            t = k / (m - 1); L = comp * (.36 + .15 * f + .42 * t * (f == 3)); p = A + (B - A) * t * (.6 if f < 3 else .52) + baixo * (alto * (.1 + .23 * f) * (1 - .5 * t)); d = e + baixo * (.4 - .38 * t) * (.6 if f < 3 else 1)
            c = (claras or {}).get((f, k), cores[(k * 2 + f) % len(cores)]); pena(p + Vector((0, y + s * (.075 - .02 * f + .002 * k), 0)), d, baixo, L, larg * (1.15 if f < 3 else 1), c, 'papel' if c == 'papel' else borda, (0, s, 0))


def asa_aberta(y, ombro, comp, larg, cores, brancas=False, borda='#4F6A58'):
    """asa erguida: braço, secundárias para trás, primárias abertas como dedos na ponta"""
    A = Vector(ombro) + Vector((0, y, 0)); s = -1 if y < 0 else 1; C, W = A + Vector((-.3, 0, .34)) * comp, A + Vector((.1, s * .06, .74)) * comp; arco = curva([A, C, W], 10)
    def braco(t): return arco[min(len(arco) - 1, int(t * (len(arco) - 1)))]
    for f, (L, w) in enumerate(((1, 1.05), (.6, 1.15), (.34, 1.1))):
        for k in range(11 - f):  # secundárias
            t = k / (10 - f); a = math.radians(186 - 44 * t); d = Vector((math.cos(a), 0, math.sin(a))); pena(braco(t) + Vector((0, s * (.012 * f + .003 * k), 0)), d, (d.z, 0, -d.x), comp * L * (.62 + .22 * t), larg * w, cores[(k * 2 + f) % len(cores)], borda, (0, s, 0))
        for k in range(9 - f):  # primárias
            t = k / (8 - f); a = math.radians(142 - 62 * t); d = Vector((math.cos(a), 0, math.sin(a))); c = 'papel' if brancas and f == 0 else cores[(k * 2 + f) % len(cores)]; pena(W + Vector((-.05 + .09 * t, s * (.03 + .012 * f + .004 * k), .02)), d, (d.z, 0, -d.x), comp * L * (.9 + .16 * math.sin(math.pi * t)), larg * w * .95, c, borda, (0, s, 0), .06)
    frente = Vector((.16, 0, -.06)) * comp
    P, N = espalha(malha([A, C, W, A + frente * .7], [(0, 1, 2, 3)], ('pena', cores[0])), 420)  # a pele da asa, também coberta de penas
    penas(P + np.array([0, s * .035, 0]), np.tile([-.5, 0, .85], (420, 1)) + np.random.normal(size=(420, 3)) * .12, comp * .2, larg * .62, cores)
    for f in (0, 1):  # penas curtas que cobrem o braço
        for k in range(17): t = k / 16; a = math.radians(178 - 70 * t); d = Vector((math.cos(a), 0, math.sin(a))); pena(braco(t) + frente * (.62 - .42 * f) * (1 - .55 * t) + Vector((0, s * (.06 + .02 * (1 - f) + .002 * k), 0)), d, (d.z, 0, -d.x), comp * (.3 - .05 * (1 - f)), larg * .95, cores[(k + f) % len(cores)], borda, (0, s, 0))


def cauda(base, d, n, comp, larg, cores, cunha=.35, abre=.05):
    b, d = Vector(base), Vector(d).normalized(); lado = Vector((0, 1, 0)); cima = d.cross(lado)
    for k in range(n):
        t = 2 * k / (n - 1) - 1; L = comp * (1 - cunha * abs(t)); dd = (d + lado * t * .16 - cima * t * abre * 3).normalized(); V, F = [], []
        for i in range(8): u = i / 7; r = larg * (.55 + .6 * u) * (1 - max(0, u - .82) * 3.6); p = b + dd * L * u - cima * (.012 * (1 - abs(t)) + .05 * t) + cima * .02 * u; la = (cima * .75 + lado * .66).normalized(); V += [p - la * r, p + lado * -.012, p + la * r]
        for i in range(7): F += [(i * 3, i * 3 + 1, i * 3 + 4, i * 3 + 3), (i * 3 + 1, i * 3 + 2, i * 3 + 5, i * 3 + 4)]
        malha(V, F, ('pena', cores[k % len(cores)]), liso=True)


def bico(base, L, alto, larg, cor, gancho=.3, abre=0):
    """maxila curva com gancho e mandíbula"""
    x, y, z = base
    for cima in (1, 0):
        V, F, n, m = [], [], 14, 12
        for i in range(n):
            u = i / (n - 1); h = alto * ((1 - u ** 1.9) * .95 + .05) * (1 if cima else .55); w = larg * (1 - u ** 1.5) + .006; cz = z - gancho * alto * u ** 2.6 * (1 if cima else .75) - (0 if cima else .012 + abre * u); LL = L * (1 if cima else .9)
            for k in range(m): a = math.pi * k / (m - 1); V.append((x + LL * u, y + math.cos(a) * w, cz + (math.sin(a) * h if cima else -math.sin(a) * h)))
        for i in range(n - 1): F += [(i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k) for k in range(m - 1)] + [(i * m, (i + 1) * m, (i + 1) * m + m - 1, i * m + m - 1)]
        malha(V, F, ('brilho', cor), liso=True)


def pata(x, y, z, alto, cor, r=.035, calca=None):
    tubo([(x - .07, y, z + alto), (x + .03, y, z + alto * .5), (x, y, z + .03)], [r * 1.25, r, r], ('brilho', cor), n=10)
    for a, L in ((-.45, .24), (0, .3), (.45, .24)): tubo([(x, y, z + .035), (x + L * .5 * math.cos(a), y + L * .5 * math.sin(a), z + .06), (x + L * math.cos(a), y + L * math.sin(a), z + .015), (x + (L + .05) * math.cos(a), y + (L + .05) * math.sin(a), z - .015)], [r, r * .85, r * .65, .008], ('brilho', cor), n=8)
    tubo([(x, y, z + .035), (x - .12, y, z + .05), (x - .22, y, z - .01)], [r, r * .8, .01], ('brilho', cor), n=8)


def olho(x, y, z, r=.055, cor='ambar'): esf(x, y, z, r, ('luz', cor, .9), sub=3); esf(x + .008, y - r * .55, z, r * .62, ('brilho', '#050807'), sub=3); esf(x + .02, y - r * 1.1, z + r * .32, r * .2, ('luz', 'papel', 1), sub=2)


NEGRO = ('#111918', '#18211F', '#0D1312', '#1F2B28')


def raven(aberta=False):
    """corvo-comum: bico pesado e curvo, barba de penas pontudas na garganta, cauda em cunha, penas com brilho"""
    S = [(-1.25, 0, .92), (-.75, 0, 1.04), (-.2, 0, 1.2), (.32, 0, 1.5), (.62, 0, 1.92), (.84, 0, 2.2), (1.08, 0, 2.28)]; R = [.1, .3, .46, .45, .33, .3, .17]
    corpo(S, R, lambda p, n: (NEGRO, .55) if p[0] > .72 and p[2] > 2 else (NEGRO, 1.5) if p[0] > .45 and n[0] > .2 and 1.3 < p[2] < 2.1 else (NEGRO, 1), .2, .036)
    bico((1.04, 0, 2.23), .62, .135, .11, '#1A2220', .55); penas(np.array([(1.12 + random.uniform(-.03, .05), random.uniform(-.08, .08), 2.33 + random.uniform(-.03, .04)) for _ in range(260)]), np.tile([1, 0, -.12], (260, 1)) + np.random.normal(size=(260, 3)) * .1, .13, .011, NEGRO)
    olho(1.03, -.225, 2.33, .062); cauda((-1.1, 0, .95), (-1, 0, -.3), 9, 1.25, .1, NEGRO[:3], .3)
    if aberta: asa_aberta(.3, (.3, 0, 1.66), 1.4, .1, NEGRO); asa_aberta(-.38, (.12, 0, 1.55), 1.5, .1, NEGRO)
    else: asa(-.42, (.34, 0, 1.72), (-1.55, 0, .8), 9, 1.25, .085, NEGRO)
    for y, x in ((-.19, .02), (.17, .2)): pata(x, y, 0, .72, '#2B3734', .042); esf(x - .07, y, .82, .19, ('fosco', '#0D1312'), (.95, .85, 1.35)); Q = np.array([(x - .07 + random.gauss(0, .09), y + random.gauss(0, .08), random.uniform(.7, 1.02)) for _ in range(420)]); penas(Q, np.tile([-.1, 0, -1], (420, 1)) + np.random.normal(size=(420, 3)) * .14, .2, .026, NEGRO)


def patch(aberta=False):
    """pega-rabuda: capuz e dorso pretos, barriga e ombro brancos, cauda mais longa que o corpo"""
    B = ('#F2EEE4', '#DDE3D2', '#FFFFFF')
    S = [(-.8, 0, .95), (-.45, 0, 1.02), (0, 0, 1.14), (.36, 0, 1.38), (.58, 0, 1.72), (.78, 0, 1.94), (.97, 0, 1.97)]; R = [.09, .24, .37, .36, .26, .24, .13]
    corpo(S, R, lambda p, n: (B, .9) if (p[2] < 1.22 + .28 * (p[0] + .1) and n[2] < .35 and -.55 < p[0] < .52) else (NEGRO, .6) if p[0] > .6 else (NEGRO, .95), .17, .032, 14000)
    bico((.97, 0, 1.94), .36, .085, .07, '#1A2220', .4); olho(.92, -.17, 2.0, .05); cauda((-.7, 0, .98), (-1, 0, -.22), 9, 2.0, .085, ('#15211D', '#1F332B', '#111918'), .5, .03)
    if aberta: asa_aberta(.24, (.26, 0, 1.46), 1.1, .08, NEGRO, True); asa_aberta(-.31, (.12, 0, 1.38), 1.18, .08, NEGRO, True)
    else: asa(-.34, (.32, 0, 1.55), (-1.0, 0, .92), 8, .92, .07, ('#15211D', '#111918', '#1C2E27'), {(0, k): 'papel' for k in range(8)} | {(1, k): 'papel' for k in range(5)})
    for y, x in ((-.15, .0), (.13, .16)): pata(x, y, 0, .8, '#2B3734', .032)


def relay(aberta=False):
    """pombo-correio: peito cheio, pescoço que brilha, duas faixas escuras na asa e o tubo de mensagem na perna"""
    C = ('#5C6E65', '#6B7E75', '#4F6058'); P = ('#6E9A4C', '#8DB765', '#B08C4A', '#52703F')
    S = [(-.85, 0, .82), (-.45, 0, .9), (.05, 0, 1.02), (.42, 0, 1.3), (.52, 0, 1.66), (.62, 0, 1.92), (.78, 0, 1.94)]; R = [.1, .3, .45, .43, .26, .22, .13]
    corpo(S, R, lambda p, n: (P, .75) if 1.32 < p[2] < 1.76 and p[0] > .1 else (('#5B6E66', '#6B7E75'), .55) if p[2] >= 1.76 else (C, .95), .16, .036, 14000)
    bico((.76, 0, 1.9), .3, .06, .05, '#3A443F', .5); esf(.83, 0, 1.97, .055, ('fosco', 'papel'), (1.1, .9, .7), sub=3); olho(.7, -.185, 1.98, .05); cauda((-.75, 0, .84), (-1, 0, -.12), 8, .8, .1, ('#5B6E66', '#6B7E75', '#4A5B54'), .08, .02)
    if aberta: asa_aberta(.28, (.26, 0, 1.38), 1.1, .085, ('#5C6E65', '#4F6058'), borda='#93A59B'); asa_aberta(-.36, (.12, 0, 1.3), 1.18, .085, ('#6B7E75', '#5C6E65', '#77897F'), borda='#B9C7BD')
    else: asa(-.4, (.36, 0, 1.45), (-1.05, 0, .84), 8, .92, .08, ('#6B7E75', '#77897F', '#61746B'), {(1, k): '#111918' for k in range(1, 11)} | {(3, k): '#111918' for k in range(3, 10)}, borda='#B9C7BD')
    for y, x in ((-.16, .02), (.14, .18)): pata(x, y, 0, .6, '#B08C4A', .036)
    cil(.0, -.2, .27, .062, .19, ('metal', 'ambar')); [anel(.0, -.2, h, .064, .012, ('metal', 'papel'), (0, .0001, 0), 20) for h in (.18, .36)]


AVES = {'raven': (raven, (-.18, 1.32), 4.35, (440, 300)), 'patch': (patch, (-.72, 1.12), 4.35, (440, 300)), 'relay': (relay, (-.12, 1.12), 3.1, (330, 270))}

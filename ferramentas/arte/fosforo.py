# Raven.sh: as salas do centro de computação e as aves, como imagens de um monitor de fósforo (GDD: retrocomputação CRT).
# As cenas são modeladas em 3D (pacote bpy do Blender, Cycles) e passam por um retículo ordenado de poucas cores,
# como os computadores dos anos 80 mostravam fotos: grafite, verde de fósforo, âmbar e papel.
# Só gera imagens; o jogo não usa nada disto em tempo de execução. Ver gerar_salas.py.
import bpy, math, random
import numpy as np
from mathutils import Vector, Matrix, noise
from PIL import Image

COR = dict(grafite='#252D2C', escuro='#141B1A', medio='#44524D', claro='#7F9188', fosforo='#B2D582', ambar='#D8AE63', papel='#F2EEE4', preto='#0B100F', ferro='#5A6862', madeira='#8A6A3E', verde='#6E9A4C')


def rgb(c):
    c = COR.get(c, c).lstrip('#'); v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v) + (1,)


_mats = {}


def material(nome, cor='claro', forca=3.0):
    """fosco | metal | brilho (esmalte liso) | pena | luz (acesa, com força) | folha (cor guardada em cada lâmina)"""
    ch = (nome, cor, forca)
    if ch in _mats: return _mats[ch]
    m = bpy.data.materials.new(str(ch)); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; a = rgb(cor)
    b.inputs['Base Color'].default_value = a; b.inputs['Roughness'].default_value = {'fosco': .85, 'metal': .38, 'brilho': .16, 'pena': .36}.get(nome, .6); b.inputs['Metallic'].default_value = .75 if nome == 'metal' else 0
    if nome == 'luz': b.inputs['Emission Color'].default_value = a; b.inputs['Emission Strength'].default_value = forca if forca < 1 else 1.05; b.inputs['Base Color'].default_value = (0, 0, 0, 1)  # mais que isso estoura e a cor some
    if nome == 'folha':
        v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'cor'; nt.links.new(v.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .34
    _mats[ch] = m; return m


def acaba(o, mat, liso=True, chanfro=0, sub=0):
    bpy.context.view_layer.objects.active = o; o.data.materials.clear(); o.data.materials.append(mat if not isinstance(mat, (str, tuple)) else material(*(mat if isinstance(mat, tuple) else ('fosco', mat))))
    if chanfro: md = o.modifiers.new('c', 'BEVEL'); md.width = chanfro; md.segments = 3; md.limit_method = 'ANGLE'
    if sub: md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = sub
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    for p in o.data.polygons: p.use_smooth = liso
    if liso and chanfro: bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    return o


def malha(v, f, mat, liso=False, **k):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(q) for q in v], [], f); me.validate(); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); return acaba(o, mat, liso, **k)


def cx(x, y, z, w, d, h, mat, chanfro=.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2), rotation=rot); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return acaba(o, mat, chanfro=chanfro)


def cil(x, y, z, r, h, mat, r2=None, n=40, chanfro=.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z), rotation=rot); o = bpy.context.object
    if rot == (0, 0, 0): o.location.z += h / 2
    return acaba(o, mat, chanfro=chanfro)


def esf(x, y, z, r, mat, esc=(1, 1, 1), rot=(0, 0, 0), sub=4, irr=0, freq=1.5):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r); o = bpy.context.object
    s = random.uniform(0, 99)
    for v in o.data.vertices:
        if irr: v.co *= 1 + irr * noise.noise(v.co * freq / r + Vector((s, s, s)))
        v.co = Vector((v.co.x * esc[0], v.co.y * esc[1], v.co.z * esc[2]))
    o.location = (x, y, z); o.rotation_euler = rot; return acaba(o, mat)


def anel(x, y, z, R, r, mat, rot=(0, 0, 0), n=48):
    bpy.ops.mesh.primitive_torus_add(location=(x, y, z), rotation=rot, major_radius=R, minor_radius=r, major_segments=n, minor_segments=12); return acaba(bpy.context.object, mat)


def curva(P, n=12):
    """Catmull-Rom pelos pontos (a mesma curva usada em js/cena.js)"""
    P = [Vector(p) for p in P]; S = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]; c1, c2 = p1 + (p2 - p0) / 6, p2 - (p3 - p1) / 6
        for k in range(n): t = k / n; S.append(p1 * (1 - t) ** 3 + c1 * 3 * t * (1 - t) ** 2 + c2 * 3 * t * t * (1 - t) + p2 * t ** 3)
    return S + [P[-1]]


def tubo(P, r, mat, n=12, suave=True, res=8):
    """galho, cano ou corda; r pode ser um valor por ponto"""
    if len(P) < 3: P = [Vector(P[0]), (Vector(P[0]) + Vector(P[1])) / 2, Vector(P[1])]
    r = [r] * len(P) if not isinstance(r, (list, tuple)) else list(r); m = len(P)
    while len(r) < m: r.append(r[-1])
    S = curva(P, res) if suave else [Vector(p) for p in P]; R = [r[min(m - 1, int(i / res))] * (1 - (i / res) % 1) + r[min(m - 1, int(i / res) + 1)] * ((i / res) % 1) for i in range(len(S))] if suave else r
    v, f = [], []; ref = Vector((.13, .21, 1)).normalized()
    for i, q in enumerate(S):
        t = (S[min(i + 1, len(S) - 1)] - S[max(i - 1, 0)]).normalized(); a = t.cross(ref if abs(t.dot(ref)) < .95 else Vector((1, 0, 0))).normalized(); b = t.cross(a)
        v += [q + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * R[i] for k in range(n)]
    for i in range(len(S) - 1): f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    f += [tuple(range(n))[::-1], tuple(range((len(S) - 1) * n, len(S) * n))]; o = malha(v, f, mat, liso=True); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_auto_smooth(angle=math.radians(50)); return o


def laminas(P, D, comp, larg, cores, nome='folha', curvatura=.35):
    """milhares de lâminas finas (musgo, agulhas de pinheiro, pelo): P = bases, D = direções, comp = comprimentos, cores = rgb por lâmina"""
    P, D = np.asarray(P, float), np.asarray(D, float); n = len(P)
    if not n: return None
    comp = np.broadcast_to(comp, n)[:, None]; D = D / (np.linalg.norm(D, axis=1, keepdims=True) + 1e-9); q = np.random.normal(size=(n, 3)); lado = np.cross(D, q); lado /= np.linalg.norm(lado, axis=1, keepdims=True) + 1e-9
    dob = np.cross(lado, D) * curvatura; w = np.broadcast_to(larg, n)[:, None]
    V = np.stack([P - lado * w, P + lado * w, P + (D * .55 + dob * .25) * comp + lado * w * .8, P + (D * .55 + dob * .25) * comp - lado * w * .8, P + (D + dob) * comp], 1).reshape(-1, 3)
    i = np.arange(n) * 5; quad = np.stack([i, i + 1, i + 2, i + 3], 1); tri = np.stack([i + 3, i + 2, i + 4], 1)
    me = bpy.data.meshes.new('l'); me.vertices.add(n * 5); me.vertices.foreach_set('co', V.ravel()); me.loops.add(n * 7); me.loops.foreach_set('vertex_index', np.concatenate([quad, tri], 1).ravel().astype('i')); me.polygons.add(n * 2)
    ini = np.stack([np.arange(n) * 7, np.arange(n) * 7 + 4], 1).ravel(); me.polygons.foreach_set('loop_start', ini.astype('i')); me.update(calc_edges=True); me.validate()
    c = np.concatenate([np.asarray(cores)[:, :3], np.ones((n, 1))], 1); som = np.array([.78, .78, .97, .97, .97, .97, 1.1]); lc = np.repeat(c, 7, 0); lc[:, :3] *= np.tile(som, n)[:, None]
    at = me.color_attributes.new('cor', 'FLOAT_COLOR', 'CORNER'); at.data.foreach_set('color', np.clip(lc, 0, 1).ravel()); o = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(o); me.materials.append(material(nome)); return o


def mistura(cores, n, varia=.14):
    C = np.array([rgb(c)[:3] for c in cores]); return C[np.random.randint(0, len(C), n)] * np.random.uniform(1 - varia, 1 + varia, (n, 1))


def espalha(o, n):
    """n pontos sorteados na superfície do objeto, no espaço do mundo, com a normal"""
    me = o.data; me.calc_loop_triangles(); T = me.loop_triangles; M = np.array(o.matrix_basis); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    t = np.empty(len(T) * 3, 'i'); T.foreach_get('vertices', t); t = t.reshape(-1, 3); A, B, C = V[t[:, 0]], V[t[:, 1]], V[t[:, 2]]; N = np.cross(B - A, C - A); ar = np.linalg.norm(N, axis=1); k = np.random.choice(len(t), n, p=ar / ar.sum())
    r1, r2 = np.sqrt(np.random.rand(n, 1)), np.random.rand(n, 1); return A[k] * (1 - r1) + B[k] * r1 * (1 - r2) + C[k] * r1 * r2, N[k] / (ar[k][:, None] + 1e-9)


def limpa(semente=3):
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); [bpy.data.meshes.remove(m) for m in list(bpy.data.meshes) if not m.users]; random.seed(semente); np.random.seed(semente)


def grupo(fn, *a, x=0, y=0, z=0, gira=0, esc=1, **k):
    antes = set(bpy.data.objects); r = fn(*a, **k); bpy.context.view_layer.update(); M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(gira), 4, 'Z') @ Matrix.Scale(esc, 4)
    for o in set(bpy.data.objects) - antes: o.matrix_world = M @ o.matrix_world
    return r


def area(x, y, z, watts, tam, cor='#FFFFFF', alvo=(0, 0, 0)):
    d = bpy.data.lights.new('a', 'AREA'); d.energy = watts; d.size = tam; d.color = rgb(cor)[:3]; o = bpy.data.objects.new('a', d); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (Vector(alvo) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o


def ponto(x, y, z, watts, cor='fosforo', raio=.12):
    d = bpy.data.lights.new('p', 'POINT'); d.energy = watts; d.shadow_soft_size = raio; d.color = rgb(cor)[:3]; o = bpy.data.objects.new('p', d); bpy.context.collection.objects.link(o); o.location = (x, y, z)


def foco(de, para, watts, cor='ambar', abre=50, raio=.1, borda=.35):
    d = bpy.data.lights.new('f', 'SPOT'); d.energy = watts; d.spot_size = math.radians(abre); d.spot_blend = borda; d.shadow_soft_size = raio; d.color = rgb(cor)[:3]; o = bpy.data.objects.new('f', d); bpy.context.collection.objects.link(o); o.location = de; o.rotation_euler = (Vector(para) - Vector(de)).to_track_quat('-Z', 'Y').to_euler()


def camera(de, para, lente=28, orto=None):
    c = bpy.data.cameras.new('c'); c.lens = lente; c.clip_end = 300
    if orto: c.type = 'ORTHO'; c.ortho_scale = orto
    o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = de; o.rotation_euler = (Vector(para) - Vector(de)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o


def render(arq, w, h, amostras=48, transparente=False, mundo=.05, cor='#9FC7A8'):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = amostras; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100
    s.render.film_transparent = transparente; s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    if not s.world: s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True; bg = s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = rgb(cor); bg.inputs[1].default_value = mundo; s.render.filepath = arq; bpy.ops.render.render(write_still=True)


# ---------- o retículo: cada ponto só pode ter uma das cores do monitor ----------
VERDES = ['#0B100F', '#17211E', '#293A33', '#456049', '#769A5C', '#B2D582', '#F2EEE4']
AMBARES = ['#0B100F', '#211C12', '#453719', '#7D6231', '#B08C4A', '#D8AE63', '#F2EEE4']
BAYER = np.array([[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22], [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]]) / 64 + 1 / 128


def reticula(im, ganho=1.0, gama=1.0, niveis=None):
    """imagem comum -> poucas cores, com a passagem entre elas feita de pontos"""
    a = np.asarray(im.convert('RGBA')).astype('float32') / 255; h, w = a.shape[:2]; B = np.tile(BAYER, (h // 8 + 1, w // 8 + 1))[:h, :w]
    L = np.clip((a[..., :3] @ [.3, .59, .11]) * ganho, 0, 1) ** gama
    quente = np.clip((a[..., 0] - a[..., 1]) / (a[..., :3].max(-1) + .04) * 3.2 + .12, 0, 1)
    k = L * 6; base = np.floor(k); i = np.clip(base + (k - base > B), 0, 6).astype(int)
    V, A = (np.array([[int(c[j:j + 2], 16) for j in (1, 3, 5)] for c in p], 'uint8') for p in (VERDES, AMBARES))
    usa = quente > np.roll(B, 3, 1); s = np.where(usa[..., None], A[i], V[i]); al = np.where(a[..., 3] > .5, 255, 0).astype('uint8')
    return Image.fromarray(np.dstack([s, al]).astype('uint8'))

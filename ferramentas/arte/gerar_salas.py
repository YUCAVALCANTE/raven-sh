# Gera img/fosforo/: a entrada, uma sala por console e as aves (com asa aberta).
# Preparar:  python3.11 -m venv /tmp/bl && /tmp/bl/bin/pip install bpy==5.0.1 pillow numpy
# Usar:      /tmp/bl/bin/python ferramentas/arte/gerar_salas.py [salas | 0..11 | turno | t0..t14 | aves]
import os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fosforo import *
import salas, aves, turno

SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'img', 'fosforo'); os.makedirs(SAIDA, exist_ok=True); CRU = os.environ.get('CRU')  # CRU=pasta guarda a imagem antes do retículo


def foto(nome, w, h, amostras=48, k=2, **o):
    arq = os.path.join(CRU or tempfile.gettempdir(), nome + '-cru.png'); render(arq, int(w * k), int(h * k), amostras, **o); return Image.open(arq).convert('RGBA')


R = float(os.environ.get('RASCUNHO', 1))  # .5 confere rápido


def sala(n):
    """a sala em tamanho de fundo (mostrada a 2x) e, para o mapa, a miniatura com retículo próprio"""
    limpa(n + 5); salas.SALAS[n](); w, h = (960, 440) if n == 0 else (960, 540); w, h = int(w * R), int(h * R); im = foto(f'sala-{n}', w, h, 40, 1.5)
    def guarda(nome, w, h): reticula(im.resize((w, h), Image.LANCZOS), .95, .6).convert('RGB').save(os.path.join(SAIDA, nome + '.webp'), lossless=True, method=6)
    guarda(f'sala-{n}', w, h); n and guarda(f'mini-{n}', 320, 180); print('ok sala', n, flush=True)


def chamado(n):
    """uma sala do corte do turno da noite; a acesa e a apagada (chamado que ainda não abriu)"""
    limpa(n + 40); turno.CHAMADOS[n](); w, h = turno.TAMANHO.get(n, (320, 200)); w, h = int(w * R), int(h * R); im = foto(f'turno-{n}', w, h, 48, 2.5).resize((w, h), Image.LANCZOS)
    reticula(im, 1.15, .6).convert('RGB').save(os.path.join(SAIDA, f'turno-{n}.webp'), lossless=True, method=6); print('ok turno', n, flush=True)


def contorno(im):
    """um fio de luz na borda da ave, para ela não sumir na sala escura"""
    a = np.asarray(im).copy(); cheio = a[..., 3] > 0; f = np.pad(cheio, 1); miolo = f[:-2, 1:-1] & f[2:, 1:-1] & f[1:-1, :-2] & f[1:-1, 2:]
    fio = cheio & ~miolo & (a[..., 1] < 0x99); a[fio, :3] = [0x76, 0x9A, 0x5C]; return Image.fromarray(a)


def ave(nome, aberta=False):
    f, (x, z), larg, (w, h) = aves.AVES[nome]; limpa(3); f(aberta); alto = 1.75 if aberta else 1; h2 = int(h * alto); z += larg * h / w * (alto - 1) / 2; arq = nome + ('-asas' if aberta else '')
    area(-3, -4, 5, 520, 2.5, 'papel', (0, 0, 1.2)); area(3.4, 2.4, 3.4, 880, 1.6, 'fosforo', (.2, 0, 1.4)); area(-3.6, 2.6, 1.6, 520, 1.6, 'ambar', (-.4, 0, 1)); area(2.5, -3, .6, 90, 2, 'ambar', (0, 0, 1))
    camera((x, -20, z + 1.4), (x, 0, z), orto=larg * max(1, h2 / w)); acabar(arq, foto(arq, int(w * R), int(h2 * R), 48, transparente=True, mundo=.25), int(w * R), int(h2 * R)); print('ok', arq, flush=True)


def acabar(arq, im, w, h):
    """a ave em dois tamanhos: o inteiro (telas densas e entrada) e a metade (-p), cada um com o próprio retículo"""
    for sufixo, d in (('', 1), ('-p', 2)):
        contorno(reticula(im.resize((w // d, h // d), Image.LANCZOS), 1.25, .58)).save(os.path.join(SAIDA, arq + sufixo + '.webp'), lossless=True, method=6)


if __name__ == '__main__':
    for a in sys.argv[1:] or ['salas']: [sala(n) for n in salas.SALAS] if a == 'salas' else [ave(n, k) for n in aves.AVES for k in (False, True)] if a == 'aves' else [chamado(n) for n in turno.CHAMADOS] if a == 'turno' else chamado(int(a[1:])) if a[0] == 't' else ave(*a.split('-')) if a.split('-')[0] in aves.AVES else sala(int(a))

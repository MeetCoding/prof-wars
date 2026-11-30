"""Prof Wars stage v5: IIT Roorkee in pixel art (3 px grid), lit from the upper right.

What changed from v4 (TASKS.md phases 2.3, 3.3, 3.4):
- the floor sits 240 px higher, so a thick ground band (paving, kerb, lawn, soil) fills the bottom of the view;
  every platform moved up by the same amount, so jumps and roofs are unchanged
- hue-shifted shading (cool shadows, warm light), dithered plaster/brick texture, rain stains, chipped cornices
- cornice and contact shadows, recessed windows (some open, curtained, lit, with AC units), cast shadows
- leaf-cluster trees, flat-bottomed pixel clouds on their own drifting layer, atmospheric perspective
- campus props: parked cycles, notice board with posters, chai stall, fest banner, bins, scooter, bench
- a foreground layer (parallax 1.25): tree trunks, lamp posts, bushes and marigold beds in front of the fighters
The flag cloth, banners, birds, leaves and sun shafts are animated live in src/game/stage.js.

Writes PNG layers + stage.json into frontend/public/sprites/background and src/game/stage.json.
Run: python3 tools/stage/build_stage.py"""
import json, math, os, random
import numpy as np
from PIL import Image, ImageDraw

PX = 3                       # pixel-art grid
W, H = 3840, 2160            # world
DY = -240                    # v5: everything moved up to make room for the ground band
FLOOR = 2040 + DY            # 1800
OUT = os.path.join(os.path.dirname(__file__), '../../frontend/public/sprites/background')
SRC = os.path.join(os.path.dirname(__file__), '../../frontend/src/game/stage.json')
rng = random.Random(7)
np.random.seed(7)

# typical fighting camera (used to line up the parallax layers with the floor): see Game.updateCamera
CAM_ZOOM = 1.25
CAM_Y = FLOOR - (1080 / CAM_ZOOM) * 0.78
HORIZON = (FLOOR - CAM_Y) * CAM_ZOOM  # where the floor sits on a 1080-tall view


def C(h, a=255):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (a,)


def base(w, h): return Image.new('RGBA', (math.ceil(w / PX), math.ceil(h / PX)), (0, 0, 0, 0))
def up(im): return im.resize((im.width * PX, im.height * PX), Image.NEAREST)
def b(v): return round(v / PX)  # world px -> base px
def bw(v): return round((v + DY) / PX)  # v4 world y -> v5 base px


def ground_line(p, horizon_view):
    """layer-pixel y where a parallax layer's ground should sit so it lines up behind the floor"""
    k = CAM_ZOOM * p + (1 - p)
    return horizon_view / k + CAM_Y * p


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0 + 1 / 32


def bayer(w, h, ox=0, oy=0):
    t = np.tile(BAYER, (h // 4 + 2, w // 4 + 2))
    return t[oy % 4:oy % 4 + h, ox % 4:ox % 4 + w]


def vnoise(w, h, cell, seed=0, wrap=False):
    r = np.random.RandomState(seed)
    if wrap:
        # periodic in x with period w, so layers tile seamlessly in the endless campus
        gc = max(2, round(w / cell))
        g = r.rand(h // cell + 3, gc)
        g3 = np.concatenate([g, g, g], axis=1)
        im = Image.fromarray((g3 * 255).astype(np.uint8)).resize((3 * w, (h // cell + 3) * cell), Image.BILINEAR)
        return np.asarray(im, dtype=np.float32)[:h, w:2 * w] / 255.0
    g = r.rand(h // cell + 3, w // cell + 3)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize(((w // cell + 3) * cell, (h // cell + 3) * cell), Image.BILINEAR)
    return np.asarray(im, dtype=np.float32)[:h, :w] / 255.0


class P:
    """drawing in base pixels; effects run on the numpy view of the image"""
    def __init__(s, im): s.im = im; s.d = ImageDraw.Draw(im)
    def rect(s, x0, y0, x1, y1, c):
        if x1 > x0 and y1 > y0: s.d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=C(c) if isinstance(c, str) else c)
    def poly(s, pts, c): s.d.polygon(pts, fill=C(c))
    def ell(s, x0, y0, x1, y1, c): s.d.ellipse([x0, y0, x1, y1], fill=C(c) if isinstance(c, str) else c)
    def line(s, pts, c, w=1): s.d.line(pts, fill=C(c), width=w)
    def px(s, x, y, c):
        if 0 <= x < s.im.width and 0 <= y < s.im.height: s.im.putpixel((x, y), C(c))

    def dither(s, x0, y0, x1, y1, c, dens, only_on=None, keep_alpha=True):
        """ordered-dither colour c into a rect; dens is a float or an array (h, w) in 0..1"""
        if not np.isscalar(dens):
            dens = dens[max(0, -y0):, max(0, -x0):]  # clip the density map with the rect
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(s.im.width, x1), min(s.im.height, y1)
        if x1 <= x0 or y1 <= y0: return
        a = np.array(s.im)
        reg = a[y0:y1, x0:x1]
        th = bayer(x1 - x0, y1 - y0, x0, y0)
        d = dens if np.isscalar(dens) else dens[:y1 - y0, :x1 - x0]
        m = th < d
        if keep_alpha: m &= reg[..., 3] > 0
        if only_on is not None:
            oc = np.array(C(only_on))
            m &= np.all(reg == oc, axis=-1)
        reg[m] = C(c)
        a[y0:y1, x0:x1] = reg
        s.im.paste(Image.fromarray(a))
        s.d = ImageDraw.Draw(s.im)

    def vgrad(s, x0, y0, x1, y1, c, d0, d1, **kw):
        h, w = y1 - y0, x1 - x0
        if h <= 0 or w <= 0: return
        g = np.linspace(d0, d1, h)[:, None] * np.ones((1, w))
        s.dither(x0, y0, x1, y1, c, g, **kw)

    def hgrad(s, x0, y0, x1, y1, c, d0, d1, **kw):
        h, w = y1 - y0, x1 - x0
        if h <= 0 or w <= 0: return
        g = np.ones((h, 1)) * np.linspace(d0, d1, w)[None, :]
        s.dither(x0, y0, x1, y1, c, g, **kw)

    def texture(s, x0, y0, x1, y1, c, cell=6, lo=0.62, amount=0.5, seed=1):
        """blotchy material texture: noise above `lo` gets dithered in"""
        w, h = x1 - x0, y1 - y0
        if w <= 0 or h <= 0: return
        n = vnoise(w, h, cell, seed, wrap=(x0 <= 0 and x1 >= s.im.width))  # full-width textures tile
        s.dither(x0, y0, x1, y1, c, np.clip((n - lo) / (1 - lo), 0, 1) * amount)


def wrapped(width, x, extent, draw):
    """draw at x, plus a copy one tile over when it crosses the left or right edge (seamless tiling)"""
    draw(x)
    if x - extent < 0: draw(x + width)
    if x + extent > width: draw(x - width)


# ---------------------------------------------------------------- palettes (sun upper right: cool shadows, warm light)
OUTL = '#3b3038'
SKYC = '#4f9fe3'
PLASTER = dict(hi='#fff8ea', base='#f1e7d3', mid='#e0d2b9', sh='#c3b3a6', deep='#9a8a98', line='#5d4f5c')
SAND = dict(hi='#f7e7c4', base='#e8d3a8', mid='#d2b98d', sh='#ad977f', deep='#80707a')
BRICK = dict(hi='#de8d5c', base='#c4673f', mid='#a8553a', sh='#86443e', deep='#5f333d', mortar='#dcb89a')
CONC = dict(hi='#eeebe3', base='#d4cfc5', mid='#bab4ab', sh='#9894a0', deep='#6f6d7f')
GLASS = dict(dark='#2f4763', base='#456b8f', mid='#6e98ba', hi='#b5d6e8', glint='#eaf6fb')
CURTAINS = ['#c95b4a', '#e2b04a', '#6c8fbf', '#7aa56a', '#d98aa8', '#efe6d2']
GRASS = dict(hi='#a7d86a', base='#6fb84f', mid='#4f9a43', sh='#3a7a3f', deep='#2b5a3e')
LEAF = dict(hi='#b5dc6f', base='#6fae4f', mid='#4f8f47', sh='#386f44', deep='#28513f')
BARK = dict(hi='#9b7653', base='#7a5a40', sh='#5a4135', deep='#3d2e2f')
SOIL = dict(hi='#a37a55', base='#86603f', mid='#6e4c35', sh='#56392f', deep='#3e2a2b')
MARIGOLD = ['#ffb627', '#ff8f1f', '#ffd24a']

# ---------------------------------------------------------------- platforms (world px)
# feet stand at y. Full jump ~455 px, so every roof is <= 440 above whatever you jump from.
ROOF = 1620 + DY
PLAT = [
    dict(name='library_roof', x=150, w=760, y=ROOF),
    dict(name='library_canopy', x=430, w=200, y=1500 + DY),
    dict(name='thomason_wing_west', x=1170, w=440, y=ROOF),
    dict(name='thomason_portico', x=1610, w=500, y=1600 + DY),
    dict(name='thomason_wing_east', x=2110, w=440, y=ROOF),
    dict(name='thomason_dome_drum', x=1700, w=320, y=1440 + DY),
    dict(name='thomason_lantern', x=1805, w=110, y=1290 + DY),
    dict(name='ece_step_1', x=2640, w=130, y=1770 + DY),
    dict(name='ece_step_2', x=2950, w=130, y=1510 + DY),
    dict(name='ece_step_3', x=2640, w=130, y=1250 + DY),
    dict(name='ece_step_4', x=2950, w=130, y=990 + DY),
    dict(name='ece_top', x=2700, w=320, y=740 + DY),
    dict(name='civil_roof', x=3170, w=620, y=1640 + DY),
    dict(name='civil_fin_deck', x=3380, w=200, y=1520 + DY),
]
FLAG = dict(x=2060 + 9, y=1380 + DY, w=72, h=54)   # live flag cloth (stage.js) hangs from this pole top
BANNER = dict(x0=1000, x1=1140, y=FLOOR - 330, text='THOMSO')  # live fest banner between two lamp posts


# ---------------------------------------------------------------- sky (parallax 0.04)
def sky():
    w, h = 2004, 1122
    im = base(w, h); d = P(im)
    bands = ['#3f8fdb', '#4a99e1', '#56a3e6', '#63adea', '#72b6ed', '#83c0ef', '#96caf1', '#aad3f1', '#bfdcef', '#d3e4ea', '#e6ebe2', '#f6eed8']
    bh = im.height / len(bands)
    for i, c in enumerate(bands):
        d.rect(0, int(i * bh), im.width, int((i + 1) * bh) + 1, c)
    for i in range(len(bands) - 1):  # dithered seams, 6 px tall
        y = int((i + 1) * bh)
        d.vgrad(0, y - 6, im.width, y, bands[i + 1], 0.0, 0.5)
        d.vgrad(0, y, im.width, y + 6, bands[i], 0.5, 0.0)
    # sun: upper right, stepped halo
    sx, sy = int(im.width * 0.78), 70
    for r, c, a in [(46, '#fff3c4', 0.35), (34, '#fff3c4', 0.6)]:
        n = np.zeros((2 * r + 1, 2 * r + 1))
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
        n[(xx ** 2 + yy ** 2) <= r * r] = a
        d.dither(sx - r, sy - r, sx + r + 1, sy + r + 1, c, n)
    d.ell(sx - 22, sy - 22, sx + 22, sy + 22, '#fff6d6'); d.ell(sx - 18, sy - 18, sx + 18, sy + 18, '#ffffff')
    return up(im).crop((0, 0, w, h))


# ---------------------------------------------------------------- clouds (own layer, drifts in stage.js)
def cloud(d, cx, cy, s, seed):
    r = random.Random(seed)
    lumps = [(r.randint(-40, 40), r.randint(-10, 6), r.randint(10, 22)) for _ in range(6)] + [(0, -14, 20), (-24, -4, 15), (26, -4, 15)]
    blob = Image.new('L', (int(180 * s), int(90 * s)), 0)
    bd = ImageDraw.Draw(blob)
    ox, oy = blob.width // 2, int(blob.height * 0.62)
    for dx, dy, rr in lumps:
        rr = rr * s; x, y = ox + dx * s, oy + dy * s
        bd.ellipse([x - rr, y - rr, x + rr, y + rr], fill=255)
    a = np.array(blob) > 0
    a[int(oy + 8 * s):, :] = False  # flat bottom
    hgt, wid = a.shape
    col = np.zeros((hgt, wid, 4), np.uint8)
    ys, xs = np.nonzero(a)
    top = ys.min() if len(ys) else 0
    for y, x in zip(ys, xs):
        t = (y - top) / max(1, a[:, x].nonzero()[0].max() - top + 1) if a[:, x].any() else 0
        lit = x > wid * 0.55 and t < 0.35
        c = '#ffffff' if t < 0.45 else '#e9f2f9' if t < 0.75 else '#c9dcec'
        if lit: c = '#fffdf3'
        col[y, x] = C(c)
    # stepped bottom shadow band
    bot = int(oy + 8 * s)
    for x in range(wid):
        col_y = np.nonzero(a[:, x])[0]
        if len(col_y) and col_y.max() >= bot - 2:
            for k in range(3):
                yy = bot - 1 - k
                if a[yy, x]: col[yy, x] = C('#b3cbe0' if k == 0 else '#c9dcec')
    img = Image.fromarray(col)
    x, y = int(cx - ox), int(cy - oy)
    sx, sy = max(0, -x), max(0, -y)
    if sx >= img.width: return
    d.im.alpha_composite(img.crop((sx, sy, img.width, img.height)), (x + sx, y + sy))


def clouds():
    w, h = 2208, 1122
    im = base(w, h); d = P(im)
    for i, (cx, cy, s) in enumerate([(70, 60, 1.0), (260, 115, 0.7), (420, 45, 0.85), (560, 150, 1.15), (690, 80, 0.6)]):
        wrapped(im.width, cx, 110 * s, lambda x, cy=cy, s=s, i=i: cloud(d, x, cy, s, i + 3))
    return up(im).crop((0, 0, w, h))


# ---------------------------------------------------------------- hills (0.12): Shivalik ridges, hazy
def hills():
    w, h = 2160, 1209
    im = base(w, h); d = P(im)
    g = b(ground_line(0.12, HORIZON - 70))
    T = 2 * math.pi / im.width  # whole periods across the layer, so the ridges tile seamlessly
    for col, top, amp, k, ph, tex in [('#b4bfdc', g - 80, 22, 2, 0.3, '#a5b1d4'), ('#99a6cf', g - 52, 17, 3, 1.7, '#8b98c4')]:
        f = k * T
        pts = [(0, im.height)]
        for x in range(0, im.width + 2, 2):
            y = top + amp * math.sin(x * f + ph) + 8 * math.sin(x * f * 3 + ph * 2) + 3 * math.sin(x * 24 * T + ph)
            pts.append((x, int(y)))
        pts.append((im.width, im.height)); d.poly(pts, col)
        d.texture(0, top - amp - 12, im.width, im.height, tex, cell=5, lo=0.55, amount=0.55, seed=int(ph * 10))
    d.rect(0, g, im.width, im.height, '#8b98c4')
    return up(im).crop((0, 0, w, h))


# ---------------------------------------------------------------- far campus (0.32): hostels, water tank, trees; low contrast
def campus_far():
    w, h = 2544, 1425
    im = base(w, h); d = P(im)
    ground = b(ground_line(0.32, HORIZON - 40))
    x = 0
    while x < im.width - 30:
        bwid, bh = rng.randint(40, 90), rng.randint(28, 56)
        bwid = min(bwid, im.width - x)
        roof = rng.choice(['flat', 'flat', 'slope', 'tank'])
        d.rect(x, ground - bh, x + bwid, ground + 40, '#a4b0c8')
        d.rect(x + bwid - 4, ground - bh, x + bwid, ground + 40, '#b4bfd3')  # sunlit edge
        if roof == 'slope': d.poly([(x - 2, ground - bh), (x + bwid // 2, ground - bh - 10), (x + bwid + 2, ground - bh)], '#9aa5bf')
        if roof == 'tank':
            tx = x + rng.randint(6, max(7, bwid - 16)); d.rect(tx, ground - bh - 12, tx + 10, ground - bh, '#97a2bc'); d.rect(tx + 2, ground - bh - 18, tx + 8, ground - bh - 12, '#97a2bc')
        for wy in range(ground - bh + 6, ground - 4, 8):
            for wx in range(x + 4, x + bwid - 6, 7):
                if rng.random() < 0.9: d.rect(wx, wy, wx + 3, wy + 4, '#8f9cb9')
        x += bwid + rng.randint(10, 40)
    for x in range(0, im.width, 14):
        r = rng.randint(8, 14)
        def blob(x, r=r):
            d.ell(x - r, ground - r - 4, x + r, ground + r - 4, '#86a597')
            d.ell(x - r + 3, ground - r - 3, x + r // 2, ground - 4, '#93b0a2')
        wrapped(im.width, x, r, blob)
    d.rect(0, ground, im.width, im.height, '#86a597')
    return up(im).crop((0, 0, w, h))


# ---------------------------------------------------------------- trees (shared by mid layer, play plane and foreground)
def leaf_cluster(d, cx, cy, r, pal, seed, light=True):
    """a canopy built from overlapping leaf clumps, lit from the upper right"""
    rr = random.Random(seed)
    clumps = [(rr.uniform(-1, 1) * r * 0.8, rr.uniform(-0.8, 0.5) * r * 0.7, rr.uniform(0.38, 0.6) * r) for _ in range(9)]
    clumps.sort(key=lambda c: c[1])
    for dx, dy, cr in clumps:  # dark base mass
        d.ell(cx + dx - cr, cy + dy - cr, cx + dx + cr, cy + dy + cr, pal['sh'])
    for dx, dy, cr in clumps:  # mid tone, shifted up-right
        d.ell(cx + dx - cr * 0.85 + cr * 0.12, cy + dy - cr * 0.9, cx + dx + cr * 0.85, cy + dy + cr * 0.55, pal['mid'])
    for dx, dy, cr in clumps:
        if dy < r * 0.25:
            d.ell(cx + dx - cr * 0.55 + cr * 0.3, cy + dy - cr * 0.85, cx + dx + cr * 0.7, cy + dy + cr * 0.1, pal['base'])
    if light:
        for dx, dy, cr in clumps:
            if dx > -r * 0.2 and dy < 0:
                d.ell(cx + dx + cr * 0.1, cy + dy - cr * 0.75, cx + dx + cr * 0.6, cy + dy - cr * 0.25, pal['hi'])
    # leafy edge breakup: scatter single pixels of the dark tone around the rim
    x0, y0, x1, y1 = int(cx - r * 1.5), int(cy - r * 1.4), int(cx + r * 1.5), int(cy + r * 1.1)
    d.texture(x0, y0, x1, y1, pal['deep'], cell=3, lo=0.7, amount=0.6, seed=seed)


def tree(d, x, ground, th, r, pal=LEAF, bark=BARK, seed=0):
    d.rect(x - 3, ground - th, x + 4, ground, bark['base'])
    d.rect(x + 2, ground - th, x + 4, ground, bark['hi'])
    d.rect(x - 3, ground - th, x - 1, ground, bark['sh'])
    d.poly([(x - 3, ground - th // 2), (x - 12, ground - th + 4), (x - 10, ground - th + 2), (x - 1, ground - th // 2 - 6)], bark['sh'])
    d.poly([(x + 3, ground - th // 2 - 4), (x + 13, ground - th + 2), (x + 11, ground - th), (x + 2, ground - th // 2 - 10)], bark['base'])
    d.rect(x - 6, ground - 2, x + 7, ground, bark['deep'])  # root flare
    leaf_cluster(d, x, ground - th - r * 0.3, r, pal, seed)


# ---------------------------------------------------------------- mid trees (0.6)
def trees_mid():
    w, h = 3072, 1728
    im = base(w, h); d = P(im)
    ground = b(ground_line(0.6, HORIZON - 10))
    pal = dict(hi='#a6cf79', base='#73aa62', mid='#5a925a', sh='#477a55', deep='#3a6550')  # hazier than the play plane
    bark = dict(hi='#8a7563', base='#6d5b4f', sh='#57483f', deep='#44383a')
    xs = []
    x = 10
    while x < im.width - 20:
        xs.append(x); x += rng.randint(30, 62)
    for i, x in enumerate(xs):
        th, r = rng.randint(36, 66), rng.randint(20, 32)
        wrapped(im.width, x, r * 1.6, lambda x, th=th, r=r, i=i: tree(d, x, ground, th, r, pal, bark, seed=100 + i))
    d.rect(0, ground, im.width, im.height, '#5c9a56')
    d.texture(0, ground, im.width, ground + 30, '#4f8a4f', cell=3, lo=0.5, amount=0.6, seed=3)
    return up(im).crop((0, 0, w, h))


# ---------------------------------------------------------------- building helpers
def roof_cap(d, x0, x1, y, c='#fff7e2', under='#a8987c'):
    """bright coping on every standable roof: this is how players see where to land"""
    d.rect(x0 - 2, y - 2, x1 + 2, y + 1, OUTL)
    d.rect(x0 - 1, y - 1, x1 + 1, y + 1, c)
    d.rect(x0 - 1, y + 1, x1 + 1, y + 2, under)
    # chipped bits
    for k in range(max(1, (x1 - x0) // 60)):
        cx = rng.randint(x0 + 4, max(x0 + 5, x1 - 6))
        d.rect(cx, y - 1, cx + rng.randint(1, 3), y, under)


def cornice(d, x0, x1, y, pal, depth=3):
    """projecting ledge: lit top, outline, then a cool shadow band falling on the wall below"""
    d.rect(x0 - 2, y, x1 + 2, y + 3, OUTL)
    d.rect(x0 - 1, y, x1 + 1, y + 2, pal['hi'])
    d.rect(x0 - 1, y + 2, x1 + 1, y + 3, pal['mid'])
    d.vgrad(x0, y + 3, x1, y + 3 + depth * 2, pal['sh'], 1.0, 0.2)


def facade(d, x0, x1, y0, y1, pal, seed, stains=True):
    d.rect(x0, y0, x1, y1, OUTL)
    d.rect(x0 + 1, y0 + 1, x1 - 1, y1, pal['base'])
    d.texture(x0 + 1, y0 + 1, x1 - 1, y1, pal['mid'], cell=6, lo=0.64, amount=0.38, seed=seed)
    d.texture(x0 + 1, y0 + 1, x1 - 1, y1, pal['hi'], cell=4, lo=0.75, amount=0.35, seed=seed + 50)
    # sunlit right edge, shaded left edge (sun upper right)
    d.rect(x1 - 4, y0 + 1, x1 - 1, y1, pal['hi'])
    d.hgrad(x0 + 1, y0 + 1, x0 + 10, y1, pal['sh'], 0.8, 0.0)
    # contact shadow at the ground and grime at the base
    d.vgrad(x0 + 1, y1 - 12, x1 - 1, y1, pal['sh'], 0.0, 0.9)
    d.vgrad(x0 + 1, y1 - 4, x1 - 1, y1, pal['deep'], 0.0, 0.7)


def window(d, x, y, ww, wh, pal, kind, arch=False, curtain=None):
    """recessed window: frame, reveal shadow on the left/top (sun from the upper right), sill, stain"""
    d.rect(x - 1, y - 1, x + ww + 1, y + wh + 2, pal['line'] if 'line' in pal else OUTL)
    if arch: d.ell(x - 1, y - ww // 2 - 1, x + ww, y + ww // 2, pal['line'] if 'line' in pal else OUTL)
    if kind == 'open':
        d.rect(x, y, x + ww, y + wh, '#2c2630')
        d.rect(x + ww - 2, y, x + ww, y + wh, '#4a3f48')
    elif kind == 'lit':
        d.rect(x, y, x + ww, y + wh, '#ffd77a'); d.rect(x, y + wh // 2, x + ww, y + wh, '#f0b955')
    else:
        d.rect(x, y, x + ww, y + wh, GLASS['base'])
        d.rect(x, y + wh * 2 // 3, x + ww, y + wh, GLASS['dark'])
        for k in range(0, ww + wh, 7):  # diagonal reflection
            for t in range(2):
                xx, yy = x + ww - 1 - (k - t), y + t + (k - t) // 2
                if x <= xx < x + ww and y <= yy < y + wh: d.px(xx, yy, GLASS['hi'])
        d.px(x + ww - 2, y + 1, GLASS['glint'])
    if arch:
        d.ell(x, y - ww // 2, x + ww - 1, y + ww // 2 - 1, GLASS['base'] if kind != 'open' else '#2c2630')
        d.rect(x, y, x + ww, y + 1, pal['line'] if 'line' in pal else OUTL)
    if curtain:
        d.rect(x, y, x + max(2, ww // 3), y + wh, curtain)
        d.rect(x + max(2, ww // 3) - 1, y, x + max(2, ww // 3), y + wh, '#00000040')
    # reveal shadow (left + top)
    d.rect(x, y, x + 1, y + wh, '#2a2a3a')
    d.rect(x, y, x + ww, y + 1, '#2a2a3a')
    # sill + rain stain under it
    d.rect(x - 2, y + wh + 1, x + ww + 2, y + wh + 3, pal['hi'])
    d.rect(x - 2, y + wh + 3, x + ww + 2, y + wh + 4, pal['sh'])
    n = rng.randint(6, 18)
    d.vgrad(x + 1, y + wh + 4, x + ww - 1, y + wh + 4 + n, pal['sh'], 0.55, 0.0)


def ac_unit(d, x, y):
    d.rect(x, y, x + 12, y + 8, OUTL); d.rect(x + 1, y + 1, x + 11, y + 7, '#d9d6cf'); d.rect(x + 9, y + 1, x + 11, y + 7, '#eeebe3')
    for k in range(3): d.rect(x + 2, y + 2 + k * 2, x + 8, y + 3 + k * 2, '#9a96a0')
    d.vgrad(x + 3, y + 8, x + 5, y + 20, '#8e8a96', 0.6, 0.0)  # drip stain


def poster(d, x, y, w, h, c):
    d.rect(x, y, x + w, y + h, '#f3eee2'); d.rect(x + 1, y + 1, x + w - 1, y + h // 3, c)
    for k in range(y + h // 3 + 2, y + h - 1, 3): d.rect(x + 2, k, x + w - 2 - rng.randint(0, 3), k + 1, '#8f8578')
    d.rect(x + w - 1, y, x + w, y + h, '#cfc6b4')


# ---------------------------------------------------------------- play plane (1.0)
def play():
    im = base(W, H); d = P(im)
    G = b(FLOOR)
    ground_band(d, G, im)

    # ---- big rain trees behind the buildings at both ends (frame the stage)
    for x, th, r, s in [(b(80), 150, 95, 501), (b(1060), 120, 70, 502), (b(2620), 110, 64, 503), (b(3800), 160, 100, 504)]:
        wrapped(im.width, x, r * 1.6, lambda x, th=th, r=r, s=s: tree(d, x, G, th, r, seed=s))

    library(d, G)
    thomason(d, G)
    ece(d, G)
    civil(d, G)
    props(d, G)
    return up(im)


def ground_band(d, G, im):
    # sandstone paving where everyone stands
    d.rect(0, G, im.width, G + 18, SAND['base'])
    d.texture(0, G, im.width, G + 18, SAND['mid'], cell=4, lo=0.55, amount=0.5, seed=11)
    for row, y in enumerate(range(G + 6, G + 18, 6)):  # 16 px slabs: 1280 / 16 tiles evenly
        d.rect(0, y, im.width, y + 1, SAND['sh'])
        for x in range((row % 2) * 8, im.width, 16): d.rect(x, y - 5 if row else G + 1, x + 1, y, SAND['sh'])
    for x in range(8, im.width, 16): d.rect(x, G + 13, x + 1, G + 18, SAND['sh'])
    d.rect(0, G, im.width, G + 1, SAND['hi'])
    # kerb
    d.rect(0, G + 18, im.width, G + 21, CONC['hi']); d.rect(0, G + 21, im.width, G + 23, CONC['sh'])
    for x in range(0, im.width, 32): d.rect(x, G + 18, x + 1, G + 23, CONC['deep'])
    # lawn: textured grass with blade tufts
    d.rect(0, G + 23, im.width, G + 56, GRASS['base'])
    d.texture(0, G + 23, im.width, G + 56, GRASS['mid'], cell=4, lo=0.5, amount=0.7, seed=12)
    d.texture(0, G + 23, im.width, G + 56, GRASS['hi'], cell=3, lo=0.78, amount=0.6, seed=13)
    d.vgrad(0, G + 23, im.width, G + 28, GRASS['deep'], 0.7, 0.0)  # kerb shadow on the grass
    for x in range(0, im.width, 2):
        y = G + 30 + (x * 37 % 23)
        d.px(x, y, GRASS['sh']); d.px(x, y - 1, GRASS['sh'])
    # soil cross-section with stones and roots, darker (and cooler) as it goes down
    d.rect(0, G + 56, im.width, im.height, SOIL['base'])
    d.rect(0, G + 56, im.width, G + 59, GRASS['deep'])
    for x in range(0, im.width, 3):
        dy = (x * 13) % 5
        d.rect(x, G + 59, x + 2, G + 60 + dy, GRASS['sh'])  # grass roots hanging over the soil edge
    d.texture(0, G + 59, im.width, im.height, SOIL['mid'], cell=5, lo=0.5, amount=0.6, seed=14)
    d.vgrad(0, G + 70, im.width, im.height, SOIL['sh'], 0.0, 0.85)
    d.vgrad(0, G + 95, im.width, im.height, SOIL['deep'], 0.0, 0.75)
    for k in range(260):  # stones
        x = rng.randint(2, im.width - 9); y = rng.randint(G + 62, im.height - 3); s = rng.randint(2, 5)
        d.ell(x, y, x + s + 2, y + s, SOIL['sh']); d.ell(x, y, x + s + 1, y + s - 1, SOIL['hi'] if y < G + 90 else SOIL['mid'])
    for k in range(70):  # roots
        x = rng.randint(25, im.width - 25); y = G + 60
        for t in range(rng.randint(8, 22)):
            d.px(x, y, SOIL['deep']); x += rng.choice([-1, 0, 1]); y += 1


def library(d, G):
    # ---- Mahatma Gandhi Central Library: brick with sandstone bands, glass atrium, entrance steps
    x0, x1, top = b(150), b(910), b(ROOF)
    facade(d, x0, x1, top, G, BRICK, 21)
    for y in range(top + 3, G - 4, 3):  # brick courses
        off = (y // 3) % 2 * 4
        for x in range(x0 + 1 + off, x1 - 1, 8): d.px(x, y, BRICK['mid'])
        if rng.random() < 0.3: d.rect(x0 + 1, y, x1 - 1, y + 1, BRICK['mid'])
    for y in range(top + 12, G - 4, 18):
        cornice(d, x0 + 1, x1 - 1, y, SAND, depth=1)
    pal = dict(BRICK, line='#4b3433')
    for xs, xe in [(x0 + 7, b(430) - 4), (b(630) + 7, x1 - 6)]:
        for y in range(top + 19, G - 16, 18):
            for x in range(xs, xe - 7, 12):
                r_ = rng.random()
                kind = 'lit' if r_ < 0.06 else 'open' if r_ < 0.12 else 'glass'
                window(d, x, y, 7, 8, pal, kind, curtain=rng.choice(CURTAINS) if rng.random() < 0.25 else None)
                if rng.random() < 0.06: ac_unit(d, x - 2, y + 12)
    ax0, ax1, at = b(430), b(630), b(1500 + DY)
    d.rect(ax0, at, ax1, G, OUTL)
    d.rect(ax0 + 1, at + 1, ax1 - 1, G, GLASS['mid'])
    for xx in range(ax0 + 6, ax1 - 2, 8): d.rect(xx, at + 1, xx + 1, G, GLASS['dark'])
    for yy in range(at + 10, G, 12): d.rect(ax0 + 1, yy, ax1 - 1, yy + 1, GLASS['dark'])
    d.hgrad(ax0 + 1, at + 1, ax1 - 1, G, GLASS['hi'], 0.0, 0.55)  # sky reflection, brighter to the right
    for k in range(0, 40, 3): d.rect(ax1 - 30 + k // 2, at + 6 + k * 2, ax1 - 26 + k // 2, at + 9 + k * 2, GLASS['glint'])
    for i in range(4): d.rect(ax0 - 6 + i * 2, G - 2 - i * 2, ax1 + 6 - i * 2, G - i * 2, SAND['hi'] if i % 2 else SAND['mid'])
    roof_cap(d, x0, x1, top)
    roof_cap(d, ax0, ax1, at, '#eaf6ff', '#7aa3bf')
    # name band: "MGCL"
    d.rect(x0 + 4, top + 4, x0 + 70, top + 10, SAND['hi']); d.rect(x0 + 4, top + 9, x0 + 70, top + 10, SAND['sh'])
    for i in range(11): d.rect(x0 + 8 + i * 6, top + 6, x0 + 11 + i * 6, top + 8, '#8a4a30')
    poster(d, b(200), G - 34, 10, 13, '#e2b04a'); poster(d, b(250), G - 31, 9, 12, '#6c8fbf')


def thomason(d, G):
    # ---- James Thomason Building: wings, central portico with columns, dome
    pal = dict(PLASTER)

    def wing(x0, x1, top):
        facade(d, x0, x1, top, G, pal, x0)
        cornice(d, x0 + 1, x1 - 1, top + 6, pal)
        d.rect(x0 + 1, G - 9, x1 - 1, G - 8, pal['hi']); d.rect(x0 + 1, G - 8, x1 - 1, G, pal['mid'])  # plinth
        for i, xx in enumerate(range(x0 + 10, x1 - 14, 24)):
            r_ = rng.random()
            kind = 'open' if r_ < 0.12 else 'lit' if r_ < 0.18 else 'glass'
            window(d, xx, top + 20, 12, 28, pal, kind, arch=True, curtain=rng.choice(CURTAINS) if rng.random() < 0.3 else None)
            # ground-floor doors / low windows
            d.rect(xx - 2, G - 36, xx + 14, G - 9, pal['mid']); d.rect(xx - 2, G - 36, xx + 14, G - 35, pal['hi'])
            window(d, xx + 2, G - 32, 8, 18, pal, 'open' if i % 3 == 1 else 'glass')
            if rng.random() < 0.18: ac_unit(d, xx + 1, top + 56)

    wing(b(1170), b(1610), b(ROOF))
    wing(b(2110), b(2550), b(ROOF))
    # portico: columns with lit right sides
    x0, x1, top = b(1610), b(2110), b(1600 + DY)
    facade(d, x0, x1, top, G, pal, 77, stains=False)
    d.rect(x0 + 1, top + 9, x1 - 1, G - 8, pal['deep'])  # deep shade behind the colonnade
    d.vgrad(x0 + 1, top + 9, x1 - 1, G - 8, pal['sh'], 0.0, 0.7)
    for xx in range(x0 + 14, x1 - 10, 14):  # doors and windows glimpsed between the columns
        d.rect(xx + 3, G - 40, xx + 9, G - 10, '#4a3a3a'); d.rect(xx + 3, G - 40, xx + 9, G - 38, pal['sh'])
    for xx in range(x0 + 8, x1 - 8, 14):
        d.rect(xx, top + 9, xx + 8, G - 8, pal['base'])
        d.rect(xx + 5, top + 9, xx + 8, G - 8, pal['hi'])
        d.rect(xx, top + 9, xx + 1, G - 8, pal['mid'])
        for fy in range(top + 12, G - 10, 2): d.px(xx + 3, fy, pal['mid'])  # flute
        d.rect(xx - 1, top + 7, xx + 9, top + 10, pal['hi']); d.rect(xx - 1, G - 10, xx + 9, G - 8, pal['mid'])  # capital, base
        d.hgrad(xx - 6, top + 10, xx, G - 8, pal['deep'], 0.0, 0.6, only_on=pal['sh'])  # column shadow to the left
    cornice(d, x0 + 1, x1 - 1, top + 5, pal)
    # the portico casts a shadow on the west wing (sun from the right)
    d.hgrad(b(1610) - 18, b(ROOF) + 8, b(1610), G, pal['deep'], 0.0, 0.55)
    d.hgrad(b(2110) - 10, b(ROOF) + 8, b(2110), G, pal['sh'], 0.0, 0.4)
    # dome drum, dome, lantern + clock
    mx, pt = b(1860), top
    dx0, dx1, dt = b(1700), b(2020), b(1440 + DY)
    d.rect(dx0, dt, dx1, pt, OUTL); d.rect(dx0 + 1, dt + 1, dx1 - 1, pt, pal['base'])
    for xx in range(dx0 + 5, dx1 - 4, 9):
        d.rect(xx, dt + 8, xx + 4, pt - 4, pal['sh']); d.rect(xx + 3, dt + 8, xx + 4, pt - 4, pal['hi'])
    d.rect(dx1 - 4, dt + 1, dx1 - 1, pt, pal['hi'])
    lx0, lx1, lt = b(1805), b(1915), b(1290 + DY)
    ex0, ex1, etop = b(1745), b(1975), b(1335 + DY)
    d.d.pieslice([ex0, etop, ex1, 2 * dt - etop], 180, 360, fill=C(OUTL))
    d.d.pieslice([ex0 + 1, etop + 1, ex1 - 1, 2 * dt - etop - 1], 180, 360, fill=C(pal['mid']))
    d.d.pieslice([(ex0 + ex1) // 2 - 8, etop + 2, ex1 - 2, 2 * dt - etop - 2], 270, 360, fill=C(pal['hi']))
    d.d.pieslice([ex0 + 2, etop + 4, (ex0 + ex1) // 2 - 20, 2 * dt - etop - 4], 180, 260, fill=C(pal['sh']))
    for k in range(1, 7):  # ribs
        xx = ex0 + (ex1 - ex0) * k // 7
        yy = dt - int(math.sqrt(max(0, 1 - ((xx - (ex0 + ex1) / 2) / ((ex1 - ex0) / 2)) ** 2)) * (dt - etop))
        d.line([(xx, yy + 2), (xx, dt - 1)], pal['sh'] if xx < (ex0 + ex1) // 2 else pal['mid'])
    d.rect(lx0, lt, lx1, etop + 4, OUTL); d.rect(lx0 + 1, lt + 1, lx1 - 1, etop + 4, pal['base']); d.rect(lx1 - 4, lt + 1, lx1 - 1, etop + 4, pal['hi'])
    d.ell(lx0 + 9, lt + 5, lx1 - 9, lt + 25, OUTL); d.ell(lx0 + 10, lt + 6, lx1 - 10, lt + 24, '#fffdf5')
    cx_, cy_ = (lx0 + lx1) // 2, lt + 15
    d.line([(cx_, cy_), (cx_, cy_ - 6)], OUTL); d.line([(cx_, cy_), (cx_ + 4, cy_)], OUTL)
    d.rect(b(1858), lt - 26, b(1862), lt, OUTL)  # spire
    # pediment
    mx, pt = b(1860), top
    d.poly([(mx - 72, pt + 1), (mx, pt - 23), (mx + 72, pt + 1)], OUTL)
    d.poly([(mx - 67, pt), (mx, pt - 20), (mx + 67, pt)], pal['base'])
    d.poly([(mx, pt - 20), (mx + 67, pt), (mx, pt)], pal['hi'])
    d.poly([(mx - 50, pt - 2), (mx, pt - 15), (mx + 50, pt - 2)], pal['mid'])
    roof_cap(d, b(1170), b(1610), b(ROOF)); roof_cap(d, b(2110), b(2550), b(ROOF)); roof_cap(d, x0, x1, top)
    roof_cap(d, dx0, dx1, dt); roof_cap(d, lx0, lx1, lt)
    # flag pole only: the cloth waves live in stage.js
    d.rect(b(FLAG['x']) - 3, b(FLAG['y']) - 3, b(FLAG['x']), b(1600 + DY), '#5d5a60'); d.rect(b(FLAG['x']) - 4, b(FLAG['y']) - 5, b(FLAG['x']) + 1, b(FLAG['y']) - 3, '#e0b84a')


def ece(d, G):
    # ---- ECE tower: the one tall building, with alternating steps
    tx0, tx1, top = b(2760), b(2960), b(740 + DY)
    facade(d, tx0, tx1, top, G, CONC, 31)
    d.rect(tx1 - 12, top + 1, tx1 - 1, G, CONC['hi'])
    for i, y in enumerate(range(top + 14, G - 10, 16)):
        cornice(d, tx0 + 1, tx1 - 1, y - 4, CONC, depth=1)
        for j, xx in enumerate(range(tx0 + 8, tx1 - 16, 14)):
            r_ = rng.random()
            window(d, xx, y, 8, 9, dict(CONC, line='#3e3d4a'), 'lit' if r_ < 0.05 else 'open' if r_ < 0.1 else 'glass',
                   curtain=rng.choice(CURTAINS) if rng.random() < 0.15 else None)
    for p in PLAT:
        if p['name'].startswith('ece_step'):
            x0, x1, y = b(p['x']), b(p['x'] + p['w']), b(p['y'])
            d.rect(x0, y, x1, y + 8, OUTL); d.rect(x0 + 1, y + 1, x1 - 1, y + 7, CONC['base']); d.rect(x0 + 1, y + 5, x1 - 1, y + 7, CONC['sh'])
            if x1 <= tx0 + 2: d.poly([(x0 + 6, y + 8), (tx0, y + 8), (tx0, y + 30)], CONC['sh'])
            else: d.poly([(x1 - 6, y + 8), (tx1, y + 8), (tx1, y + 30)], CONC['mid'])
            d.vgrad(x0 + 2, y + 8, x1 - 2, y + 22, CONC['deep'], 0.5, 0.0)  # shadow on the wall below the step
            roof_cap(d, x0, x1, y, '#ffffff', '#9a9a94')
    t0, t1, tt = b(2700), b(3020), top
    d.rect(t0, tt, t1, tt + 26, OUTL); d.rect(t0 + 1, tt + 1, t1 - 1, tt + 25, CONC['hi'])
    for xx in range(t0 + 6, t1 - 8, 10): d.rect(xx, tt + 8, xx + 6, tt + 20, GLASS['dark']); d.rect(xx + 4, tt + 8, xx + 6, tt + 12, GLASS['hi'])
    d.vgrad(t0 + 1, tt + 26, t1 - 1, tt + 34, CONC['deep'], 0.7, 0.0)
    roof_cap(d, t0, t1, tt, '#ffffff', '#9a9a94')
    for i, hgt in enumerate([60, 44, 52]):  # antennas + a dish
        ax = t0 + 30 + i * 30
        d.rect(ax, tt - hgt, ax + 2, tt, '#5d5d66'); d.rect(ax - 6, tt - hgt + 8, ax + 8, tt - hgt + 10, '#5d5d66'); d.px(ax + 1, tt - hgt - 1, '#ff4a3d')
    d.ell(t1 - 40, tt - 18, t1 - 22, tt - 4, '#d9d6cf'); d.rect(t1 - 32, tt - 6, t1 - 30, tt, '#5d5d66')


def civil(d, G):
    # ---- Civil Engineering block (Kanvinde-style modernism): brick with concrete fins and pilotis
    cx0, cx1, ct = b(3170), b(3790), b(1640 + DY)
    facade(d, cx0, cx1, ct, G - 30, BRICK, 41)
    for xx in range(cx0 + 4, cx1 - 4, 16):
        d.rect(xx + 6, ct + 12, xx + 14, G - 42, GLASS['base']); d.rect(xx + 6, ct + 12, xx + 7, G - 42, '#2a2a3a')
        d.hgrad(xx + 8, ct + 12, xx + 14, G - 42, GLASS['hi'], 0.0, 0.45)
        d.rect(xx, ct + 6, xx + 5, G - 34, CONC['base']); d.rect(xx + 3, ct + 6, xx + 5, G - 34, CONC['hi'])
        d.hgrad(xx - 3, ct + 6, xx, G - 34, BRICK['deep'], 0.0, 0.6)  # fin shadow
    cornice(d, cx0 + 1, cx1 - 1, ct + 3, CONC)
    d.rect(cx0 + 1, G - 30, cx1 - 1, G, '#3d3640')  # undercroft
    d.vgrad(cx0 + 1, G - 30, cx1 - 1, G, '#5a5058', 0.0, 0.6)
    for xx in range(cx0 + 10, cx1 - 6, 32):
        d.rect(xx, G - 30, xx + 6, G, CONC['base']); d.rect(xx + 4, G - 30, xx + 6, G, CONC['hi'])
    d.rect(cx0 + 1, G - 30, cx1 - 1, G - 27, CONC['sh'])
    fx0, fx1, ft = b(3380), b(3580), b(1520 + DY)
    d.rect(fx0, ft, fx1, ct, OUTL); d.rect(fx0 + 1, ft + 1, fx1 - 1, ct, CONC['base']); d.rect(fx1 - 4, ft + 1, fx1 - 1, ct, CONC['hi'])
    for xx in range(fx0 + 6, fx1 - 4, 10): d.rect(xx, ft + 6, xx + 5, ct - 2, GLASS['dark']); d.rect(xx + 3, ft + 6, xx + 5, ft + 14, GLASS['hi'])
    roof_cap(d, cx0, cx1, ct); roof_cap(d, fx0, fx1, ft)
    # parked scooter under the pilotis
    sx = b(3300); y = G
    for wx in (sx + 3, sx + 21):
        d.ell(wx - 5, y - 10, wx + 5, y, OUTL); d.ell(wx - 3, y - 8, wx + 3, y - 2, '#5d5a60')
    d.poly([(sx + 2, y - 12), (sx + 22, y - 12), (sx + 24, y - 6), (sx + 8, y - 6)], '#3f7fbf')
    d.rect(sx + 18, y - 24, sx + 20, y - 12, '#5d5a60'); d.rect(sx + 15, y - 25, sx + 24, y - 23, '#2e2620')
    d.rect(sx + 4, y - 16, sx + 14, y - 13, '#2e2620')


def cycle(d, x, y, c):
    for wx in (x, x + 18):
        d.d.ellipse([wx - 6, y - 12, wx + 6, y], outline=C(OUTL), width=2)
        d.d.ellipse([wx - 5, y - 11, wx + 5, y - 1], outline=C('#8c8790'))
        d.px(wx, y - 6, '#8c8790')
    d.line([(x, y - 6), (x + 8, y - 14), (x + 18, y - 6)], c); d.line([(x + 8, y - 14), (x + 16, y - 14), (x + 18, y - 6)], c)
    d.line([(x + 8, y - 14), (x + 6, y - 18)], OUTL); d.rect(x + 4, y - 19, x + 9, y - 18, OUTL)
    d.line([(x + 16, y - 14), (x + 17, y - 19)], OUTL); d.rect(x + 15, y - 20, x + 21, y - 19, OUTL)


def props(d, G):
    # cycles parked outside the library
    for i, x in enumerate(range(b(660), b(880), 26)):
        cycle(d, x, G, rng.choice(['#c95b4a', '#3f7fbf', '#2e2620', '#7aa56a', '#e2b04a']))
    d.rect(b(650), G - 8, b(890), G - 6, '#8c8790')  # stand
    # notice board with posters (Thomason west)
    nx = b(1200)
    d.rect(nx + 2, G - 52, nx + 4, G, '#5a4135'); d.rect(nx + 44, G - 52, nx + 46, G, '#5a4135')
    d.rect(nx, G - 56, nx + 48, G - 26, OUTL); d.rect(nx + 1, G - 55, nx + 47, G - 27, '#a9774f')
    d.texture(nx + 1, G - 55, nx + 47, G - 27, '#8c603f', cell=2, lo=0.5, amount=0.5, seed=91)
    for k, (px_, py_, c) in enumerate([(3, -53, '#e2b04a'), (14, -52, '#efe6d2'), (26, -54, '#6c8fbf'), (37, -52, '#d98aa8'), (6, -41, '#7aa56a'), (20, -40, '#c95b4a'), (33, -41, '#efe6d2')]):
        poster(d, nx + px_, G + py_, 9, 11, c)
    d.rect(nx - 2, G - 59, nx + 50, G - 56, '#5a4135')
    # chai stall (between Thomason and the ECE tower)
    cx = b(2575)
    d.rect(cx, G - 26, cx + 30, G, OUTL); d.rect(cx + 1, G - 25, cx + 29, G, '#6c8fbf'); d.rect(cx + 1, G - 25, cx + 29, G - 22, '#9fbde0')
    for k in range(0, 30, 6): d.rect(cx + k, G - 40, cx + k + 3, G - 34, '#c95b4a'); d.rect(cx + k + 3, G - 40, cx + k + 6, G - 34, '#efe6d2')
    d.rect(cx - 2, G - 41, cx + 32, G - 40, OUTL)
    d.rect(cx + 1, G - 34, cx + 2, G - 26, '#5a4135'); d.rect(cx + 28, G - 34, cx + 29, G - 26, '#5a4135')
    d.rect(cx + 6, G - 31, cx + 12, G - 26, '#c0c0c8'); d.rect(cx + 7, G - 34, cx + 11, G - 31, '#9a96a0')  # kettle
    for k in range(4): d.rect(cx + 16 + k * 3, G - 28, cx + 18 + k * 3, G - 26, '#f3eee2')  # glasses
    d.rect(cx + 6, G - 23, cx + 24, G - 18, '#ffd24a')  # sign
    # dustbins
    for x, c in [(b(1130), '#3f7f33'), (b(2590) + 36, '#3f7fbf'), (b(3120), '#3f7f33')]:
        d.rect(x, G - 12, x + 8, G, OUTL); d.rect(x + 1, G - 11, x + 7, G, c); d.rect(x + 5, G - 11, x + 7, G, '#ffffff40'); d.rect(x - 1, G - 13, x + 9, G - 11, '#2e2620')
    # bench in front of the east wing
    bx = b(2300)
    d.rect(bx, G - 10, bx + 36, G - 8, '#a9774f'); d.rect(bx, G - 16, bx + 36, G - 14, '#a9774f'); d.rect(bx, G - 8, bx + 36, G - 7, '#5a4135')
    for x in (bx + 2, bx + 32): d.rect(x, G - 8, x + 2, G, '#3e3e46')
    # lamp posts, unevenly spaced (two carry the live fest banner)
    for lx in [b(BANNER['x0']), b(BANNER['x1']), b(2640), b(3115), b(330)]:
        d.rect(lx, G - 62, lx + 2, G, '#3e3e46'); d.rect(lx + 1, G - 62, lx + 2, G, '#6a6a74')
        d.rect(lx - 3, G - 68, lx + 5, G - 62, '#3e3e46'); d.rect(lx - 2, G - 67, lx + 4, G - 63, '#fff1b8')
        d.rect(lx - 2, G - 3, lx + 4, G, '#3e3e46')


# ---------------------------------------------------------------- front (1.0, world): grass and flowers below the walkway
def front():
    im = base(W, H); d = P(im)
    G = b(FLOOR)
    for x in range(0, im.width, 64):
        r = rng.randint(10, 16)
        y = G + 34 + rng.randint(0, 6)
        flowers = [(rng.randint(-r + 3, r - 3), rng.randint(2, r), rng.choice(MARIGOLD)) for _ in range(rng.randint(2, 6))]
        def hedge(x, r=r, y=y, flowers=flowers):
            d.ell(x - r, y - r, x + r, y + r // 2, GRASS['sh'])
            d.ell(x - r + 3, y - r + 1, x + r - 4, y - 2, GRASS['mid'])
            d.ell(x, y - r + 2, x + r - 6, y - r // 2, GRASS['hi'])
            for dx, dy, c in flowers:
                d.rect(x + dx, y - dy, x + dx + 2, y - dy + 2, c); d.px(x + dx + 1, y - dy, '#fff2a8')
        wrapped(im.width, x, r, hedge)
    for x in range(0, im.width, 2):  # blade tips over the kerb edge
        if (x * 31) % 7 < 3: d.rect(x, G + 22 - (x * 17) % 3, x + 1, G + 26, GRASS['hi'])
    return up(im)


# ---------------------------------------------------------------- foreground objects (parallax 1.25, screen space in stage.js)
def fore_trunk():
    im = base(660, 2700); d = P(im)  # 220 x 900 stage pixels
    w, h = im.width, im.height
    x0, x1 = 30, 80
    d.rect(x0, 0, x1, h, BARK['sh'])
    d.rect(x0 + 6, 0, x1 - 8, h, BARK['base'])
    d.rect(x1 - 14, 0, x1 - 4, h, BARK['hi'])
    d.texture(x0, 0, x1, h, BARK['deep'], cell=3, lo=0.62, amount=0.7, seed=61)
    for y in range(0, h, 9): d.rect(x0 + rng.randint(6, 20), y, x0 + rng.randint(22, 40), y + 1, BARK['deep'])
    d.poly([(x0, h), (x0 - 24, h), (x0 + 4, h - 50)], BARK['sh']); d.poly([(x1, h), (x1 + 28, h), (x1 - 4, h - 46)], BARK['base'])
    d.poly([(x1 - 4, 160), (w - 10, 40), (w - 4, 52), (x1 + 2, 200)], BARK['base'])  # branch to the right
    leaf_cluster(d, w - 60, 40, 70, LEAF, 62)
    leaf_cluster(d, 30, 20, 60, LEAF, 63)
    return up(im)


def fore_lamp():
    im = base(180, 2400); d = P(im)
    h = im.height
    d.rect(24, 40, 32, h, '#2e2b33'); d.rect(29, 40, 32, h, '#55525c')
    d.rect(12, 20, 44, 40, '#2e2b33'); d.rect(15, 24, 41, 36, '#fff1b8'); d.rect(15, 33, 41, 36, '#f0c060')
    d.rect(18, h - 30, 38, h, '#2e2b33')
    return up(im)


def fore_bush():
    im = base(900, 480); d = P(im)
    leaf_cluster(d, 150, 90, 95, dict(hi='#8fcf5f', base='#5aa04a', mid='#3f8a43', sh='#2f6b3c', deep='#224f35'), 64)
    for k in range(14):
        fx, fy = rng.randint(70, 230), rng.randint(40, 110)
        d.rect(fx, fy, fx + 3, fy + 3, rng.choice(MARIGOLD)); d.px(fx + 1, fy, '#fff2a8')
    return up(im)


FORE = [  # fore-space x (moves 1.25x the world), bottom y; see stage.js
    dict(kind='bush', x=380), dict(kind='trunk', x=900), dict(kind='bush', x=1520), dict(kind='lamp', x=2050),
    dict(kind='bush', x=2700), dict(kind='trunk', x=3350), dict(kind='bush', x=3980), dict(kind='lamp', x=4550),
]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    layers = [('sky', sky, 0.04), ('clouds', clouds, 0.07), ('hills', hills, 0.12), ('campus_far', campus_far, 0.32),
              ('trees_mid', trees_mid, 0.6), ('play', play, 1.0), ('front', front, 1.0)]
    meta = []
    for name, fn, p in layers:
        im = fn()
        im.save(f'{OUT}/{name}.png', optimize=True)
        meta.append(dict(name=name, image=f'{name}.png', parallax=p, width=im.width, height=im.height))
        print(name, im.size)
    fore = []
    for kind, fn in [('trunk', fore_trunk), ('lamp', fore_lamp), ('bush', fore_bush)]:
        im = fn(); im.save(f'{OUT}/fore_{kind}.png', optimize=True)
        fore.append(dict(kind=kind, image=f'fore_{kind}.png', width=im.width, height=im.height))
    stage = dict(view=dict(w=1920, h=1080), world=dict(w=W, h=H), floor_y=FLOOR, pixel=PX, layers=meta, wrap=True,
                 fore=dict(parallax=1.25, period=4800, sprites=fore, place=FORE),
                 flag=FLAG, banner=BANNER,
                 camera='cameraX in 0..1920, cameraY in 0..1080. Draw each layer at (-cameraX*parallax, -cameraY*parallax).',
                 platforms=PLAT + [dict(name='ground', x=0, w=W, y=FLOOR)], climb_zones=[],
                 platform_note='One-way roofs: land from above, drop through with S. A full jump (~455 px) reaches any roof from below it.')
    for path in (f'{OUT}/stage.json', SRC):
        json.dump(stage, open(path, 'w'), indent=1)
    # preview at the typical fighting camera, centred on the Thomason building
    pv = Image.open(f'{OUT}/play.png').convert('RGBA')
    bg = Image.new('RGBA', pv.size, C('#9fd0f0')); bg.alpha_composite(pv); bg.alpha_composite(Image.open(f'{OUT}/front.png'))
    bg.convert('RGB').resize((1280, 720)).save('/tmp/stage_preview.png')
    vh = 1080 / CAM_ZOOM; vw = 1920 / CAM_ZOOM
    bg.crop((int(1860 - vw / 2), int(CAM_Y), int(1860 + vw / 2), int(CAM_Y + vh))).convert('RGB').resize((1280, 720), Image.NEAREST).save('/tmp/stage_cam.png')

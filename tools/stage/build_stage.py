"""Prof Wars stage v4: a low, readable IIT Roorkee skyline in pixel art (3 px grid).
Every roof can be reached with one full jump from the ground; only the ECE tower has steps.
Writes PNG layers + stage.json into frontend/public/sprites/background and src/game/stage.json.
Run: python3 tools/stage/build_stage.py"""
import json, math, os, random
from PIL import Image, ImageDraw

PX = 3                       # pixel-art grid
W, H = 3840, 2160            # world
FLOOR = 2040
OUT = os.path.join(os.path.dirname(__file__), '../../frontend/public/sprites/background')
SRC = os.path.join(os.path.dirname(__file__), '../../frontend/src/game/stage.json')
random.seed(7)

def C(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
def base(w, h): return Image.new('RGBA', (w // PX, h // PX), (0, 0, 0, 0))
def up(im): return im.resize((im.width * PX, im.height * PX), Image.NEAREST)
def b(v): return round(v / PX)  # world px -> base px

class P:  # tiny drawing helper in base pixels
    def __init__(s, im): s.im = im; s.d = ImageDraw.Draw(im)
    def rect(s, x0, y0, x1, y1, c): s.d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=C(c))
    def poly(s, pts, c): s.d.polygon(pts, fill=C(c))
    def ell(s, x0, y0, x1, y1, c): s.d.ellipse([x0, y0, x1, y1], fill=C(c))
    def line(s, pts, c, w=1): s.d.line(pts, fill=C(c), width=w)
    def outline(s, x0, y0, x1, y1, c): s.d.rectangle([x0, y0, x1 - 1, y1 - 1], outline=C(c))

# ---------------------------------------------------------------- platforms (world px)
# feet stand at y. Full jump ~470 px, so every roof is <= 440 above whatever you jump from.
ROOF = 1620
PLAT = [
    dict(name='library_roof', x=150, w=760, y=ROOF),
    dict(name='library_canopy', x=430, w=200, y=1500),
    dict(name='thomason_wing_west', x=1170, w=440, y=ROOF),
    dict(name='thomason_portico', x=1610, w=500, y=1600),
    dict(name='thomason_wing_east', x=2110, w=440, y=ROOF),
    dict(name='thomason_dome_drum', x=1700, w=320, y=1440),
    dict(name='thomason_lantern', x=1805, w=110, y=1290),
    dict(name='ece_step_1', x=2640, w=130, y=1770),
    dict(name='ece_step_2', x=2950, w=130, y=1510),
    dict(name='ece_step_3', x=2640, w=130, y=1250),
    dict(name='ece_step_4', x=2950, w=130, y=990),
    dict(name='ece_top', x=2700, w=320, y=740),
    dict(name='civil_roof', x=3170, w=620, y=1640),
    dict(name='civil_fin_deck', x=3380, w=200, y=1520),
]
for p in PLAT: assert p['x'] % 1 == 0

# ---------------------------------------------------------------- sky (parallax 0.04)
def sky():
    w, h = 1998, 1122
    im = base(w + 2, h + 2); d = P(im)
    bands = ['#4f9fe3', '#5eaae8', '#6fb5ec', '#82c0ef', '#97cbf1', '#acd5f2', '#c2def0', '#d7e6ec', '#ebeee6', '#fbf0dc']
    bh = im.height / len(bands)
    for i, c in enumerate(bands):
        d.rect(0, int(i * bh), im.width, int((i + 1) * bh) + 1, c)
        if i < len(bands) - 1:  # dithered seam
            y = int((i + 1) * bh) - 1
            for x in range(i % 2, im.width, 2): im.putpixel((x, y), C(bands[i + 1]))
    # sun
    d.ell(500, 40, 540, 80, '#fff6cf'); d.ell(506, 46, 534, 74, '#ffffff')
    # clouds: stacked rounded blobs with a flat shaded base
    for cx, cy, s in [(80, 70, 1.2), (250, 120, 0.8), (380, 55, 1.0), (590, 140, 1.3), (520, 230, 0.7), (150, 220, 0.9)]:
        for dx, dy, r in [(-22, 6, 13), (-8, -4, 17), (10, -2, 15), (26, 6, 11), (0, 8, 14)]:
            r = int(r * s); x, y = cx + int(dx * s), cy + int(dy * s)
            d.ell(x - r, y - r, x + r, y + r, '#ffffff')
        d.rect(cx - int(34 * s), cy + int(8 * s), cx + int(36 * s), cy + int(14 * s), '#dcebf7')
    return up(im).crop((0, 0, w, h))

# ---------------------------------------------------------------- hills (0.12): Shivalik ridges
def hills():
    w, h = 2151, 1209
    im = base(w + 3, h + 3); d = P(im)
    for col, top, amp, f, ph in [('#a9b6dc', 270, 26, 0.018, 0.3), ('#8f9fcd', 300, 20, 0.027, 1.7)]:
        pts = [(0, im.height)]
        for x in range(0, im.width + 4, 4):
            y = top + amp * math.sin(x * f + ph) + 9 * math.sin(x * f * 3.1 + ph * 2)
            pts.append((x, int(y)))
        pts.append((im.width, im.height)); d.poly(pts, col)
    return up(im).crop((0, 0, w, h))

# ---------------------------------------------------------------- far campus (0.32): hostels + trees
def campus_far():
    w, h = 2535, 1425
    im = base(w + 3, h + 3); d = P(im)
    ground = 418
    x = 0
    while x < im.width:
        bw, bh = random.randint(40, 90), random.randint(30, 60)
        d.rect(x, ground - bh, x + bw, ground + 40, '#9aa9c4')
        for wy in range(ground - bh + 6, ground - 4, 8):
            for wx in range(x + 4, x + bw - 4, 7): d.rect(wx, wy, wx + 3, wy + 4, '#8394b3')
        x += bw + random.randint(10, 40)
    for x in range(0, im.width, 18):
        r = random.randint(9, 15)
        d.ell(x - r, ground - r - 6, x + r, ground + r - 6, '#7fa48a')
    d.rect(0, ground + 2, im.width, im.height, '#7fa48a')
    return up(im).crop((0, 0, w, h))

# ---------------------------------------------------------------- mid trees (0.6)
def trees_mid():
    w, h = 3072, 1728
    im = base(w + 3, h + 3); d = P(im)
    ground = 540
    for x in range(-20, im.width + 20, 46):
        th = random.randint(40, 70); r = random.randint(20, 30)
        d.rect(x - 2, ground - th, x + 3, ground + 5, '#5b4636')
        for dx, dy, rr in [(-14, 6, 0.75), (14, 4, 0.8), (0, -8, 1.0)]:
            rx = int(r * rr)
            d.ell(x + dx - rx, ground - th + dy - rx, x + dx + rx, ground - th + dy + rx, '#4f8f57')
        d.ell(x - r // 2, ground - th - r + 2, x + r // 3, ground - th - r // 3, '#69a96a')
    d.rect(0, ground + 3, im.width, im.height, '#5e9e55')
    return up(im).crop((0, 0, w, h))

# ---------------------------------------------------------------- play plane (1.0)
OUTL = '#4a4038'
def roof_cap(d, x0, x1, y, c='#fff7e2', under='#a8987c'):
    """bright coping on every standable roof: this is how players see where to land"""
    d.rect(x0 - 2, y - 2, x1 + 2, y + 1, OUTL)
    d.rect(x0 - 1, y - 1, x1 + 1, y + 1, c)
    d.rect(x0 - 1, y + 1, x1 + 1, y + 2, under)

def windows(d, x0, x1, y0, y1, ww, wh, gx, gy, frame, glass, shine):
    y = y0
    while y + wh <= y1:
        x = x0
        while x + ww <= x1:
            d.rect(x - 1, y - 1, x + ww + 1, y + wh + 1, frame)
            d.rect(x, y, x + ww, y + wh, glass)
            d.rect(x, y, x + 1, y + wh // 2, shine)
            x += ww + gx
        y += wh + gy

def play():
    im = base(W, H); d = P(im)
    G = b(FLOOR)
    # lawn, walkway and soil
    d.rect(0, G, im.width, im.height, '#8c6b4a')
    d.rect(0, G, im.width, G + 6, '#d9c8a4')
    for x in range(0, im.width, 12): d.rect(x, G, x + 1, G + 6, '#c4b28c')
    d.rect(0, G + 6, im.width, G + 8, '#b29f7a')
    d.rect(0, G + 8, im.width, G + 14, '#6db851')
    for x in range(0, im.width, 3): d.rect(x, G + 8 - (x * 7 % 3), x + 1, G + 9, '#7fc95f')

    # ---- Mahatma Gandhi Central Library: brick + sandstone bands, glass atrium, entrance steps
    x0, x1, top = b(150), b(910), b(ROOF)
    d.rect(x0, top, x1, G, OUTL)
    d.rect(x0 + 1, top + 1, x1 - 1, G, '#c76a43')
    for y in range(top + 12, G - 4, 18): d.rect(x0 + 1, y, x1 - 1, y + 3, '#ead7b3')
    windows(d, x0 + 6, b(430) - 4, top + 17, G - 12, 7, 8, 5, 10, '#6b4a36', '#5f93b8', '#b9dcef')
    windows(d, b(630) + 6, x1 - 6, top + 17, G - 12, 7, 8, 5, 10, '#6b4a36', '#5f93b8', '#b9dcef')
    ax0, ax1 = b(430), b(630)
    d.rect(ax0, b(1500), ax1, G, OUTL)
    d.rect(ax0 + 1, b(1500) + 1, ax1 - 1, G, '#7fb3d4')
    for xx in range(ax0 + 6, ax1 - 2, 8): d.rect(xx, b(1500) + 1, xx + 1, G, '#5c8fb2')
    for yy in range(b(1500) + 10, G, 12): d.rect(ax0 + 1, yy, ax1 - 1, yy + 1, '#5c8fb2')
    d.rect(ax0 + 1, b(1500) + 2, ax0 + 12, G - 20, '#b6dcee')
    for i in range(4): d.rect(ax0 - 6 + i * 2, G - 2 - i * 2, ax1 + 6 - i * 2, G - i * 2, '#e6dccb' if i % 2 else '#d3c7b2')
    roof_cap(d, x0, x1, top)
    roof_cap(d, ax0, ax1, b(1500), '#eaf6ff', '#7aa3bf')
    d.rect(x0 + 4, top + 4, x0 + 64, top + 10, '#ead7b3')  # name band
    for i, ch in enumerate(range(10)): d.rect(x0 + 8 + i * 6, top + 6, x0 + 11 + i * 6, top + 8, '#8a4a30')

    # ---- James Thomason Building (lower, as asked): wings, central portico, dome
    def thom_block(x0, x1, top, portico=False):
        d.rect(x0, top, x1, G, OUTL)
        d.rect(x0 + 1, top + 1, x1 - 1, G, '#f2ede1')
        d.rect(x0 + 1, top + 1, x1 - 1, top + 7, '#e4dccb')       # entablature
        d.rect(x0 + 1, G - 8, x1 - 1, G, '#ddd3bf')                 # plinth
        if portico:
            for xx in range(x0 + 8, x1 - 8, 14):
                d.rect(xx, top + 9, xx + 7, G - 8, '#fbf8f0'); d.rect(xx + 5, top + 9, xx + 7, G - 8, '#d6cdb9')
                d.rect(xx - 1, top + 7, xx + 8, top + 9, '#d6cdb9')
            mid = (x0 + x1) // 2
            d.poly([(mid - 50, top), (mid, top - 0), (mid + 50, top)], '#f2ede1')
        else:
            for xx in range(x0 + 10, x1 - 14, 24):
                d.rect(xx, top + 16, xx + 12, top + 46, '#6a5f52')
                d.rect(xx + 1, top + 17, xx + 11, top + 45, '#5b7894')
                d.ell(xx, top + 11, xx + 11, top + 22, '#5b7894')
                d.rect(xx + 1, top + 17, xx + 3, top + 30, '#a9c6de')
                d.rect(xx - 2, G - 34, xx + 14, G - 9, '#ddd3bf')
                d.rect(xx + 2, G - 30, xx + 10, G - 9, '#6a5f52')
    thom_block(b(1170), b(1610), b(ROOF))
    thom_block(b(2110), b(2550), b(ROOF))
    thom_block(b(1610), b(2110), b(1600), portico=True)
    # pediment over the portico
    mx = b(1860); pt = b(1600)
    d.poly([(mx - 70, pt), (mx, pt - 22), (mx + 70, pt)], OUTL)
    d.poly([(mx - 66, pt - 1), (mx, pt - 20), (mx + 66, pt - 1)], '#f6f1e6')
    # dome drum (a wide ledge), the dome sitting on it, and the clock lantern on top
    dx0, dx1, dt = b(1700), b(2020), b(1440)
    d.rect(dx0, dt, dx1, pt, OUTL); d.rect(dx0 + 1, dt + 1, dx1 - 1, pt, '#efe8da')
    for xx in range(dx0 + 5, dx1 - 4, 9): d.rect(xx, dt + 8, xx + 4, pt - 4, '#cfc4ae')
    lx0, lx1, lt = b(1805), b(1915), b(1290)
    ex0, ex1, etop = b(1745), b(1975), b(1335)
    d.d.pieslice([ex0, etop, ex1, 2 * dt - etop], 180, 360, fill=C(OUTL))
    d.d.pieslice([ex0 + 1, etop + 1, ex1 - 1, 2 * dt - etop - 1], 180, 360, fill=C('#ebe6dc'))
    d.d.pieslice([ex0 + 6, etop + 6, (ex0 + ex1) // 2, 2 * dt - etop - 6], 180, 270, fill=C('#faf8f3'))
    for k in range(1, 5):  # ribs
        xx = ex0 + (ex1 - ex0) * k // 5
        yy = dt - int(math.sqrt(max(0, 1 - ((xx - (ex0 + ex1) / 2) / ((ex1 - ex0) / 2)) ** 2)) * (dt - etop))
        d.line([(xx, yy + 2), (xx, dt - 1)], '#d4cbb9')
    d.rect(lx0, lt, lx1, etop + 4, OUTL); d.rect(lx0 + 1, lt + 1, lx1 - 1, etop + 4, '#f2ede1')
    d.ell(lx0 + 10, lt + 6, lx1 - 10, lt + 24, '#ffffff'); d.ell(lx0 + 12, lt + 8, lx1 - 12, lt + 22, '#3f3a33')  # clock
    cx_, cy_ = (lx0 + lx1) // 2, lt + 15
    d.line([(cx_, cy_), (cx_, cy_ - 4)], '#ffffff'); d.line([(cx_, cy_), (cx_ + 3, cy_)], '#ffffff')
    d.rect(b(1858), lt - 26, b(1862), lt, OUTL)  # spire
    roof_cap(d, b(1170), b(1610), b(ROOF)); roof_cap(d, b(2110), b(2550), b(ROOF)); roof_cap(d, b(1610), b(2110), b(1600))
    roof_cap(d, dx0, dx1, dt); roof_cap(d, lx0, lx1, lt)
    # flag
    d.rect(b(2060), b(1380), b(2063), b(1600), '#6b6b6b')
    d.rect(b(2063), b(1380), b(2063) + 24, b(1380) + 6, '#ff9933'); d.rect(b(2063), b(1380) + 6, b(2063) + 24, b(1380) + 12, '#ffffff')
    d.rect(b(2063), b(1380) + 12, b(2063) + 24, b(1380) + 18, '#138808'); d.ell(b(2063) + 10, b(1380) + 7, b(2063) + 14, b(1380) + 11, '#000080')

    # ---- ECE tower: the one tall building, with alternating steps
    tx0, tx1 = b(2760), b(2960)
    d.rect(tx0, b(740), tx1, G, OUTL)
    d.rect(tx0 + 1, b(740) + 1, tx1 - 1, G, '#cfcfc9')
    d.rect(tx1 - 12, b(740) + 1, tx1 - 1, G, '#b3b3ad')
    for y in range(b(740) + 14, G - 10, 16):
        for xx in range(tx0 + 8, tx1 - 16, 14): d.rect(xx, y, xx + 8, y + 9, '#4f6273'); d.rect(xx, y, xx + 2, y + 5, '#9fb6c9')
    for p in PLAT:
        if p['name'].startswith('ece_step'):
            x0, x1, y = b(p['x']), b(p['x'] + p['w']), b(p['y'])
            d.rect(x0, y, x1, y + 8, OUTL); d.rect(x0 + 1, y + 1, x1 - 1, y + 7, '#e7e7e1')
            # bracket under the step
            if x1 <= tx0 + 2: d.poly([(x0 + 6, y + 8), (tx0, y + 8), (tx0, y + 30)], '#a9a9a3')
            else: d.poly([(x1 - 6, y + 8), (tx1, y + 8), (tx1, y + 30)], '#a9a9a3')
            roof_cap(d, x0, x1, y, '#ffffff', '#9a9a94')
    t0, t1, tt = b(2700), b(3020), b(740)
    d.rect(t0, tt, t1, tt + 26, OUTL); d.rect(t0 + 1, tt + 1, t1 - 1, tt + 25, '#e2e2dc')
    for xx in range(t0 + 6, t1 - 8, 10): d.rect(xx, tt + 8, xx + 6, tt + 20, '#4f6273')
    roof_cap(d, t0, t1, tt, '#ffffff', '#9a9a94')
    for i, hgt in enumerate([60, 44, 52]):  # antennas
        ax = t0 + 30 + i * 30
        d.rect(ax, tt - hgt, ax + 2, tt, '#5d5d5d'); d.rect(ax - 6, tt - hgt + 8, ax + 8, tt - hgt + 10, '#5d5d5d')

    # ---- Civil Engineering block (Kanvinde-style modernism): brick with concrete fins and pilotis
    cx0, cx1, ct = b(3170), b(3790), b(1640)
    d.rect(cx0, ct, cx1, G - 30, OUTL)
    d.rect(cx0 + 1, ct + 1, cx1 - 1, G - 30, '#b85a3c')
    for xx in range(cx0 + 4, cx1 - 4, 16):
        d.rect(xx, ct + 6, xx + 4, G - 34, '#d8d0c2'); d.rect(xx + 3, ct + 6, xx + 4, G - 34, '#aea594')
        d.rect(xx + 6, ct + 12, xx + 14, G - 42, '#4f6273'); d.rect(xx + 6, ct + 12, xx + 8, ct + 30, '#9fb6c9')
    for xx in range(cx0 + 10, cx1 - 6, 32): d.rect(xx, G - 30, xx + 6, G, '#cfc8bb')  # pilotis
    d.rect(cx0 + 1, G - 30, cx1 - 1, G - 26, '#8d8579')
    fx0, fx1, ft = b(3380), b(3580), b(1520)
    d.rect(fx0, ft, fx1, ct, OUTL); d.rect(fx0 + 1, ft + 1, fx1 - 1, ct, '#d8d0c2')
    for xx in range(fx0 + 6, fx1 - 4, 10): d.rect(xx, ft + 6, xx + 5, ct - 2, '#4f6273')
    roof_cap(d, cx0, cx1, ct); roof_cap(d, fx0, fx1, ft)

    # lamp posts and planters on the walkway
    for lx in [b(1000), b(1080), b(2600), b(3090)]:
        d.rect(lx, G - 46, lx + 2, G, '#3e3e3e'); d.rect(lx - 3, G - 52, lx + 5, G - 46, '#3e3e3e'); d.rect(lx - 2, G - 51, lx + 4, G - 47, '#fff1b8')
    return up(im)

# ---------------------------------------------------------------- front (1.0): low hedges at the very bottom
def front():
    im = base(W, H); d = P(im)
    G = b(FLOOR)
    for x in range(0, im.width, 70):
        r = random.randint(14, 20)
        d.ell(x - r, G + 18, x + r, G + 18 + r * 2, '#3f8a45')
        d.ell(x - r + 4, G + 20, x + r - 10, G + 30, '#5aa95a')
    return up(im)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    layers = [('sky', sky, 0.04), ('hills', hills, 0.12), ('campus_far', campus_far, 0.32),
              ('trees_mid', trees_mid, 0.6), ('play', play, 1.0), ('front', front, 1.0)]
    meta = []
    for name, fn, p in layers:
        im = fn()
        im.save(f'{OUT}/{name}.png', optimize=True)
        meta.append(dict(name=name, image=f'{name}.png', parallax=p, width=im.width, height=im.height))
        print(name, im.size)
    stage = dict(view=dict(w=1920, h=1080), world=dict(w=W, h=H), floor_y=FLOOR, pixel=PX, layers=meta,
                 camera='cameraX in 0..1920, cameraY in 0..1080. Draw each layer at (-cameraX*parallax, -cameraY*parallax).',
                 platforms=PLAT + [dict(name='ground', x=0, w=W, y=FLOOR)], climb_zones=[],
                 platform_note='One-way roofs: land from above, drop through with S. A full jump (~470 px) reaches any roof from below it.')
    for path in (f'{OUT}/stage.json', SRC):
        json.dump(stage, open(path, 'w'), indent=1)
    # preview
    pv = Image.open(f'{OUT}/play.png').convert('RGBA')
    bg = Image.new('RGBA', pv.size, C('#9fd0f0')); bg.alpha_composite(pv); bg.alpha_composite(Image.open(f'{OUT}/front.png'))
    bg.convert('RGB').resize((1280, 720)).save('/tmp/stage_preview.png')

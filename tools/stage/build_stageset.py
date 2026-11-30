"""Prof Wars stage set (TASKS.md 8.2 and 9): six more IIT Roorkee places on top of the campus stage.

Each stage reuses the campus stage's drawing kit and its far layers (sky, clouds, hills, far campus, mid
trees, foreground sprites), and draws its own play plane, the layer the fighters stand on:

  library      Mahatma Gandhi Central Library: brick stacks, reading hall, "SILENCE" sign   (twist: falling books, silence meter)
  mess         a Bhawan mess: long arched dining hall, steel counters, plastic chairs     (twist: the crowd throws food)
  ecelab       ECE department lab block with a Tesla coil in the courtyard                 (twist: the coil zaps on a timer)
  cricket      the cricket ground: pavilion, stands, scoreboard, sight screen             (twist: stray cricket balls)
  convocation  Convocation Hall: a big vaulted hall, steps and convocation banners
  thomso       the main campus at night, strung with Thomso fest lights (every layer recoloured for night)

Writes frontend/public/sprites/background/<id>/*.png and frontend/src/game/stages/<id>.json.
Run after build_stage.py:  python3 tools/stage/build_stageset.py
"""
import json, os, random
import numpy as np
from PIL import Image

import build_stage as S
from build_stage import (P, C, b, base, up, facade, window, cornice, roof_cap, ac_unit, poster, ground_band, tree, cycle,
                         wrapped, BRICK, SAND, CONC, PLASTER, GLASS, GRASS, CURTAINS, OUTL, FLOOR, ROOF, DY, W, H)

ROOT = os.path.dirname(__file__)
OUT = os.path.join(ROOT, '../../frontend/public/sprites/background')
SRC = os.path.join(ROOT, '../../frontend/src/game/stages')
rng = random.Random(23)
S.rng.seed(23)


def windows_grid(d, x0, x1, y0, y1, pal, ww=7, wh=8, gap_x=12, gap_y=18, arch=False, lit=0.06, seed=0):
    r = random.Random(seed)
    for y in range(y0, y1 - wh - 4, gap_y):
        for x in range(x0, x1 - ww - 2, gap_x):
            v = r.random()
            window(d, x, y, ww, wh, pal, 'lit' if v < lit else 'open' if v < lit + 0.06 else 'glass', arch=arch,
                   curtain=r.choice(CURTAINS) if r.random() < 0.22 else None)


def block(d, G, x, w, top, pal, seed, *, ww=7, wh=8, gap_x=12, gap_y=18, arch=False, bands=True, lit=0.06, cap='#fff7e2'):
    """a flat-roofed campus block (a standable roof) in world px"""
    x0, x1, t = b(x), b(x + w), b(top)
    facade(d, x0, x1, t, G, pal, seed)
    if bands:
        for y in range(t + 12, G - 4, gap_y): cornice(d, x0 + 1, x1 - 1, y, SAND if pal is BRICK else pal, depth=1)
    windows_grid(d, x0 + 6, x1 - 4, t + 18, G - 10, dict(pal, line='#4b3433'), ww, wh, gap_x, gap_y, arch, lit, seed)
    roof_cap(d, x0, x1, t, cap)
    return dict(x=x, w=w, y=top)


def sign(d, x, y, text_w, bg, fg):
    """a name board with blocky 'letters' (pixel dashes read as text at this scale)"""
    d.rect(x - 1, y - 1, x + text_w + 1, y + 8, OUTL); d.rect(x, y, x + text_w, y + 7, bg)
    k = x + 3
    while k < x + text_w - 3:
        d.rect(k, y + 2, k + 3, y + 5, fg); k += 5


def steps(d, x0, x1, G, n=4):
    for i in range(n): d.rect(x0 - 6 + i * 2, G - 2 - i * 2, x1 + 6 - i * 2, G - i * 2, SAND['hi'] if i % 2 else SAND['mid'])


def lamp(d, lx, G):
    d.rect(lx, G - 62, lx + 2, G, '#3e3e46'); d.rect(lx + 1, G - 62, lx + 2, G, '#6a6a74')
    d.rect(lx - 3, G - 68, lx + 5, G - 62, '#3e3e46'); d.rect(lx - 2, G - 67, lx + 4, G - 63, '#fff1b8')
    d.rect(lx - 2, G - 3, lx + 4, G, '#3e3e46')


def frame_trees(d, im, G, seeds=(601, 602, 603)):
    for x, th, r, s in [(b(60), 140, 90, seeds[0]), (b(1900), 100, 60, seeds[1]), (b(3790), 150, 96, seeds[2])]:
        wrapped(im.width, x, r * 1.6, lambda x, th=th, r=r, s=s: tree(d, x, G, th, r, seed=s))


# ---------------------------------------------------------------- library
def play_library():
    im = base(W, H); d = P(im); G = b(FLOOR); ground_band(d, G, im); frame_trees(d, im, G, (611, 612, 613))
    plats = []
    S.library(d, G)  # the MGCL brick block and glass atrium (x 150..910)
    plats += [dict(name='library_roof', x=150, w=760, y=ROOF), dict(name='library_canopy', x=430, w=200, y=1500 + DY)]
    # reading hall: long sandstone block, tall arched windows
    plats.append(block(d, G, 1150, 1050, ROOF + 60, PLASTER, 71, ww=8, wh=14, gap_x=16, gap_y=26, arch=True, lit=0.25))
    sign(d, b(1450), b(ROOF + 60) + 4, 110, '#3b3038', '#ffd24a')  # "SILENCE PLEASE"
    # stacks annexe: brick, slit windows
    plats.append(block(d, G, 2420, 520, ROOF - 40, BRICK, 72, ww=3, wh=12, gap_x=8, gap_y=22, lit=0.1))
    # periodicals kiosk (small roof, a step up)
    plats.append(block(d, G, 3150, 420, 1610 + DY, CONC, 73, ww=6, wh=6, gap_x=12, gap_y=14, bands=False, lit=0.2))
    # book carts and a returns box
    for x in (b(980), b(2250), b(3000)):
        d.rect(x, G - 14, x + 22, G - 4, OUTL); d.rect(x + 1, G - 13, x + 21, G - 5, '#a9774f')
        for k in range(0, 20, 3): d.rect(x + 2 + k, G - 20, x + 4 + k, G - 13, rng.choice(['#c95b4a', '#3f7fbf', '#7aa56a', '#e2b04a', '#8a4a30']))
        d.ell(x + 1, G - 5, x + 6, G, OUTL); d.ell(x + 16, G - 5, x + 21, G, OUTL)
    d.rect(b(2300), G - 24, b(2300) + 14, G, OUTL); d.rect(b(2300) + 1, G - 23, b(2300) + 13, G, '#3f7fbf'); d.rect(b(2300) + 3, G - 19, b(2300) + 11, G - 17, OUTL)
    for lx in (b(1100), b(2350), b(3080)): lamp(d, lx, G)
    return up(im), plats


# ---------------------------------------------------------------- mess
def play_mess():
    im = base(W, H); d = P(im); G = b(FLOOR); ground_band(d, G, im); frame_trees(d, im, G, (621, 622, 623))
    plats = []
    # the dining hall: long, low, arched and lit, with heads of students in the windows
    x0, x1, t = b(300), b(2500), b(ROOF + 80)
    facade(d, x0, x1, t, G, PLASTER, 81)
    cornice(d, x0 + 1, x1 - 1, t + 12, PLASTER)
    for x in range(x0 + 10, x1 - 16, 22):
        d.rect(x - 1, t + 26, x + 15, G - 6, OUTL); d.ell(x - 1, t + 18, x + 15, t + 34, OUTL)
        d.rect(x, t + 27, x + 14, G - 6, '#ffd77a'); d.ell(x, t + 19, x + 14, t + 33, '#ffd77a')
        d.rect(x, G - 20, x + 14, G - 6, '#f0b955')
        for k in range(rng.randint(1, 3)):  # diners
            hx = x + 2 + k * 4; hy = G - 26 + rng.randint(-2, 2)
            d.ell(hx, hy, hx + 4, hy + 5, rng.choice(['#2e2620', '#3b2c25', '#1f1b1e'])); d.rect(hx, hy + 5, hx + 4, hy + 10, rng.choice(CURTAINS))
    roof_cap(d, x0, x1, t)
    plats.append(dict(name='mess_roof', x=300, w=2200, y=ROOF + 80))
    sign(d, b(1150), t + 3, 140, '#c95b4a', '#fff1b8')  # "MESS"
    # water cooler and steel counter outside
    cx = b(2600)
    d.rect(cx, G - 30, cx + 16, G, OUTL); d.rect(cx + 1, G - 29, cx + 15, G, '#c0c0c8'); d.rect(cx + 12, G - 29, cx + 15, G, '#e6e6ee')
    d.rect(cx + 4, G - 18, cx + 6, G - 15, OUTL)
    # kitchen block with a chimney (a higher roof)
    plats.append(block(d, G, 2800, 700, ROOF - 30, BRICK, 82, ww=6, wh=7, gap_x=14, gap_y=18, lit=0.3))
    d.rect(b(3380), b(ROOF - 30) - 30, b(3380) + 12, b(ROOF - 30), OUTL); d.rect(b(3380) + 1, b(ROOF - 30) - 29, b(3380) + 11, b(ROOF - 30), BRICK['mid'])
    # plastic chairs and tables on the lawn
    for x in range(b(80), b(280), 26):
        d.rect(x, G - 14, x + 18, G - 12, '#3f7fbf'); d.rect(x + 1, G - 12, x + 2, G, '#3f7fbf'); d.rect(x + 16, G - 12, x + 17, G, '#3f7fbf')
        for cxx in (x - 6, x + 20):
            d.rect(cxx, G - 9, cxx + 5, G - 7, '#e8312a'); d.rect(cxx + (0 if cxx < x else 4), G - 16, cxx + (1 if cxx < x else 5), G - 7, '#e8312a')
            d.rect(cxx, G - 7, cxx + 1, G, '#e8312a'); d.rect(cxx + 4, G - 7, cxx + 5, G, '#e8312a')
        d.rect(x + 5, G - 16, x + 8, G - 14, '#d9d6cf'); d.rect(x + 11, G - 17, x + 13, G - 14, '#d9d6cf')  # steel tumblers
    for lx in (b(290), b(2560), b(3600)): lamp(d, lx, G)
    return up(im), plats


# ---------------------------------------------------------------- ECE lab
def play_ecelab():
    im = base(W, H); d = P(im); G = b(FLOOR); ground_band(d, G, im); frame_trees(d, im, G, (631, 632, 633))
    plats = []
    plats.append(block(d, G, 120, 980, ROOF, CONC, 91, ww=10, wh=7, gap_x=15, gap_y=16, bands=False, lit=0.35))
    sign(d, b(300), b(ROOF) + 4, 120, '#2f4763', '#9fe0ff')  # "ECE LABS"
    # the Tesla coil in the courtyard (world x ~1900): base, primary coil, secondary, toroid
    tx, ty = b(1900), G
    d.rect(tx - 16, ty - 10, tx + 16, ty, OUTL); d.rect(tx - 15, ty - 9, tx + 15, ty, '#3e3e46')
    d.rect(tx - 4, ty - 70, tx + 4, ty - 10, OUTL); d.rect(tx - 3, ty - 69, tx + 3, ty - 10, '#c97a3a')
    for y in range(ty - 68, ty - 12, 2): d.rect(tx - 3, y, tx + 3, y + 1, '#e4a45d')
    d.ell(tx - 18, ty - 82, tx + 18, ty - 68, OUTL); d.ell(tx - 17, ty - 81, tx + 17, ty - 69, '#c0c0c8'); d.ell(tx - 12, ty - 80, tx + 8, ty - 75, '#eeeef4')
    d.rect(tx - 24, ty - 2, tx + 24, ty, '#ffd24a')  # hazard tape
    for k in range(-24, 24, 6): d.rect(tx + k, ty - 2, tx + k + 3, ty, OUTL)
    # warning sign
    d.poly([(tx + 30, G - 30), (tx + 40, G - 46), (tx + 50, G - 30)], '#ffd24a'); d.rect(tx + 39, G - 42, tx + 41, G - 35, OUTL); d.rect(tx + 39, G - 33, tx + 41, G - 31, OUTL)
    d.rect(tx + 39, G - 30, tx + 41, G, '#3e3e46')
    # the stepped ECE tower from the campus stage, then a workshop shed
    S.ece(d, G)
    plats += [dict(name='ece_step_1', x=2640, w=130, y=1770 + DY), dict(name='ece_step_2', x=2950, w=130, y=1510 + DY),
              dict(name='ece_step_3', x=2640, w=130, y=1250 + DY), dict(name='ece_step_4', x=2950, w=130, y=990 + DY), dict(name='ece_top', x=2700, w=320, y=740 + DY)]
    plats.append(block(d, G, 3200, 560, 1620 + DY, BRICK, 93, ww=12, wh=6, gap_x=20, gap_y=14, lit=0.2))
    # cable drums and an oscilloscope cart
    for x in (b(1250), b(1350)):
        d.ell(x, G - 22, x + 22, G, OUTL); d.ell(x + 1, G - 21, x + 21, G - 1, '#a9774f'); d.ell(x + 7, G - 15, x + 15, G - 7, '#5a4135')
    ox = b(2350)
    d.rect(ox, G - 26, ox + 26, G - 4, OUTL); d.rect(ox + 1, G - 25, ox + 25, G - 5, '#6a6a74'); d.rect(ox + 3, G - 23, ox + 17, G - 13, '#1d3b2a')
    for k in range(14): d.px(ox + 3 + k, G - 18 + int(3 * np.sin(k * 0.9)), '#7dff8a')
    d.ell(ox + 1, G - 5, ox + 6, G, OUTL); d.ell(ox + 20, G - 5, ox + 25, G, OUTL)
    for lx in (b(1150), b(2200), b(3150)): lamp(d, lx, G)
    return up(im), plats


# ---------------------------------------------------------------- cricket ground
def play_cricket():
    im = base(W, H); d = P(im); G = b(FLOOR); ground_band(d, G, im)
    plats = []
    # the outfield behind the walkway: a big flat green with a mowing pattern and the boundary rope
    fy = G - 40
    d.rect(0, fy, im.width, G, GRASS['base'])
    for x in range(0, im.width, 24): d.rect(x, fy, x + 12, G, GRASS['hi'])
    d.texture(0, fy, im.width, G, GRASS['mid'], cell=4, lo=0.6, amount=0.4, seed=101)
    d.rect(0, G - 6, im.width, G - 5, '#ffffff')  # boundary rope
    # pavilion with a sloped roof and a balcony (two platforms)
    px0, px1, pt = b(250), b(1150), b(ROOF + 40)
    facade(d, px0, px1, pt, G, PLASTER, 111)
    d.poly([(px0 - 8, pt), ((px0 + px1) // 2, pt - 26), (px1 + 8, pt)], '#8a4a30'); d.poly([(px0 - 6, pt - 1), ((px0 + px1) // 2, pt - 24), (px1 + 6, pt - 1)], '#a8553a')
    windows_grid(d, px0 + 8, px1 - 6, pt + 12, G - 40, dict(PLASTER), 9, 9, 16, 20, False, 0.2, 112)
    d.rect(px0, b(1560 + DY), px1, b(1560 + DY) + 3, OUTL); d.rect(px0, b(1560 + DY) + 3, px1, b(1560 + DY) + 4, '#ffffff')  # balcony
    for x in range(px0 + 2, px1 - 2, 6): d.rect(x, b(1560 + DY) - 6, x + 1, b(1560 + DY), '#ffffff')
    roof_cap(d, px0 + 20, px1 - 20, pt)
    plats += [dict(name='pavilion_roof', x=320, w=760, y=ROOF + 40), dict(name='pavilion_balcony', x=250, w=900, y=1560 + DY)]
    # stands: tiered benches
    for i, (x, w) in enumerate([(1500, 700), (2350, 520)]):
        sx0, sx1 = b(x), b(x + w)
        for k in range(6):
            y = G - 8 - k * 9
            d.rect(sx0 + k * 3, y - 2, sx1 - k * 3, y, OUTL); d.rect(sx0 + k * 3, y, sx1 - k * 3, y + 7, CONC['base'] if k % 2 else CONC['mid'])
            for xx in range(sx0 + k * 3 + 2, sx1 - k * 3 - 2, 5):
                if rng.random() < 0.55: d.ell(xx, y - 6, xx + 3, y - 2, rng.choice(['#2e2620', '#3b2c25'])); d.rect(xx, y - 2, xx + 3, y, rng.choice(CURTAINS))
        plats.append(dict(name=f'stand_{i}', x=x + 18, w=w - 36, y=FLOOR - 6 * 27))
    # scoreboard
    sx = b(3150)
    d.rect(sx + 22, G - 50, sx + 26, G, '#3e3e46')
    d.rect(sx, G - 96, sx + 48, G - 50, OUTL); d.rect(sx + 1, G - 95, sx + 47, G - 51, '#1f3a2a')
    for r_ in range(3):
        for c_ in range(4): d.rect(sx + 5 + c_ * 10, G - 90 + r_ * 13, sx + 11 + c_ * 10, G - 82 + r_ * 13, '#ffd24a' if (r_ + c_) % 3 else '#f3eee2')
    roof_cap(d, sx, sx + 48, G - 96)
    plats.append(dict(name='scoreboard', x=3150, w=144, y=FLOOR - 96 * 3))
    # sight screen and stumps
    d.rect(b(3500), G - 70, b(3740), G - 10, OUTL); d.rect(b(3500) + 1, G - 69, b(3740) - 1, G - 10, '#f6f4ee')
    for k in range(3): d.rect(b(2050) + k * 4, G - 24, b(2050) + k * 4 + 1, G - 6, '#efe6d2')
    d.rect(b(2050), G - 25, b(2050) + 9, G - 24, '#c95b4a')
    return up(im), plats


# ---------------------------------------------------------------- convocation hall
def play_convocation():
    im = base(W, H); d = P(im); G = b(FLOOR); ground_band(d, G, im); frame_trees(d, im, G, (641, 642, 643))
    plats = []
    # side wings
    plats.append(block(d, G, 200, 640, ROOF + 40, SAND, 121, ww=7, wh=11, gap_x=13, gap_y=22, arch=True, lit=0.1))
    plats.append(block(d, G, 3000, 640, ROOF + 40, SAND, 122, ww=7, wh=11, gap_x=13, gap_y=22, arch=True, lit=0.1))
    # the hall: a wide body under a barrel vault, with a tall arched entrance and columns
    hx0, hx1, ht = b(1050), b(2790), b(ROOF)
    facade(d, hx0, hx1, ht, G, PLASTER, 123)
    vt = ht - 40
    d.ell(hx0 - 4, vt, hx1 + 4, ht + 40, OUTL); d.ell(hx0 - 2, vt + 2, hx1 + 2, ht + 38, '#b9c4cc')
    d.ell(hx0 + 30, vt + 6, hx1 - 120, ht + 20, '#d6dee4')  # lit side of the vault
    d.rect(hx0 - 4, ht, hx1 + 4, ht + 40, PLASTER['base']); facade(d, hx0, hx1, ht, G, PLASTER, 124)
    cornice(d, hx0, hx1, ht + 2, PLASTER, depth=3)
    for x in range(hx0 + 20, hx1 - 20, 34):  # columns
        d.rect(x, ht + 14, x + 8, G - 8, OUTL); d.rect(x + 1, ht + 14, x + 7, G - 8, PLASTER['hi']); d.rect(x + 5, ht + 14, x + 7, G - 8, PLASTER['mid'])
    ex = (hx0 + hx1) // 2
    d.rect(ex - 24, ht + 30, ex + 24, G - 8, OUTL); d.ell(ex - 24, ht + 14, ex + 24, ht + 46, OUTL)
    d.rect(ex - 23, ht + 31, ex + 23, G - 8, '#5a4135'); d.ell(ex - 23, ht + 15, ex + 23, ht + 45, '#5a4135')
    for k in range(-20, 22, 8): d.rect(ex + k, ht + 31, ex + k + 1, G - 8, '#3d2e2f')
    steps(d, ex - 60, ex + 60, G, 5)
    roof_cap(d, hx0, hx1, ht)
    plats.append(dict(name='hall_eaves', x=1050, w=1740, y=ROOF))
    plats.append(dict(name='hall_vault', x=1500, w=840, y=ROOF - 120))
    # convocation banners on the columns
    for k, x in enumerate(range(hx0 + 40, hx1 - 40, 68)):
        c = ['#8a1c2b', '#1f3a6e', '#ffd24a'][k % 3]
        d.rect(x, ht + 20, x + 10, ht + 56, OUTL); d.rect(x + 1, ht + 21, x + 9, ht + 55, c); d.rect(x + 3, ht + 26, x + 7, ht + 30, '#fff1b8')
    sign(d, ex - 60, ht + 6, 120, '#8a1c2b', '#ffd24a')  # "CONVOCATION"
    for lx in (b(950), b(2880)): lamp(d, lx, G)
    return up(im), plats


# ---------------------------------------------------------------- night (Thomso): recolour, light the windows, add fest lights
def nightify(im, kind):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:]
    glass = np.zeros(rgb.shape[:2], bool)
    for h in (GLASS['base'], GLASS['mid'], GLASS['dark'], GLASS['hi'], GLASS['glint']):
        c = np.array(C(h)[:3], np.float32); glass |= (np.abs(rgb - c).sum(-1) < 30)
    lit_win = np.array(C('#ffd77a')[:3], np.float32)
    warm = (np.abs(rgb - lit_win).sum(-1) < 40) | (np.abs(rgb - np.array(C('#f0b955')[:3], np.float32)).sum(-1) < 40) | (np.abs(rgb - np.array(C('#fff1b8')[:3], np.float32)).sum(-1) < 30)
    out = rgb * np.array([0.30, 0.34, 0.58], np.float32) + np.array([6, 8, 22], np.float32)
    if kind == 'sky':
        h_, w_ = rgb.shape[:2]
        t = np.linspace(0, 1, h_)[:, None]
        out = np.stack([18 + 30 * t, 20 + 26 * t, 52 + 40 * t], -1) * np.ones((1, w_, 1))
        r = np.random.RandomState(5)
        for _ in range(900):
            y, x = r.randint(0, int(h_ * 0.7)), r.randint(0, w_)
            out[y, x] = [235, 235, 255] if r.rand() < 0.8 else [255, 220, 160]
    rr = np.random.RandomState(9)
    on = glass & (rr.rand(*glass.shape) < 1.0)
    # light about half the glass by window (blocks of 3x3 base pixels share a decision)
    # one decision per window-sized cell (windows are ~21 x 24 world px, on a 36 x 54 px grid)
    blk = rr.rand(glass.shape[0] // 54 + 1, glass.shape[1] // 36 + 1) < 0.45
    blk = np.repeat(np.repeat(blk, 54, 0), 36, 1)[:glass.shape[0], :glass.shape[1]]
    out[on & blk] = [255, 214, 120]
    out[warm] = rgb[warm]
    a[..., :3] = np.clip(out, 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def fest_lights(im):
    """strings of fest bulbs swagged between roofs, and a stage truss"""
    d = P(im)
    G = im.height and b(FLOOR) * 3
    cols = ['#ff4d6d', '#ffd24a', '#4dd2ff', '#7dff8a', '#ff9f1c']
    for k, (x0, x1, y) in enumerate([(150, 1170, 1330), (1170, 2110, 1300), (2110, 3170, 1340), (3170, 3800, 1330), (-200, 150, 1340)]):
        n = (x1 - x0) // 24
        for i in range(n + 1):
            t = i / max(1, n)
            x = x0 + (x1 - x0) * t
            y_ = y + 120 * 4 * t * (1 - t)
            xx, yy = int(x) % im.width, int(y_)
            d.rect(xx, yy, xx + 2, yy + 2, '#3b3038')
            if i % 2 == 0: d.rect(xx - 3, yy + 3, xx + 6, yy + 12, cols[(i + k) % len(cols)])
    return im


def play_thomso():
    S.rng.seed(7); np.random.seed(7)
    im = S.play()
    im = nightify(im, 'play')
    return fest_lights(im), [dict(p) for p in S.PLAT]


STAGES = [
    dict(id='library', name='Central Library', place='Mahatma Gandhi Central Library', fn=play_library, twist='books',
         blurb='Falling books, and a silence meter: too many specials and the librarian fines you.'),
    dict(id='mess', name='Bhawan Mess', place='a Bhawan mess at dinner', fn=play_mess, twist='food',
         blurb='The crowd throws food at whoever is winning.'),
    dict(id='ecelab', name='ECE Lab', place='the ECE department labs', fn=play_ecelab, twist='coil',
         blurb='The Tesla coil in the courtyard zaps on a timer. Watch for the hum.'),
    dict(id='cricket', name='Cricket Ground', place='the institute cricket ground', fn=play_cricket, twist='balls',
         blurb='Net practice is on: stray balls fly across at head height.'),
    dict(id='convocation', name='Convocation Hall', place='Convocation Hall', fn=play_convocation, twist=None,
         blurb='The big day. No hazards, just glory.'),
    dict(id='thomso', name='Thomso Night', place='the main campus during Thomso', fn=play_thomso, twist=None, night=True,
         blurb='The fest is on. Lights, music, no curfew.'),
]

if __name__ == '__main__':
    os.makedirs(SRC, exist_ok=True)
    campus = json.load(open(os.path.join(OUT, 'stage.json')))
    for st in STAGES:
        d = os.path.join(OUT, st['id']); os.makedirs(d, exist_ok=True)
        play, plats = st['fn']()
        play.save(f'{d}/play.png', optimize=True)
        layers = []
        for l in campus['layers']:
            l = dict(l)
            if l['name'] == 'play':
                l['image'] = f"{st['id']}/play.png"
            elif st.get('night'):
                im = nightify(Image.open(os.path.join(OUT, l['image'])), 'sky' if l['name'] == 'sky' else l['name'])
                im.save(f"{d}/{l['name']}.png", optimize=True)
                l['image'] = f"{st['id']}/{l['name']}.png"
            layers.append(l)
        fore = dict(campus['fore'])
        if st.get('night'):
            sprites = []
            for f in campus['fore']['sprites']:
                im = nightify(Image.open(os.path.join(OUT, f['image'])), 'fore'); im.save(f"{d}/{f['image']}", optimize=True)
                sprites.append(dict(f, image=f"{st['id']}/{f['image']}"))
            fore['sprites'] = sprites
        stage = dict(campus, id=st['id'], name=st['name'], place=st['place'], twist=st['twist'], blurb=st['blurb'], night=bool(st.get('night')),
                     layers=layers, fore=fore, platforms=plats + [dict(name='ground', x=0, w=W, y=FLOOR)])
        if st['id'] != 'thomso': stage.pop('flag', None); stage.pop('banner', None)
        json.dump(stage, open(os.path.join(SRC, f"{st['id']}.json"), 'w'), indent=1)
        # preview
        bg = Image.new('RGBA', play.size, C('#0f1430' if st.get('night') else '#9fd0f0')); bg.alpha_composite(play)
        bg.convert('RGB').resize((1280, 720)).save(f"/tmp/stage_{st['id']}.png")
        print(st['id'], len(plats), 'platforms')
    camp = dict(campus, id='campus', name='Main Building', place='the Main Building lawn', twist=None, blurb='Where it all started.', night=False)
    json.dump(camp, open(os.path.join(SRC, 'campus.json'), 'w'), indent=1)

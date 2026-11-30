"""Prof Wars sprite polish: tools/sprites/src/<id>.png (1x sprite-builder sheets) -> frontend/public/sprites/characters/<id>.png

The sprite builder (tools/sprite-builder, kept outside the repo) draws bodies on a 3 px art grid and pastes the
photo head at screen resolution; it also writes <id>_headmask.png (where the head is in every frame).
This script finishes the sheets so the fighters sit in the same lit, pixel-art world as the stage:

  1. face palette match  warm light on the right of the face, cool shade on the left (sun from the upper right),
                         a little extra contrast so the photo reads at game size
  2. face outline        a dark 1-art-pixel rim around the head cutout, so it reads as part of the sprite
  3. chin shadow         the head casts a short shadow on the collar / neck below it
  4. sel-out outline     the outer outline takes a darker shade of the colour it wraps on its top edge
  5. top rim light       the topmost pixels of every part catch the sun

Output atlases are 2/3 of the 1x sheets: every 3x3 art pixel becomes an exact 2x2 block (shown at 3 world px,
the stage's pixel size) while the photo faces keep twice that detail. meta.scale = 0.6667.
Run: python3 tools/sprites/polish_sprites.py [id,id,...]"""
import math
import json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
OUT = os.path.join(HERE, '../../frontend/public/sprites/characters')
IDS = ['akhilesh', 'biplab', 'brijesh', 'meenakshi', 'pyari', 'sarvana', 'sparsh', 'tharun', 'vinod']
S = 3                  # screen px per art px in the 1x sheets
FRAME = 512            # 1x frame (art 171 * 3 = 513, cropped)
F3 = 513               # padded frame, divisible by 3
F2 = F3 * 2 // 3       # 342: output frame
OUTK = np.array([28, 24, 34])
WARM = np.array([255, 241, 214], np.float32)
COOL = np.array([58, 50, 92], np.float32)


def blocks(fr):
    """art-grid view: (171, 171, 4) colours + a mask of 3x3 blocks that are one flat colour"""
    a = fr.reshape(F3 // S, S, F3 // S, S, 4).transpose(0, 2, 1, 3, 4).reshape(F3 // S, F3 // S, S * S, 4)
    flat = np.all(a == a[:, :, :1, :], axis=(2, 3))
    return a[:, :, 4].copy(), flat  # centre pixel of each block


def polish_frame(fr, hm):
    """fr: (513, 513, 4) uint8, hm: (513, 513) head mask. Returns the polished 1x frame."""
    fr = fr.copy()
    fr[..., 3] = np.where(fr[..., 3] >= 128, 255, 0)  # hard alpha first, so the rim hugs the visible edge
    fr[fr[..., 3] == 0] = 0
    head = (hm > 40) & (fr[..., 3] > 0)
    if head.any():
        ys, xs = np.nonzero(head)
        x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
        # 1. face palette match: light from the upper right
        t = np.clip((np.arange(fr.shape[1]) - x0) / max(1, x1 - x0), 0, 1)[None, :] * np.ones((fr.shape[0], 1))
        v = np.clip((np.arange(fr.shape[0]) - y0) / max(1, y1 - y0), 0, 1)[:, None] * np.ones((1, fr.shape[1]))
        c = fr[..., :3].astype(np.float32)
        mean = c[head].mean(axis=0)
        c = (c - mean) * 1.12 + mean  # contrast
        lw = (0.16 * t * (1 - 0.5 * v))[..., None]
        sw = (0.22 * (1 - t) * (0.5 + 0.5 * v))[..., None]
        c = c * (1 - lw) + WARM * lw
        c = c * (1 - sw) + COOL * sw
        fr[..., :3][head] = np.clip(c, 0, 255).astype(np.uint8)[head]
        # 2. outline around the head cutout (1 art px = 3 px, on transparent pixels only)
        grown = head.copy()
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if abs(dx) + abs(dy) <= 4:
                    grown |= np.roll(np.roll(head, dy, 0), dx, 1)
        rim = grown & (fr[..., 3] == 0)
        fr[rim] = [*OUTK, 255]
        # 3. chin shadow: the 2 art px below the head on the body darken toward cool
        below = np.zeros_like(head)
        for k in range(1, 7):
            below |= np.roll(head, k, 0)
        shadow = below & ~head & (fr[..., 3] > 0) & ~np.all(fr[..., :3] == OUTK, axis=-1)
        sc = fr[..., :3].astype(np.float32)
        sc = sc * 0.72 + COOL * 0.28 * 0.6
        fr[..., :3][shadow] = np.clip(sc, 0, 255).astype(np.uint8)[shadow]

    # art-grid passes (flat blocks of the body only)
    n = F3 // S
    cen, flat = blocks(fr)
    hb = head.reshape(n, S, n, S).any(axis=(1, 3))
    op = cen[..., 3] > 0
    isk = np.all(cen[..., :3] == OUTK, axis=-1) & op
    tr = ~op
    up_t = np.zeros_like(tr); up_t[1:] = tr[:-1]; up_t[0] = True
    up_k = np.zeros_like(isk); up_k[1:] = isk[:-1]
    dn = np.zeros_like(cen); dn[:-1] = cen[1:]
    new = cen.copy()
    body = flat & ~hb
    # 4. sel-out: an outline pixel with empty space above takes a dark shade of the colour below it
    m = body & isk & up_t & (dn[..., 3] > 0) & ~np.all(dn[..., :3] == OUTK, axis=-1)
    new[..., :3][m] = np.clip(dn[..., :3][m].astype(np.float32) * 0.42 + COOL * 0.18, 0, 255).astype(np.uint8)
    # 5. rim light: the first coloured pixel under a top outline catches the sun
    r = body & op & ~isk & up_k
    new[..., :3][r] = np.clip(cen[..., :3][r].astype(np.float32) * 0.72 + WARM * 0.28, 0, 255).astype(np.uint8)
    changed = (m | r)
    if changed.any():
        big = np.repeat(np.repeat(changed, S, 0), S, 1)
        col = np.repeat(np.repeat(new, S, 0), S, 1)
        fr[big] = col[big]
    return fr


def run(ids):
    os.makedirs(OUT, exist_ok=True)
    for pid in ids:
        js = json.load(open(f'{SRC}/{pid}.json'))
        sheet = np.array(Image.open(f'{SRC}/{pid}.png').convert('RGBA'))
        mask = np.array(Image.open(f'{SRC}/{pid}_headmask.png').convert('L'))
        names = [n for a in js['animations'].values() for n in a]
        cols = max(8, math.ceil(math.sqrt(len(names))))  # keep atlases square and <= 4096 px
        rows = (len(names) + cols - 1) // cols
        out = Image.new('RGBA', (cols * F2, rows * F2), (0, 0, 0, 0))
        frames = {}
        for i, name in enumerate(names):
            f = js['frames'][name]['frame']
            fr = np.zeros((F3, F3, 4), np.uint8); hm = np.zeros((F3, F3), np.uint8)
            fr[:FRAME, :FRAME] = sheet[f['y']:f['y'] + FRAME, f['x']:f['x'] + FRAME]
            hm[:FRAME, :FRAME] = mask[f['y']:f['y'] + FRAME, f['x']:f['x'] + FRAME]
            fr = polish_frame(fr, hm)
            # exact 3 -> 2 box resize: flat art blocks stay flat 2x2 blocks, faces keep detail
            small = Image.fromarray(fr, 'RGBA').resize((F2, F2), Image.BOX)
            a = np.array(small); a[..., 3] = np.where(a[..., 3] >= 128, 255, 0)  # hard edges
            x, y = (i % cols) * F2, (i // cols) * F2
            out.paste(Image.fromarray(a, 'RGBA'), (x, y))
            an = js['frames'][name]['anchor']
            frames[name] = dict(frame=dict(x=x, y=y, w=F2, h=F2), rotated=False, trimmed=False,
                                spriteSourceSize=dict(x=0, y=0, w=F2, h=F2), sourceSize=dict(w=F2, h=F2),
                                anchor=dict(x=round(an['x'] * FRAME / F3, 4), y=round(an['y'] * FRAME / F3, 4)))
        out.save(f'{OUT}/{pid}.png', optimize=True)
        meta = dict(js['meta'], image=f'{pid}.png', size=dict(w=out.width, h=out.height), scale='0.6667')
        meta['profwars'] = dict(meta.get('profwars', {}), frame_size=F2, polish='tools/sprites/polish_sprites.py')
        meta['profwars'].pop('points', None)
        json.dump(dict(frames=frames, animations=js['animations'], meta=meta), open(f'{OUT}/{pid}.json', 'w'), indent=1)
        print(pid, out.size, os.path.getsize(f'{OUT}/{pid}.png') // 1024, 'KB')


if __name__ == '__main__':
    run(sys.argv[1].split(',') if len(sys.argv) > 1 else IDS)

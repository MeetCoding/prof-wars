import { Assets, Container, Graphics, Sprite } from 'pixi.js'
import { STAGE, WORLD_W, WORLD_H, FLOOR, PLATFORMS, wrapX } from './constants.js'

const BASE = `${import.meta.env.BASE_URL}sprites/background/`
const PXS = 3 // one stage pixel in world units
const snap = (v) => Math.round(v / PXS) * PXS

const TILES = [-1, 0, 1] // the campus repeats every WORLD_W: three copies always cover the view
const mod = (a, n) => ((a % n) + n) % n

// The IIT Roorkee stage (tools/stage/build_stage.py), endless to the left and right:
// back   (screen space): sky, drifting clouds, hills, far campus, trees + sun shafts and flying birds
// play   (world, behind fighters): buildings, ground band, live flag and fest banner, perched birds
// front  (world, in front of fighters): grass and flowers below the walkway
// fore   (screen space, parallax 1.25, in front of everything): trunks, lamps, bushes; fade over fighters
// air    (world, in front of fighters): falling leaves and petals
export async function buildStage() {
  const back = new Container()
  const play = new Container()
  const front = new Container()
  const fore = new Container()
  const air = new Graphics()
  const layers = []
  const worldTiles = []
  const foreSprites = []
  const live = new Graphics() // flag, banner, perched birds (world space, behind fighters)
  const sky = new Graphics() // sun shafts + flock (screen space, behind the play plane)
  try {
    const tex = await Promise.all(STAGE.layers.map((l) => Assets.load(BASE + l.image)))
    STAGE.layers.forEach((l, i) => {
      tex[i].source.scaleMode = 'nearest'
      const copies = TILES.map(() => new Sprite(tex[i]))
      if (l.name === 'play' || l.name === 'front') {
        // world-space tiles: placed one stage width apart around the camera every frame
        copies.forEach((c) => (l.name === 'play' ? play : front).addChild(c))
        worldTiles.push(copies)
      } else {
        copies.forEach((c) => back.addChild(c))
        layers.push({ copies, p: l.parallax, drift: l.name === 'clouds', w: l.width })
        if (l.name === 'trees_mid') back.addChild(sky)
      }
    })
    if (STAGE.fore) {
      const ft = {}
      await Promise.all(STAGE.fore.sprites.map(async (f) => { ft[f.kind] = await Assets.load(BASE + f.image); ft[f.kind].source.scaleMode = 'nearest' }))
      for (const p of STAGE.fore.place) {
        const s = new Sprite(ft[p.kind])
        s.anchor.set(0.5, 1)
        s.fx = p.x; s.kind = p.kind
        fore.addChild(s)
        foreSprites.push(s)
      }
    }
  } catch {
    // fallback: flat sky, ground and the platform ledges
    const g = new Graphics()
    g.rect(0, 0, WORLD_W, WORLD_H).fill(0x7aa0cc)
    g.rect(0, FLOOR, WORLD_W, WORLD_H - FLOOR).fill(0x8a7a62)
    for (const p of PLATFORMS) g.rect(p.x0, p.y, p.x1 - p.x0, 10).fill(0xe8e2d6)
    play.addChild(g)
  }
  play.addChild(live)

  const amb = makeAmbient()
  let t = 0

  return {
    back, play, front, fore, air,
    // cam: { x, y } world top-left of the view, zoom; s0 = screen px per world px at zoom 1
    // view: { w, h } screen size in px; fighters: for fading the foreground and scaring birds
    update(cam, s0, dt = 0, view = null, fighters = []) {
      t += dt
      for (const L of layers) {
        // far layers zoom less than the play plane, so they always cover the screen; each repeats sideways
        const sp = s0 * (cam.zoom * L.p + (1 - L.p))
        const tw = L.w * sp
        let x = -cam.x * L.p * sp
        if (L.drift) x -= t * 9 * sp // clouds drift slowly to the left
        const x0 = mod(x, tw) - tw
        L.copies.forEach((c, k) => { c.scale.set(sp); c.x = x0 + k * tw; c.y = -cam.y * L.p * sp })
      }
      const sc = s0 * cam.zoom
      // the play and front planes: the tile under the middle of the view and its neighbours
      const vw = view ? view.w / sc : 1920
      const k0 = Math.floor((cam.x + vw / 2) / WORLD_W)
      for (const copies of worldTiles) copies.forEach((c, i) => { c.x = (k0 + TILES[i]) * WORLD_W })
      if (view) {
        drawSky(sky, amb, t, dt, view, sc)
        // foreground: parallax 1.25 around the centre of the view; fades where it covers a fighter
        const P = STAGE.fore?.parallax || 1.25
        const cx = cam.x + view.w / sc / 2, cy = cam.y + view.h / sc / 2
        fore.scale.set(sc * P)
        fore.x = view.w / 2 - cx * P * sc
        fore.y = view.h / 2 - cy * P * sc
        const period = STAGE.fore?.period || 4800
        for (const s of foreSprites) {
          s.x = s.fx + period * Math.round((cx - s.fx) / period)
          s.y = WORLD_H + (s.kind === 'bush' ? 190 : 150)
          const L = fore.x + (s.x - s.width / 2) * sc * P, R = fore.x + (s.x + s.width / 2) * sc * P
          const T = fore.y + (s.y - s.height) * sc * P
          let cover = false
          for (const f of fighters) {
            const fx = (f.x - cam.x) * sc, fy = (f.y - cam.y) * sc, fh = f.H * sc
            if (fx + f.width * sc > L && fx - f.width * sc < R && fy > T && fy - fh < view.h) cover = true
          }
          const target = cover ? 0.35 : 1
          s.alpha += (target - s.alpha) * Math.min(1, dt * 8)
        }
      }
      drawLive(live, amb, t, dt, fighters, k0)
      drawAir(air, amb, t, dt, cam, view, sc)
    },
  }
}

// ---------------------------------------------------------------- ambient state
function makeAmbient() {
  const rnd = (a, b) => a + Math.random() * (b - a)
  const perches = []
  for (const p of PLATFORMS) {
    if (p.y >= FLOOR - 1 || p.x1 - p.x0 < 150) continue
    if (Math.random() < 0.6) perches.push({ x: rnd(p.x0 + 30, p.x1 - 30), y: p.y, home: null, vx: 0, vy: 0, fly: 0, flap: Math.random() })
  }
  for (const b of perches) b.home = { x: b.x, y: b.y }
  const leaves = Array.from({ length: 36 }, () => ({ x: rnd(0, WORLD_W), y: rnd(FLOOR - 1300, FLOOR), ph: rnd(0, 6), sp: rnd(40, 90), kind: Math.random() < 0.3 ? 1 : 0 }))
  return { perches, leaves, flock: null, nextFlock: 4 }
}

// ---------------------------------------------------------------- sun shafts and a flock crossing the sky (screen space)
function drawSky(g, amb, t, dt, view, sc) {
  g.clear()
  // shafts from the upper right: stepped, faint, slowly breathing
  const W = view.w, H = view.h
  const step = Math.max(3, Math.round(sc * 3))
  for (let i = 0; i < 4; i++) {
    const a = (0.045 + 0.02 * Math.sin(t * 0.4 + i * 1.7)) * (i % 2 ? 0.8 : 1)
    const x0 = W * (0.55 + i * 0.13), w = W * (0.05 + (i % 3) * 0.025)
    for (let y = 0; y < H; y += step * 8) {
      const dx = (y / H) * W * 0.45
      g.rect(Math.round((x0 - dx) / step) * step, y, Math.round(w / step) * step, step * 8).fill({ color: 0xfff3c4, alpha: a })
    }
  }
  // a small flock every so often
  amb.nextFlock -= dt
  if (!amb.flock && amb.nextFlock <= 0) {
    const dir = Math.random() < 0.5 ? 1 : -1
    amb.flock = { x: dir > 0 ? -60 : W + 60, y: H * (0.12 + Math.random() * 0.2), dir, n: 3 + Math.floor(Math.random() * 4), t: 0 }
  }
  if (amb.flock) {
    const f = amb.flock
    f.t += dt
    f.x += f.dir * W * 0.08 * dt
    for (let i = 0; i < f.n; i++) {
      const bx = f.x - f.dir * i * step * 7, by = f.y + Math.abs(i - f.n / 2) * step * 3 + Math.sin(f.t * 2 + i) * step
      bird(g, bx, by, step * 0.7, Math.floor(f.t * 6 + i) % 2, 0x3a4560)
    }
    if (f.x < -200 || f.x > W + 200) { amb.flock = null; amb.nextFlock = 8 + Math.random() * 14 }
  }
}

function bird(g, x, y, s, up, color) {
  s = Math.max(2, Math.round(s))
  x = Math.round(x / s) * s; y = Math.round(y / s) * s
  g.rect(x - s, y, s * 2, s).fill(color)
  if (up) { g.rect(x - s * 3, y - s, s * 2, s).fill(color); g.rect(x + s, y - s, s * 2, s).fill(color) }
  else { g.rect(x - s * 3, y + s, s * 2, s).fill(color); g.rect(x + s, y + s, s * 2, s).fill(color) }
}

// ---------------------------------------------------------------- flag, fest banner, perched birds (world space)
function drawLive(g, amb, t, dt, fighters, k0 = 0) {
  g.clear()
  for (const k of TILES) drawTile(g, amb, t, (k0 + k) * WORLD_W)
  drawPerches(g, amb, t, dt, fighters, k0)
}

function drawTile(g, amb, t, ox) {
  const F = STAGE.flag
  if (F) {
    // tricolour, 3 px columns rippling in the wind
    const cols = Math.round(F.w / PXS), rows = Math.round(F.h / PXS)
    for (let c = 0; c < cols; c++) {
      const k = c / cols
      const off = snap(Math.sin(t * 5 - c * 0.35) * 6 * k + k * 4)
      const shade = Math.sin(t * 5 - c * 0.35 + 0.8) > 0.4 ? 1 : 0
      for (let r = 0; r < rows; r++) {
        const band = Math.floor((r / rows) * 3)
        let color = band === 0 ? (shade ? 0xe8862a : 0xff9933) : band === 1 ? (shade ? 0xe4e0d8 : 0xffffff) : (shade ? 0x0f6d07 : 0x138808)
        const cr = Math.abs(r - rows / 2) < 2.2 && Math.abs(c - cols * 0.45) < 2.2
        if (cr) color = 0x000080
        g.rect(ox + F.x + c * PXS, F.y + r * PXS + off, PXS, PXS).fill(color)
      }
    }
  }
  const B = STAGE.banner
  if (B) {
    // a cloth banner slung between two lamp posts, sagging and fluttering
    const cols = Math.round((B.x1 - B.x0) / PXS)
    const cColors = [0xc95b4a, 0xffb627, 0x6c8fbf, 0x5fae4b]
    for (let c = 0; c <= cols; c++) {
      const k = c / cols
      const sag = Math.sin(k * Math.PI) * 30 + Math.sin(t * 3 + c * 0.25) * 4 * Math.sin(k * Math.PI)
      const y = snap(B.y + sag)
      g.rect(ox + B.x0 + c * PXS, y, PXS, PXS).fill(0x2e2620) // rope
      if (k > 0.08 && k < 0.92) {
        const fl = cColors[Math.floor(k * 12) % cColors.length]
        const flap = snap(Math.sin(t * 6 + c * 0.6) * 3)
        if (Math.floor(c / 4) % 2 === 0) for (let r = 1; r <= 6; r++) g.rect(ox + B.x0 + c * PXS + (r > 4 ? flap : 0), y + r * PXS, PXS, PXS).fill(fl)
      }
    }
  }
}

// perched birds (tile coordinates): hop about, fly off when a fighter lands near them, come back later
function drawPerches(g, amb, t, dt, fighters, k0) {
  for (const b of amb.perches) {
    const near = fighters.some((f) => { const d = Math.abs(wrapX(f.x) - wrapX(b.x)); return Math.min(d, WORLD_W - d) < 220 && Math.abs(f.y - b.y) < 160 })
    if (b.fly <= 0 && near) { b.fly = 4 + Math.random() * 3; b.vx = (Math.random() < 0.5 ? -1 : 1) * 260; b.vy = -320 }
    if (b.fly > 0) {
      b.fly -= dt
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 60 * dt
      for (const k of TILES) bird(g, b.x + (k0 + k) * WORLD_W, b.y, PXS, Math.floor(t * 10) % 2, 0x2e2620)
      if (b.fly <= 0) { b.x = b.home.x; b.y = b.home.y }
    } else {
      b.flap += dt
      const hop = Math.floor(b.flap * 1.3) % 5 === 0 ? -PXS : 0
      const y = snap(b.y) + hop
      for (const k of TILES) {
        const x = snap(b.x) + (k0 + k) * WORLD_W
        g.rect(x - 6, y - 9, 12, 6).fill(0x2e2620) // body
        g.rect(x + 3, y - 12, 6, 6).fill(0x2e2620) // head
        g.rect(x + 9, y - 9, 3, 3).fill(0xffb627) // beak
        g.rect(x - 9, y - 9, 3, 3).fill(0x2e2620) // tail
        g.rect(x - 3, y - 3, 3, 3).fill(0x5d5a60) // legs
      }
    }
  }
}

// ---------------------------------------------------------------- falling leaves and marigold petals (world space)
function drawAir(g, amb, t, dt, cam, view, sc) {
  g.clear()
  if (!view) return
  const vw = view.w / sc, vh = view.h / sc
  for (const l of amb.leaves) {
    l.y += l.sp * dt
    l.x += (Math.sin(t * 1.3 + l.ph) * 40 - 25) * dt
    // keep them around the camera
    if (l.y > FLOOR + 40 || l.x < cam.x - 100 || l.x > cam.x + vw + 100) {
      l.x = cam.x + Math.random() * (vw + 200) - 50
      l.y = cam.y - 40 - Math.random() * 200
    }
    if (l.y < cam.y - 60 || l.y > cam.y + vh + 60) continue
    const flip = Math.sin(t * 3 + l.ph) > 0
    const c = l.kind ? 0xffb627 : flip ? 0x6fae4f : 0x4f8f47
    g.rect(snap(l.x), snap(l.y), flip ? 6 : 3, 3).fill(c)
  }
}

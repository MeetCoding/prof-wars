import { Container, Graphics } from 'pixi.js'
import { WORLD_W, WORLD_H, FLOOR, PLATFORMS } from './constants.js'

// IIT Roorkee at sunset, Shadow Fight style: a banded pixel sky, purple far layers,
// and pure-black play layer with the climbable Thomason ledge and ECE tower balcony.
const SKY = [0x22093f, 0x3a1258, 0x5c1d74, 0x84288a, 0xb13a86, 0xd9507a, 0xef6a62, 0xfa8a4c, 0xffab45, 0xffc85e]

export function buildStage() {
  const root = new Container()
  const sky = new Graphics()
  const bandH = 66
  SKY.forEach((c, i) => {
    sky.rect(-200, i * bandH - 40, WORLD_W + 400, bandH + 2).fill(c)
    // 3px dither row at each band edge, for the pixel-art look
    if (i < SKY.length - 1) for (let x = -200; x < WORLD_W + 200; x += 6) sky.rect(x + (i % 2) * 3, (i + 1) * bandH - 43, 3, 3).fill(SKY[i + 1])
  })
  sky.rect(-200, SKY.length * bandH - 40, WORLD_W + 400, WORLD_H).fill(SKY[SKY.length - 1])
  // sun
  const sun = new Graphics()
  sun.circle(820, 560, 230).fill({ color: 0xffe9a8, alpha: 0.18 })
  sun.circle(820, 560, 170).fill({ color: 0xffe08a, alpha: 0.9 })
  for (let y = 470; y < 720; y += 18) sun.rect(600, y, 440, 4 + (y - 470) / 40).fill(SKY[8])

  const far = new Container()
  const hills = new Graphics()
  // distant Shivalik hills
  hills.moveTo(-200, 640)
  for (let x = -200; x <= WORLD_W + 200; x += 40) hills.lineTo(x, 560 + Math.sin(x * 0.006) * 40 + Math.sin(x * 0.017) * 18)
  hills.lineTo(WORLD_W + 200, 900).lineTo(-200, 900).fill(0x6a2470)
  far.addChild(hills)

  const mid = new Container()
  const m = new Graphics()
  const MC = 0x3a0f45
  // James Thomason Building: long neoclassical facade with central dome and colonnade
  const bx0 = 330, bx1 = 1270, by = 600
  m.rect(bx0, by, bx1 - bx0, 220).fill(MC)
  m.rect(bx0 - 20, by - 14, bx1 - bx0 + 40, 16).fill(MC) // cornice
  for (let x = bx0 + 20; x < bx1 - 10; x += 34) m.rect(x, by + 20, 10, 140).fill(0x52185c) // columns as lighter slits
  m.rect(700, 520, 200, 90).fill(MC)
  m.poly([690, 520, 800, 470, 910, 520]).fill(MC) // pediment
  m.rect(735, 410, 130, 70).fill(MC) // drum
  m.moveTo(730, 412).arc(800, 412, 72, Math.PI, 0).fill(MC) // dome
  m.rect(796, 316, 8, 30).fill(MC) // finial
  m.circle(800, 312, 8).fill(MC)
  // trees in front of the building
  for (let x = -60; x < WORLD_W + 80; x += 95) {
    const h = 70 + ((x * 37) % 50)
    m.circle(x, 760 - h, 48 + ((x * 13) % 18)).fill(0x2a0a33)
    m.rect(x - 6, 760 - h, 12, h).fill(0x2a0a33)
  }
  mid.addChild(m)

  // ---- play layer (no parallax): black silhouettes, platforms line up with physics
  const near = new Container()
  const n = new Graphics()
  const K = 0x000000
  // Thomason Building east wing (left), with the ledge you can stand on
  const [L, R] = PLATFORMS
  n.rect(L.x0 + 20, L.y, L.x1 - L.x0 - 40, FLOOR - L.y).fill(K)
  n.rect(L.x0, L.y - 10, L.x1 - L.x0, 16).fill(K) // ledge
  for (let x = L.x0 + 40; x < L.x1 - 40; x += 44) n.rect(x, L.y + 40, 18, 120).fill(0x14051a) // arches
  for (let x = L.x0 + 40; x < L.x1 - 40; x += 44) n.moveTo(x, L.y + 40).arc(x + 9, L.y + 40, 9, Math.PI, 0).fill(0x14051a)
  for (let x = L.x0 + 4; x < L.x1; x += 18) n.rect(x, L.y - 30, 7, 22).fill(K) // balustrade
  n.rect(L.x0, L.y - 34, L.x1 - L.x0, 6).fill(K)
  // ECE tower (right), balcony you can stand on
  n.rect(R.x0 + 60, 200, R.x1 - R.x0 - 120, FLOOR - 200).fill(K)
  n.rect(R.x0 + 40, 180, R.x1 - R.x0 - 80, 24).fill(K)
  n.rect(R.x0 + 100, 120, R.x1 - R.x0 - 200, 64).fill(K)
  n.poly([R.x0 + 90, 120, (R.x0 + R.x1) / 2, 60, R.x1 - 90, 120]).fill(K)
  n.moveTo((R.x0 + R.x1) / 2, 60).lineTo((R.x0 + R.x1) / 2, 20).stroke({ width: 4, color: K }) // antenna
  for (let y = 240; y < R.y - 20; y += 56) for (let x = R.x0 + 85; x < R.x1 - 85; x += 38) n.rect(x, y, 16, 30).fill(0x14051a)
  n.rect(R.x0, R.y - 10, R.x1 - R.x0, 16).fill(K) // balcony
  for (let x = R.x0 + 4; x < R.x1; x += 18) n.rect(x, R.y - 30, 7, 22).fill(K)
  n.rect(R.x0, R.y - 34, R.x1 - R.x0, 6).fill(K)
  // lawn / floor
  n.rect(-200, FLOOR, WORLD_W + 400, WORLD_H - FLOOR + 200).fill(K)
  for (let x = -200; x < WORLD_W + 200; x += 9) {
    const h = 6 + ((x * 7919) % 13)
    n.poly([x, FLOOR + 1, x + 3, FLOOR - h, x + 6, FLOOR + 1]).fill(K)
  }
  near.addChild(n)

  root.addChild(sky, sun, far, mid, near)
  return {
    root,
    parallax(cx) {
      // cx: -1..1 camera offset
      far.x = -cx * 25
      mid.x = -cx * 55
      sun.x = -cx * 10
    },
  }
}

import { Assets, Container, Graphics, Sprite } from 'pixi.js'
import { STAGE, WORLD_W, WORLD_H, FLOOR, PLATFORMS } from './constants.js'

const BASE = `${import.meta.env.BASE_URL}sprites/background/`

// The IIT Roorkee stage: sky, hills, campus_far, trees_mid (parallax backdrop) + play + front.
// Backdrop layers live in screen space; play/front live in the world container with the fighters.
export async function buildStage() {
  const back = new Container() // screen space
  const play = new Container() // world space, behind fighters
  const front = new Container() // world space, in front of fighters
  const layers = []
  try {
    const tex = await Promise.all(STAGE.layers.map((l) => Assets.load(BASE + l.image)))
    STAGE.layers.forEach((l, i) => {
      tex[i].source.scaleMode = 'nearest'
      const s = new Sprite(tex[i])
      if (l.name === 'play') play.addChild(s)
      else if (l.name === 'front') front.addChild(s)
      else { back.addChild(s); layers.push({ sprite: s, p: l.parallax }) }
    })
  } catch {
    // fallback: flat sky, ground and the platform ledges
    const g = new Graphics()
    g.rect(0, 0, WORLD_W, WORLD_H).fill(0x7aa0cc)
    g.rect(0, FLOOR, WORLD_W, WORLD_H - FLOOR).fill(0x8a7a62)
    for (const p of PLATFORMS) g.rect(p.x0, p.y, p.x1 - p.x0, 10).fill(0xe8e2d6)
    play.addChild(g)
  }
  return {
    back, play, front,
    // cam: { x, y } world top-left of the view, zoom; s0 = screen px per world px at zoom 1
    update(cam, s0) {
      for (const L of layers) {
        // far layers zoom less than the play plane, so they always cover the screen
        const sp = s0 * (cam.zoom * L.p + (1 - L.p))
        L.sprite.scale.set(sp)
        L.sprite.x = -cam.x * L.p * sp
        L.sprite.y = -cam.y * L.p * sp
      }
    },
  }
}

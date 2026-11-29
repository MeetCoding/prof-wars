import { Container, Graphics, Text } from 'pixi.js'
import { PLATFORMS, CLIMBS, FLOOR } from './constants.js'

// Marks what you can use on the stage: a yellow edge on every ledge you can stand on,
// green ladder rails on everything you can climb. Faint from afar, bright near your fighter.
const LEDGE = 0xffe53b
const CLIMB = 0x3dffa8
const INK = 0x10233f

export function buildMarkers(touch) {
  const root = new Container()
  const g = new Graphics()
  const badges = new Container()
  root.addChild(g, badges)
  const ledges = PLATFORMS.filter((p) => p.y < FLOOR - 1)
  // a small key badge at the foot of each climb
  const badgeFor = CLIMBS.map((z) => {
    const t = new Text({ text: touch ? '▲ climb' : 'W climb', style: { fontFamily: 'Atkinson Hyperlegible, sans-serif', fontWeight: '700', fontSize: 26, fill: INK } })
    t.anchor.set(0.5)
    const c = new Container()
    const bg = new Graphics().roundRect(-t.width / 2 - 12, -22, t.width + 24, 44, 10).fill(CLIMB).stroke({ width: 3, color: INK })
    c.addChild(bg, t)
    c.x = (z.x0 + z.x1) / 2
    c.y = Math.min(z.y1, FLOOR) - 70
    c.alpha = 0
    badges.addChild(c)
    return c
  })

  let on = true
  return {
    root,
    toggle() { on = !on; root.visible = on; return on },
    update(me, t, zoom = 1) {
      const k = 1 / Math.max(0.5, zoom) // keep line weight steady on screen when the camera zooms out
      if (!on) return
      g.clear()
      const fx = me.x, fy = me.y - me.H * 0.5
      const near = (x, y, r) => Math.max(0, 1 - Math.hypot(x - fx, y - fy) / r)
      for (const p of ledges) {
        const cx = Math.max(p.x0, Math.min(p.x1, fx))
        const a = 0.7 + 0.3 * near(cx, p.y, 900)
        g.moveTo(p.x0, p.y + 4).lineTo(p.x1, p.y + 4).stroke({ width: 13 * k, color: INK, alpha: a * 0.85, cap: 'round' })
        g.moveTo(p.x0, p.y + 3).lineTo(p.x1, p.y + 3).stroke({ width: 7 * k, color: LEDGE, alpha: a, cap: 'round' })
        // little upward ticks: "you can land here"
        for (let x = p.x0 + 22; x < p.x1 - 12; x += 60) {
          g.poly([x - 9 * k, p.y + 1, x, p.y - 12 * k, x + 9 * k, p.y + 1]).fill({ color: LEDGE, alpha: a }).stroke({ width: 2 * k, color: INK, alpha: a * 0.8 })
        }
      }
      const pulse = 0.85 + 0.15 * Math.sin(t * 5)
      CLIMBS.forEach((z, i) => {
        const cx = Math.max(z.x0, Math.min(z.x1, fx)), cy = Math.max(z.y0, Math.min(z.y1, fy))
        const n = near(cx, cy, 800)
        const a = (0.55 + 0.45 * n) * pulse
        const wide = z.x1 - z.x0 > 120
        const rails = wide ? [z.x0 + 6, z.x1 - 6] : [z.x0 + 4, z.x1 - 4]
        for (const x of rails) {
          g.moveTo(x, z.y0).lineTo(x, z.y1).stroke({ width: 11 * k, color: INK, alpha: a * 0.8 })
          g.moveTo(x, z.y0).lineTo(x, z.y1).stroke({ width: 6 * k, color: CLIMB, alpha: a })
        }
        if (!wide) for (let y = z.y1 - 30; y > z.y0 + 10; y -= 64) {
          g.moveTo(rails[0], y).lineTo(rails[1], y).stroke({ width: 7 * k, color: INK, alpha: a * (wide ? 0.35 : 0.7) })
          g.moveTo(rails[0], y).lineTo(rails[1], y).stroke({ width: 4 * k, color: CLIMB, alpha: a * (wide ? 0.6 : 1) })
        }
        // chevron at the top: "this leads up"
        const mx = (z.x0 + z.x1) / 2
        g.poly([mx - 20 * k, z.y0 + 24 * k, mx, z.y0, mx + 20 * k, z.y0 + 24 * k, mx, z.y0 + 13 * k]).fill({ color: CLIMB, alpha: a }).stroke({ width: 3 * k, color: INK, alpha: a })
        const inZone = fx >= z.x0 - 30 && fx <= z.x1 + 30 && me.y >= z.y0 - me.H * 0.55 && me.y <= z.y1 + 60
        const badge = badgeFor[i]
        const target = inZone && !me.climbing ? 1 : n > 0.75 && !me.climbing ? 0.55 : 0
        badge.alpha += (target - badge.alpha) * 0.2
        badge.x = Math.max(z.x0, Math.min(z.x1, fx))
        badge.y = inZone ? me.y - me.H - 60 : Math.min(z.y1, FLOOR) - 70
      })
    },
  }
}

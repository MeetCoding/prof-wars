// Stage hazards (TASKS.md 8.2), offline fights only: ranked online fights run hazards-off, like a tournament.
//   books  Central Library: books drop from the stacks above a fighter (shadow first); a silence meter fills
//          with every special, and a special fired on a full meter costs a 5 HP library fine
//   food   Bhawan Mess: the crowd lobs food at whoever has more HP
//   coil   ECE Lab: the Tesla coil hums for a second, then zaps everyone near it
//   balls  Cricket Ground: a shout, then a ball flies across at head height (crouch to dodge)
// Hazard hits go through the referee as self-inflicted hits (target === from): blocking stops them
// here, since the referee only applies blocks to hits from the opponent.
import { FLOOR, WORLD_W } from './constants.js'

const COIL_X = 1900 // world x of the coil in each stage tile
const rnd = (a, b) => a + Math.random() * (b - a)

export class Hazards {
  constructor(game, kind) {
    this.g = game
    this.kind = kind
    this.items = []
    this.t = rnd(3, 5)
    this.noise = [0, 0, 0, 0] // per fighter (up to 4 in a free-for-all)
    this.lastAct = ['', '', '', '']
    this.coil = null // { t, x }
    this.bolts = []
  }

  // one hazard hit on fighter f
  hurt(f, dmg, label, kb = 0) {
    const g = this.g
    if (f.invulnT > 0 || f.act === 'ko') return
    if (f.block && f.act !== 'hit') {
      g.popup(f.x, f.y - f.H - 30, 'BLOCKED', 0xc4d8ff)
      g.sfx('block', f)
      return
    }
    // the referee's damage event runs the usual hit reaction, numbers and sound
    g.ref.hit({ from: f.side, target: f.side, dmg, move: label, special: false, fx: { push: kb, hitstun: 18 }, mySide: g.side })
  }

  update(dt) {
    const g = this.g
    if (!g.fighting) { this.items.length = 0; this.coil = null; return }
    const F = g.fighters
    this.t -= dt
    if (this.kind === 'books') this.books(dt, F)
    else if (this.kind === 'food') this.food(dt, F)
    else if (this.kind === 'coil') this.coilStep(dt, F)
    else if (this.kind === 'balls') this.balls(dt, F)
    // moving items: fall / fly, then hit whoever they touch
    for (const it of this.items) {
      it.t += dt
      if (it.wait > 0) { it.wait -= dt; continue }
      it.vy += (it.ay || 0) * dt
      it.x += it.vx * dt; it.y += it.vy * dt
      for (const f of F) {
        if (it.done || it.hitSide === f.side) continue
        const hb = f.hurtbox()
        if (f.crouch && it.kind === 'ball') continue
        if (it.x > hb.x0 - it.r && it.x < hb.x1 + it.r && it.y > hb.y0 - it.r && it.y < hb.y1 + it.r) {
          this.hurt(f, it.dmg, it.label, it.vx ? Math.sign(it.vx) * 300 : 0)
          it.done = true
        }
      }
      if (it.y > FLOOR + 10 || it.t > 4) it.done = true
    }
    this.items = this.items.filter((it) => !it.done)
    this.bolts = this.bolts.filter((b) => (b.t -= dt) > 0)
  }

  books(dt, F) {
    if (this.t <= 0) {
      this.t = rnd(3.5, 6)
      const live = F.filter((o) => o.act !== 'ko')
      const f = live[Math.floor(Math.random() * live.length)] || F[0]
      const x = f.x + rnd(-60, 60) + f.vx * 0.5
      this.items.push({ kind: 'book', label: 'book', x, y: this.g.cam.y - 80, vx: 0, vy: 0, ay: 2400, wait: 0.75, r: 22, dmg: 4, t: 0, col: [0xc95b4a, 0x3f7fbf, 0x7aa56a, 0xe2b04a][Math.floor(Math.random() * 4)] })
    }
    // silence meter: specials make noise; a special on a full meter draws a fine
    for (const f of F) {
      const i = f.side
      this.noise[i] = Math.max(0, this.noise[i] - 6 * dt)
      const starting = (f.act === 'special' || f.act === 'super') && this.lastAct[i] !== f.act
      this.lastAct[i] = f.act
      if (!starting) continue
      if (this.noise[i] >= 100) {
        this.noise[i] = 30
        this.g.popup(f.x, f.y - f.H - 60, 'SHHH! FINE −5', 0xffd24a)
        this.g.ref.hit({ from: f.side, target: f.side, dmg: 5, move: 'fine', special: false, fx: {}, mySide: this.g.side })
      } else this.noise[i] = Math.min(100, this.noise[i] + 40)
    }
    const H = this.g.hud
    const q = this.noise.slice(0, 2).map((n) => Math.round(n / 5) * 5)
    if (!H.silence || H.silence[0] !== q[0] || H.silence[1] !== q[1]) { H.silence = q; this.g.hudVersion++ }
  }

  food(dt, F) {
    if (this.t > 0) return
    this.t = rnd(2.8, 4.8)
    const H = this.g.hud.hp
    // whoever is winning: most HP (ties broken at random)
    const best = Math.max(...H), lead = F.filter((o, i) => H[i] === best && o.act !== 'ko')
    const target = lead[Math.floor(Math.random() * lead.length)] || F[0]
    const fromLeft = Math.random() < 0.5
    const x0 = this.g.cam.x + (fromLeft ? -40 : this.g.viewW / this.g.cam.zoom + 40)
    const y0 = FLOOR - 520
    const T = 1.1
    const tx = target.x + target.vx * T, ty = target.y - target.H * 0.6
    this.items.push({ kind: 'food', label: 'food', x: x0, y: y0, vx: (tx - x0) / T, vy: (ty - y0 - 0.5 * 1500 * T * T) / T, ay: 1500, wait: 0, r: 18, dmg: 3, t: 0,
      col: [0xf0c070, 0xffd24a, 0xffffff][Math.floor(Math.random() * 3)], spin: rnd(-12, 12) })
    this.g.sfx('whoosh', target)
  }

  coilStep(dt, F) {
    const g = this.g
    if (!this.coil && this.t <= 0) {
      // the coil copy nearest the fight
      const mid = (F[0].x + F[1].x) / 2
      const k = Math.round((mid - COIL_X) / WORLD_W)
      this.coil = { t: 1.2, x: COIL_X + k * WORLD_W }
      g.toast?.('The Tesla coil is humming…')
    }
    if (this.coil) {
      this.coil.t -= dt
      if (this.coil.t <= 0) {
        const cx = this.coil.x, cy = FLOOR - 250
        for (const f of F) if (Math.abs(f.x - cx) < 300 && f.y > FLOOR - 520) this.hurt(f, 9, 'zap', Math.sign(f.x - cx || 1) * 700)
        for (let i = 0; i < 6; i++) this.bolts.push({ t: 0.25, x: cx, y: cy, a: rnd(-Math.PI, 0), len: rnd(180, 320) })
        g.shake(10)
        g.sfx('superHit', F[0])
        this.coil = null
        this.t = rnd(8, 11)
      }
    }
  }

  balls(dt, F) {
    if (this.t > 0) return
    this.t = rnd(4.5, 7.5)
    const fromLeft = Math.random() < 0.5
    const g = this.g
    const x0 = g.cam.x + (fromLeft ? -60 : g.viewW / g.cam.zoom + 60)
    const y = FLOOR - 250
    this.items.push({ kind: 'ball', label: 'ball', x: x0, y, vx: fromLeft ? 1500 : -1500, vy: 0, ay: 0, wait: 0.9, r: 12, dmg: 5, t: 0, col: 0xc0272d })
    g.popup(x0 + (fromLeft ? 160 : -160), y - 60, 'HEADS UP!', 0xffffff)
  }

  draw(gfx) {
    for (const it of this.items) {
      if (it.wait > 0 && it.kind === 'book') {
        // shadow on the floor where it will land
        const a = 0.25 + 0.5 * (1 - it.wait / 0.75)
        gfx.ellipse(it.x, FLOOR + 2, 30, 8).fill({ color: 0x000000, alpha: a })
        continue
      }
      if (it.wait > 0) continue
      if (it.kind === 'book') {
        gfx.rect(it.x - 20, it.y - 14, 40, 28).fill(0x3b3038)
        gfx.rect(it.x - 17, it.y - 11, 34, 22).fill(it.col)
        gfx.rect(it.x - 17, it.y + 5, 34, 4).fill(0xf3eee2)
      } else if (it.kind === 'food') {
        gfx.circle(it.x, it.y, 15).fill(0x3b3038)
        gfx.circle(it.x, it.y, 12).fill(it.col)
        gfx.circle(it.x - 4, it.y - 3, 3).fill(0xb07a3a)
      } else if (it.kind === 'ball') {
        gfx.circle(it.x, it.y, 11).fill(it.col)
        gfx.rect(it.x - 9, it.y - 1, 18, 2).fill(0xf3eee2)
        for (let k = 1; k < 5; k++) gfx.circle(it.x - Math.sign(it.vx) * k * 22, it.y, 9 - k * 2).fill({ color: 0xffffff, alpha: 0.25 })
      }
    }
    if (this.coil) {
      const p = 1 - this.coil.t / 1.2
      gfx.circle(this.coil.x, FLOOR - 245, 40 + 260 * p).stroke({ width: 6, color: 0x9fe0ff, alpha: 0.25 + 0.5 * p })
      gfx.circle(this.coil.x, FLOOR - 245, 30).fill({ color: 0x9fe0ff, alpha: 0.4 + 0.4 * Math.sin(p * 40) })
    }
    for (const b of this.bolts) {
      let x = b.x, y = b.y
      const steps = 6
      for (let i = 0; i < steps; i++) {
        const nx = x + Math.cos(b.a) * (b.len / steps) + rnd(-25, 25)
        const ny = y - Math.sin(b.a) * (b.len / steps) * -1 + rnd(-25, 25)
        gfx.moveTo(x, y).lineTo(nx, ny).stroke({ width: 6, color: 0xeaf6ff, alpha: b.t * 4 })
        x = nx; y = ny
      }
    }
  }
}

import { SPECIAL_COST, CLIMBS, FLOOR } from './constants.js'

const RANGED = new Set(['proj', 'double', 'spread', 'wave', 'ripple', 'lob', 'boomerang', 'ground', 'beam'])

// A practice opponent. level 0..1 changes reaction speed and aggression.
export class Bot {
  constructor(fighter, level = 0.5) {
    this.f = fighter
    this.level = level
    this.think = 0
    this.plan = {}
    this.holdT = 0
  }

  read(dt, game) {
    const res = this.decide(dt, game)
    if (res.pressed?.jump) { this.jumpHold = 0.45; res.jump = true }
    return res
  }

  decide(dt, game) {
    const f = this.f
    const o = game.opponentOf(f)
    this.think -= dt
    this.holdT -= dt
    this.jumpHold = Math.max(0, (this.jumpHold || 0) - dt)
    const out = { ...this.plan, jump: this.jumpHold > 0, pressed: {} }
    if (!o || !game.fighting) return { pressed: {} }
    if (this.think > 0) return out
    this.think = 0.22 - this.level * 0.12 + Math.random() * 0.1
    const dx = o.x - f.x
    const dist = Math.abs(dx)
    const dir = Math.sign(dx) || 1
    const reach = f.H * 0.55 * f.prof.reach
    const oppAttacking = ['punch', 'kick', 'airkick', 'special'].includes(o.act)
    const plan = {}
    const r = Math.random()

    // incoming projectile? jump or block
    // follow them up the building or back down
    if (o.y < f.y - 160 || f.climbing) {
      const plan = {}
      if (f.climbing) plan.up = o.y < f.y - 30
      else if (f.climbZone() && f.onGround) plan.up = true
      else {
        const z = CLIMBS.reduce((best, z) => {
          const zx = (z.x0 + z.x1) / 2
          const d = Math.abs(zx - f.x) + Math.abs(zx - o.x) * 0.5 + (z.y1 < f.y - 120 ? 99999 : 0)
          return !best || d < best.d ? { z, d, zx } : best
        }, null)
        if (z) plan[z.zx > f.x ? 'right' : 'left'] = true
        if (r < 0.08) out.pressed.jump = true
      }
      if (f.energy >= SPECIAL_COST && r < 0.15) out.pressed.s1 = true
      this.plan = plan
      return { ...plan, pressed: out.pressed }
    }
    if (o.y > f.y + 160 && f.onGround && f.y < FLOOR - 1) { out.pressed.down = true; return out }
    const threat = game.entities.find((e) => !e.nohit && e.target === f.side && Math.abs(e.x - f.x) < 260 && Math.sign(f.x - e.x) === Math.sign(e.vx || 0))
    if (threat && r < 0.35 + this.level * 0.45) {
      if (threat.ground) out.pressed.jump = true
      else plan.block = true
      this.plan = plan
      return { ...plan, pressed: out.pressed }
    }
    if (oppAttacking && dist < reach * 1.6 && r < 0.2 + this.level * 0.5) {
      plan.block = true
    } else if (f.energy >= SPECIAL_COST && r < 0.25 + this.level * 0.2) {
      const i = [0, 1].sort(() => Math.random() - 0.5).find((k) => {
        const t = f.prof.specials[k].type
        return RANGED.has(t) ? dist > reach * 0.9 : dist < reach * 2.2
      })
      if (i !== undefined) out.pressed[i === 0 ? 's1' : 's2'] = true
    } else if (dist > reach * 1.05) {
      plan[dir > 0 ? 'right' : 'left'] = true
      if (r < 0.06) out.pressed.jump = true
    } else {
      if (r < 0.12) plan[dir > 0 ? 'left' : 'right'] = true // step back
      else if (o.crouch || r < 0.45) out.pressed.kick = true
      else if (r < 0.85) out.pressed.punch = true
      else if (r < 0.93) plan.down = true
      else out.pressed.jump = true
    }
    this.plan = plan
    return { ...plan, pressed: out.pressed }
  }
}

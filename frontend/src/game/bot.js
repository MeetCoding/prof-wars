import { SPECIAL_COST, FLOOR } from './constants.js'
import { MOVES, RANGED } from './fighter.js'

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

  // the opponent is in the recovery frames of a melee attack that didn't connect
  whiff(o, dist, reach) {
    const m = MOVES[o.act]
    return !!m && !o.hitDone && o.actT > m.off && dist < reach * 1.4 && dist > reach * 0.7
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
    // centre-to-centre distance at which each attack lands (front-edge reach + their body)
    const hitAt = (m) => f.width * 0.5 + MOVES[m].reach * f.H * f.prof.reach + o.width - 6
    const reach = hitAt('kick')
    const punchAt = hitAt('punch')
    const tooClose = dist < (f.width + o.width) * 1.3
    const oppAttacking = ['punch', 'kick', 'airkick', 'special'].includes(o.act)
    const plan = {}
    const r = Math.random()

    // incoming projectile? jump or block
    // follow them onto the roofs: walk under them and jump
    if (o.y < f.y - 160) {
      const plan = { [dx > 0 ? 'right' : 'left']: dist > 60 }
      if (f.onGround && (dist < 420 || r < 0.12)) out.pressed.jump = true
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
        return RANGED.has(t) ? dist > Math.max(reach * 0.9, f.H * 0.6) : dist < reach * 2.2
      })
      if (i !== undefined) out.pressed[i === 0 ? 's1' : 's2'] = true
    } else if (this.level > 0.6 && this.whiff(o, dist, reach)) {
      // hard bot: their attack missed at the edge of its range, step in and punish
      plan[dir > 0 ? 'right' : 'left'] = dist > punchAt * 0.9
      out.pressed[dist > punchAt ? 'kick' : 'punch'] = true
    } else if (dist > reach * 1.0) {
      plan[dir > 0 ? 'right' : 'left'] = true
      if (r < 0.06) out.pressed.jump = true
    } else if (tooClose && r < 0.35 + this.level * 0.3) {
      plan[dir > 0 ? 'left' : 'right'] = true // too close: back off to a good range
      if (r < 0.15) out.pressed[dist < punchAt ? 'punch' : 'kick'] = true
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

import { FLOOR } from './constants.js'
import { MOVES, RANGED } from './fighter.js'
import { BAR, METER_MAX, SUPER } from './moves.js'

// A practice opponent. level 0..1 changes reaction speed, aggression and which tools it uses:
// easy walks in and mashes, normal mixes lights and heavies, hard also throws blockers, parries,
// punishes unsafe heavies and spends meter on EX specials and the Final Exam.
export class Bot {
  constructor(fighter, level = 0.5) {
    this.f = fighter
    this.level = level
    this.think = 0
    this.plan = {}
    this.string = [] // a queued target combo: presses fired one per think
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
    this.jumpHold = Math.max(0, (this.jumpHold || 0) - dt)
    const out = { ...this.plan, jump: this.jumpHold > 0, pressed: {} }
    if (!o || !game.fighting) return { pressed: {} }

    // finish a combo string as soon as the last hit connects (cancel windows are short)
    if (this.string.length && (f.hitDone || ['idle', 'walk', 'jump'].includes(f.act))) {
      out.pressed[this.string.shift()] = true
      return out
    }
    if (this.think > 0) return out
    this.think = 0.22 - this.level * 0.12 + Math.random() * 0.1
    const L = this.level
    const dx = o.x - f.x
    const dist = Math.abs(dx)
    const dir = Math.sign(dx) || 1
    // centre-to-centre distance at which each attack lands (front-edge reach + their body)
    const hitAt = (m) => f.width * 0.5 + MOVES[m].reach * f.H * f.prof.reach + o.width - 6
    const reach = hitAt('kick')
    const punchAt = hitAt('punch')
    const throwAt = f.width * 1.6 + o.width
    const oppAttacking = ['punch', 'kick', 'hpunch', 'hkick', 'airkick', 'special', 'throw', 'super'].includes(o.act)
    const plan = {}
    const r = Math.random()

    // follow them onto the roofs: walk under them and jump
    if (o.y < f.y - 160) {
      const p = { [dx > 0 ? 'right' : 'left']: dist > 60 }
      if (f.onGround && (dist < 420 || r < 0.12)) out.pressed.jump = true
      if (r < 0.15) out.pressed.s1 = true
      this.plan = p
      return { ...p, pressed: out.pressed }
    }
    if (o.y > f.y + 160 && f.onGround && f.y < FLOOR - 1) { out.pressed.down = true; return out }

    // Final Exam when it will connect
    if (f.energy >= METER_MAX && dist < SUPER.range * 0.8 && r < 0.2 + L * 0.5 && o.act !== 'ko') {
      out.pressed.super = true; this.plan = {}; return out
    }
    // incoming projectile: jump the ground ones, parry or block the rest
    const threat = game.entities.find((e) => !e.nohit && e.target === f.side && Math.abs(e.x - f.x) < 260 && Math.sign(f.x - e.x) === Math.sign(e.vx || 0))
    if (threat && r < 0.35 + L * 0.45) {
      if (threat.ground) out.pressed.jump = true
      else if (L > 0.7 && r < 0.25) out.pressed.parry = true
      else plan.block = true
      this.plan = plan
      return { ...plan, pressed: out.pressed }
    }
    // they whiffed a heavy (or a throw) up close: punish it
    const m = MOVES[o.act]
    if (m && !o.hitDone && !m.light && o.actT > m.off && dist < reach * 1.3 && r < 0.3 + L * 0.6) {
      plan[dir > 0 ? 'right' : 'left'] = dist > punchAt * 0.9
      out.pressed.punch = true
      this.string = L > 0.4 ? ['punch', 'hpunch'] : []
      this.plan = plan
      return { ...plan, pressed: out.pressed }
    }
    if (oppAttacking && dist < reach * 1.6) {
      if (L > 0.7 && r < 0.22) out.pressed.parry = true // hard: read and parry
      else if (r < 0.15 + L * 0.5) plan.block = true
      else if (L > 0.5 && r < 0.6 && f.onGround) out.pressed.backdash = true
    } else if (o.block && dist < throwAt && r < 0.2 + L * 0.45) {
      out.pressed.throw = true // they're turtling: throw them
    } else if (r < 0.2 + L * 0.2) {
      // specials: free on cooldown; EX when meter is spare
      const i = [0, 1].sort(() => Math.random() - 0.5).find((k) => {
        if (f.spCool[k] > 0 && f.energy < BAR) return false
        const t = f.prof.specials[k].type
        return RANGED.has(t) ? dist > Math.max(reach * 0.9, f.H * 0.6) : dist < reach * 2.2
      })
      if (i !== undefined) out.pressed[(f.energy >= BAR * 2 && L > 0.5 && r < 0.12 ? 'ex' : 's') + (i + 1)] = true
      else plan[dir > 0 ? 'right' : 'left'] = dist > reach
    } else if (dist > reach * 1.0) {
      plan[dir > 0 ? 'right' : 'left'] = true
      if (r < 0.06) out.pressed.jump = true
    } else {
      // in range: lights, a target combo, or a heavy
      if (r < 0.1) plan[dir > 0 ? 'left' : 'right'] = true // step back
      else if (o.crouch || r < 0.35) { out.pressed.kick = true; if (L > 0.4) this.string = ['kick', 'hkick'] }
      else if (r < 0.75) { out.pressed.punch = true; if (L > 0.3) this.string = r < 0.55 ? ['punch', 'hpunch'] : ['hkick'] }
      else if (r < 0.88) out.pressed[r < 0.82 ? 'hpunch' : 'hkick'] = true
      else plan.down = true
    }
    this.plan = plan
    return { ...plan, pressed: out.pressed }
  }
}

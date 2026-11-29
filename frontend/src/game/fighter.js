import { FLOOR, WALL_L, WALL_R, GRAVITY, JUMP_V, WALK, CLIMB, PLATFORMS, CLIMBS, SPECIAL_COST, SPAWN } from './constants.js'
import { ANIMS } from './rig.js'
import { fireSpecial, SPECIAL_ANIM, SPECIAL_FIRE_T } from './specials.js'

// basic moves. band = [low, high] fraction of attacker height measured up from its feet
export const MOVES = {
  punch: { dur: 0.32, on: 0.08, off: 0.17, dmg: 6, reach: 0.46, band: [0.62, 0.92], kb: 160 },
  kick: { dur: 0.48, on: 0.14, off: 0.28, dmg: 9, reach: 0.6, band: [0.28, 0.62], kb: 320 },
  airkick: { dur: 0.4, on: 0.08, off: 0.3, dmg: 8, reach: 0.56, band: [0.15, 0.62], kb: 280 },
}

const LOCKED = new Set(['punch', 'kick', 'airkick', 'special', 'hit', 'ko', 'victory'])

export class Fighter {
  constructor(side, prof, ctrl) {
    this.side = side
    this.prof = prof
    this.ctrl = ctrl // 'local' | 'bot' | 'remote'
    this.energy = 0
    this.reset(SPAWN[side], side === 0 ? 1 : -1)
  }

  get H() { return this.prof.height }
  get width() {
    const b = this.prof.build
    return this.H * (b === 'bulky' ? 0.17 : b === 'round' ? 0.16 : b === 'skinny' ? 0.1 : 0.125)
  }

  reset(x, face) {
    Object.assign(this, {
      x, y: FLOOR, vx: 0, vy: 0, kbv: 0, face, onGround: true, dropT: 0,
      act: 'idle', actT: 0, animT: 0, crouch: false, block: false,
      stunT: 0, slowT: 0, shieldT: 0, flash: 0, hitDone: false, special: null, fired: false,
      wig: true, frozen: false, dashT: 0, spIdx: -1, climbing: false,
    })
  }

  get anim() {
    if (this.act === 'special') return this.special?.dash && this.dashT > 0 ? 'dash' : SPECIAL_ANIM[this.special?.type] || 'throw'
    if (this.stunT > 0 && this.act !== 'ko' && this.act !== 'hit') return 'stun'
    if (this.climbing) return 'climb'
    return this.act
  }

  hurtbox() {
    const H = this.H
    const h = this.act === 'ko' ? H * 0.2 : this.crouch ? H * 0.6 : H * 0.97
    const w = this.width
    return { x0: this.x - w, x1: this.x + w, y0: this.y - h, y1: this.y }
  }

  setAct(a) {
    if (this.act !== a) { this.act = a; this.actT = 0; this.animT = 0; this.hitDone = false }
  }

  startAttack(name) {
    this.setAct(name)
    this.hitDone = false
  }

  update(dt, inp, game) {
    const opp = game.opponentOf(this)
    this.animT += dt
    this.actT += dt
    this.flash = Math.max(0, this.flash - dt)
    this.stunT = Math.max(0, this.stunT - dt)
    this.slowT = Math.max(0, this.slowT - dt)
    this.shieldT = Math.max(0, this.shieldT - dt)
    this.dropT = Math.max(0, this.dropT - dt)
    if (game.fighting) this.energy = Math.min(100, this.energy + dt * 3.5)

    let move = 0
    const free = !LOCKED.has(this.act) && this.stunT <= 0 && !this.frozen && game.fighting

    if (this.act === 'hit' && this.actT >= 0.3) this.setAct('idle')
    if (this.act === 'punch' || this.act === 'kick' || this.act === 'airkick') {
      const m = MOVES[this.act]
      if (!this.hitDone && this.actT >= m.on && this.actT <= m.off) this.meleeCheck(m, this.act, opp, game)
      if (this.actT >= m.dur) this.setAct(this.onGround ? 'idle' : 'jump')
    }
    if (this.act === 'special') this.updateSpecial(dt, opp, game)

    if (free) {
      this.block = !!inp.block && this.onGround
      this.crouch = !!inp.down && this.onGround && !this.block
      move = ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * WALK * this.prof.speed * (this.slowT > 0 ? 0.5 : 1)
      if (this.block || this.crouch) move = 0
      const pr = inp.pressed || {}
      const zone = this.climbZone()
      if (zone && inp.up && !this.block && !this.climbing) { this.climbing = true; this.onGround = false; this.crouch = false }
      if (this.climbing) {
        if (!zone) { this.climbing = false; if (inp.up) this.vy = -520 }
        else if (move && !inp.up && !inp.down) { this.climbing = false; this.vy = 0 }
        else { this.vy = inp.up ? -CLIMB : inp.down ? CLIMB : 0; move *= 0.25; this.crouch = false }
      }
      if (pr.down && this.onGround && this.y < FLOOR - 1) { this.dropT = 0.25; this.onGround = false }
      if (pr.up && this.onGround && !this.block && !this.climbing) { this.vy = -JUMP_V; this.onGround = false; this.crouch = false }
      if (pr.s1 || pr.s2) {
        const i = pr.s1 ? 0 : 1
        if (this.energy >= SPECIAL_COST) this.startSpecial(i, game)
        else game.notEnough?.(this)
      } else if (pr.punch) { this.startAttack('punch'); this.crouch = false; this.climbing = false }
      else if (pr.kick) { this.startAttack(this.onGround ? 'kick' : 'airkick'); this.crouch = false; this.climbing = false }
      if (!LOCKED.has(this.act)) {
        const a = this.climbing ? 'jump' : !this.onGround ? 'jump' : this.block ? 'block' : this.crouch ? 'crouch' : move ? 'walk' : 'idle'
        if (a !== this.act) this.setAct(a)
      }
      if (this.onGround && opp && Math.abs(opp.x - this.x) > 8) this.face = opp.x > this.x ? 1 : -1
    } else {
      if (this.act !== 'block') this.block = false
      if (this.stunT > 0 || this.act === 'hit') { this.crouch = false; this.climbing = false }
      if (!game.fighting) this.climbing = false
    }

    // walking backward plays the walk cycle in reverse
    if (this.act === 'walk' && move * this.face < 0) this.animT -= dt * 2

    // ---- physics
    if (this.act === 'special' && this.dashT > 0) {
      this.vx = this.face * (this.special.dashSpeed || 1100)
    } else if (this.onGround) {
      this.vx = move
    } else {
      this.vx += (move - this.vx) * Math.min(1, dt * 4)
    }
    this.kbv *= Math.exp(-dt * 7)
    if (Math.abs(this.kbv) < 5) this.kbv = 0
    const prevY = this.y
    this.x += (this.vx + this.kbv) * dt
    if (this.climbing) {
      this.y += this.vy * dt
      if (this.y >= FLOOR) { this.y = FLOOR; this.vy = 0; this.onGround = true; this.climbing = false }
    } else if (!this.onGround) {
      this.vy += GRAVITY * dt
      this.y += this.vy * dt
      this.land(prevY)
    } else if (this.y < FLOOR - 1) {
      // walked off a platform edge?
      const p = PLATFORMS.find((p) => Math.abs(p.y - this.y) < 2 && this.x >= p.x0 && this.x <= p.x1)
      if (!p) { this.onGround = false; this.vy = 0 }
    }
    this.x = Math.max(WALL_L, Math.min(WALL_R, this.x))
    this.y = Math.max(this.H + 20, this.y)
    // bodies push apart
    if (opp && opp.act !== 'ko' && this.act !== 'ko' && Math.abs(opp.y - this.y) < this.H * 0.5) {
      const minD = this.width + opp.width
      const d = this.x - opp.x
      if (Math.abs(d) < minD) {
        const push = (minD - Math.abs(d)) * (d >= 0 ? 1 : -1)
        this.x += push * (opp.ctrl === 'remote' ? 1 : 0.5)
        if (opp.ctrl !== 'remote') opp.x -= push * 0.5
        this.x = Math.max(WALL_L, Math.min(WALL_R, this.x))
      }
    }
  }

  climbZone() {
    const hands = this.H * 0.6
    return CLIMBS.find((z) => this.x >= z.x0 - 28 && this.x <= z.x1 + 28 && this.y >= z.y0 - hands && this.y <= z.y1 + 60)
  }

  land(prevY) {
    if (this.vy < 0) return
    if (this.y >= FLOOR) { this.y = FLOOR; this.vy = 0; this.onGround = true; return }
    if (this.dropT > 0) return
    for (const p of PLATFORMS) {
      if (this.x >= p.x0 && this.x <= p.x1 && prevY <= p.y && this.y >= p.y) {
        this.y = p.y; this.vy = 0; this.onGround = true; return
      }
    }
  }

  meleeCheck(m, name, opp, game) {
    if (!opp || this.ctrl === 'remote') return
    const H = this.H
    const reach = m.reach * H * this.prof.reach
    const x0 = this.face > 0 ? this.x : this.x - reach
    const box = { x0, x1: x0 + reach, y0: this.y - m.band[1] * H, y1: this.y - m.band[0] * H }
    if (game.boxHits(box, opp)) {
      this.hitDone = true
      game.reportHit(this, opp, m.dmg * this.prof.power, name, false, { kb: m.kb * this.face })
    }
  }

  startSpecial(i, game) {
    const def = this.prof.specials[i]
    this.energy -= SPECIAL_COST
    this.special = def
    this.spIdx = i
    this.fired = false
    this.dashT = 0
    this.block = false
    this.crouch = false
    this.climbing = false
    this.setAct('special')
    game.onSpecialStart?.(this, i)
  }

  updateSpecial(dt, opp, game) {
    const def = this.special
    const anim = ANIMS[SPECIAL_ANIM[def.type]] || ANIMS.throw
    const fireT = def.fireT ?? SPECIAL_FIRE_T[def.type] ?? 0.2
    const endT = Math.max(def.dur ?? anim.dur, anim.dur)
    if (!this.fired && this.actT >= fireT) {
      this.fired = true
      fireSpecial(game, this, def, this.spIdx)
    }
    if (def.type === 'dash' || def.type === 'lunge') {
      if (this.dashT > 0) {
        this.dashT -= dt
        if (!this.hitDone && opp && this.ctrl !== 'remote') {
          const r = this.H * (def.type === 'lunge' ? 0.5 : 0.35)
          const x0 = this.face > 0 ? this.x - 10 : this.x - r
          const box = { x0, x1: x0 + r + 10, y0: this.y - this.H * 0.9, y1: this.y - this.H * 0.2 }
          if (game.boxHits(box, opp)) {
            this.hitDone = true
            game.reportHit(this, opp, def.dmg, def.name, true, { kb: (def.kb || 400) * this.face })
            if (def.type === 'lunge') game.popup(opp.x, opp.y - opp.H - 30, 'SLAP!', def.color)
          }
        }
        if (this.dashT <= 0) { this.actT = Math.max(this.actT, endT - 0.12) }
        return
      }
      if (this.fired && this.actT >= Math.max(endT, 0.3)) this.setAct('idle')
      return
    }
    if (this.actT >= endT) { this.setAct(this.onGround ? 'idle' : 'jump') }
  }

  // reactions applied on the victim's own simulation
  takeHit(ev, attacker) {
    const fx = ev.fx || {}
    this.flash = 0.08
    if (ev.blocked) {
      if (fx.kb) this.kbv += fx.kb * 0.6
      return
    }
    if (this.act === 'ko') return
    if (fx.kb) this.kbv += fx.kb
    if (fx.pull && attacker) {
      const dir = attacker.x > this.x ? 1 : -1
      this.kbv += dir * Math.min(900, Math.abs(attacker.x - this.x) * 2.2)
    }
    this.climbing = false
    if (fx.stun) this.stunT = Math.max(this.stunT, fx.stun)
    if (fx.slow) this.slowT = Math.max(this.slowT, fx.slow)
    if (ev.move === 'drain') return
    if (this.act !== 'special' || this.special?.type !== 'dash') {
      this.setAct('hit')
      this.special = null
      this.dashT = 0
    }
    this.block = false
    this.crouch = false
  }

  // network snapshot of this fighter
  snapshot() {
    return {
      t: 'st', x: Math.round(this.x), y: Math.round(this.y), vx: Math.round(this.vx + this.kbv), vy: Math.round(this.vy),
      f: this.face, a: this.act, at: +this.actT.toFixed(3), an: this.anim, c: this.crouch ? 1 : 0,
      bl: this.block ? 1 : 0, sh: this.shieldT > 0 ? 1 : 0, w: this.wig ? 1 : 0, s: this.stunT > 0 ? 1 : 0,
      sp: this.act === 'special' ? this.spIdx : -1, d: this.dashT > 0 ? 1 : 0, e: Math.round(this.energy), cl: this.climbing ? 1 : 0,
    }
  }

  // remote puppet applies a snapshot
  applySnapshot(s) {
    this.tx = s.x; this.ty = s.y
    if (this.x === undefined || Math.abs(this.x - s.x) > 300) { this.x = s.x; this.y = s.y }
    this.vx = s.vx; this.vy = s.vy; this.face = s.f
    if (s.a !== this.act) { this.act = s.a; this.animT = s.at }
    this.actT = s.at
    this.netAnim = s.an
    this.crouch = !!s.c; this.block = !!s.bl; this.shieldT = s.sh ? 0.2 : 0
    this.wig = !!s.w; this.stunT = s.s ? 0.2 : 0
    this.special = s.sp >= 0 ? this.prof.specials[s.sp] : null
    this.spIdx = s.sp
    this.dashT = s.d ? 0.1 : 0
    this.climbing = !!s.cl
    this.energy = s.e
    this.onGround = s.y >= FLOOR - 1 || !!s.cl || PLATFORMS.some((p) => Math.abs(p.y - s.y) < 2)
    this.lastSnap = performance.now()
  }

  updatePuppet(dt) {
    this.animT += dt
    this.flash = Math.max(0, this.flash - dt)
    if (this.tx === undefined) return
    // extrapolate a little, then ease toward the target
    this.tx += this.vx * dt
    if (!this.onGround) { this.ty += this.vy * dt; this.vy += GRAVITY * dt; this.ty = Math.min(this.ty, FLOOR) }
    const k = Math.min(1, dt * 14)
    this.x += (this.tx - this.x) * k
    this.y += (this.ty - this.y) * k
  }
}

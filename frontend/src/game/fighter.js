import { FLOOR, GRAVITY, JUMP_V, WALK, CLIMB, PLATFORMS, CLIMBS, SPECIAL_COST, SPAWN, overPlatform } from './constants.js'

const COYOTE = 0.1 // can still jump this long after walking off a ledge
const BUFFER = 0.14 // presses this early are remembered
const INTERP_MS = 90 // remote fighter is shown this far in the past
import { ANIMS } from './rig.js'
import { fireSpecial, SPECIAL_ANIM, SPECIAL_FIRE_T } from './specials.js'

// basic moves. band = [low, high] fraction of attacker height measured up from its feet.
// reach is measured from the front edge of the body (x + face * width/2), so standing inside the
// opponent is never the best spot. push = ground pushback on hit (a slide, never a launch).
export const MOVES = {
  punch: { dur: 0.32, on: 0.08, off: 0.17, dmg: 6, reach: 0.32, band: [0.62, 0.92], push: 650 },
  kick: { dur: 0.48, on: 0.14, off: 0.28, dmg: 9, reach: 0.42, band: [0.28, 0.62], push: 950 },
  airkick: { dur: 0.4, on: 0.08, off: 0.3, dmg: 8, reach: 0.4, band: [0.15, 0.62], push: 800 },
}
export const MELEE = new Set(Object.keys(MOVES))
const MELEE_ACTS = MELEE
// specials that need room to travel: up close the caster hops back during the wind-up
export const RANGED = new Set(['proj', 'double', 'spread', 'wave', 'ripple', 'lob', 'boomerang', 'ground', 'beam'])

const LOCKED = new Set(['punch', 'kick', 'airkick', 'special', 'hit', 'ko', 'victory'])
// punches and kicks don't root you: you can walk and jump while they play out
const ROOTED = new Set(['special', 'hit', 'ko', 'victory'])

export class Fighter {
  constructor(side, prof, ctrl) {
    this.side = side
    this.prof = prof
    this.ctrl = ctrl // 'local' | 'bot' | 'remote'
    this.energy = 0
    this.reset(SPAWN[side], side === 0 ? 1 : -1)
  }

  get H() { return this.prof.height }
  // half-width of the body (push box and hurt box), measured from the idle frames of the sprite sheets
  get width() {
    const b = this.prof.build
    return this.H * (b === 'bulky' ? 0.24 : b === 'round' ? 0.23 : b === 'slim' || b === 'skinny' ? 0.19 : 0.21)
  }
  // heavier profs speed up slower and get knocked back less (6 ft average = 1)
  get mass() {
    const b = this.prof.build
    return (this.H / 339) * (b === 'bulky' ? 1.3 : b === 'round' ? 1.15 : b === 'tall' ? 1.05 : b === 'slim' ? 0.9 : b === 'skinny' ? 0.85 : 1)
  }
  atWall() { return false } // the campus is endless: no walls

  reset(x, face) {
    Object.assign(this, {
      x, y: FLOOR, vx: 0, vy: 0, kbv: 0, face, onGround: true, dropT: 0,
      act: 'idle', actT: 0, animT: 0, crouch: false, block: false,
      stunT: 0, slowT: 0, shieldT: 0, flash: 0, hitDone: false, special: null, fired: false,
      wig: true, frozen: false, dashT: 0, hopT: 0, launched: false, koBounce: 0, spIdx: -1, climbing: false, jumping: false, jumpBuf: 0, atkBuf: null, coyote: 0, px: x, py: FLOOR,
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
    this.px = this.x; this.py = this.y // previous step, for render interpolation
    this.animT += dt
    this.actT += dt
    this.flash = Math.max(0, this.flash - dt)
    this.stunT = Math.max(0, this.stunT - dt)
    this.slowT = Math.max(0, this.slowT - dt)
    this.shieldT = Math.max(0, this.shieldT - dt)
    this.dropT = Math.max(0, this.dropT - dt)
    this.coyote = this.onGround ? COYOTE : Math.max(0, (this.coyote || 0) - dt)
    if (game.fighting) this.energy = Math.min(100, this.energy + dt * 3.5)

    // ---- input buffering: presses made a moment too early still count
    const pr = inp.pressed || {}
    if (pr.jump) this.jumpBuf = BUFFER
    else this.jumpBuf = Math.max(0, (this.jumpBuf || 0) - dt)
    for (const k of ['punch', 'kick', 's1', 's2']) if (pr[k]) this.atkBuf = { k, t: BUFFER + 0.05 }
    if (this.atkBuf) { this.atkBuf.t -= dt; if (this.atkBuf.t <= 0) this.atkBuf = null }

    if (this.act === 'hit' && this.actT >= 0.3) this.setAct('idle')
    if (this.act === 'punch' || this.act === 'kick' || this.act === 'airkick') {
      const m = MOVES[this.act]
      if (!this.hitDone && this.actT >= m.on && this.actT <= m.off) this.meleeCheck(m, this.act, opp, game)
      // chain: a buffered attack cancels the recovery frames (punch, punch, kick...)
      const cancel = this.atkBuf && this.actT >= m.off + 0.03
      if (this.actT >= m.dur || cancel) this.setAct(this.onGround ? 'idle' : 'jump')
    }
    if (this.act === 'special') this.updateSpecial(dt, opp, game)

    let move = 0
    const attacking = MELEE_ACTS.has(this.act)
    // free: can start actions. mobile: can move and jump (also mid punch / kick)
    const mobile = !ROOTED.has(this.act) && this.stunT <= 0 && !this.frozen && game.fighting
    const free = mobile && !attacking

    if (mobile) {
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0)
      this.block = !attacking && !!inp.block && this.onGround && !this.climbing
      this.crouch = !attacking && !!inp.down && this.onGround && !this.block
      move = dir * WALK * this.prof.speed * (this.slowT > 0 ? 0.5 : 1) * (attacking ? 0.85 : 1)
      if (this.block || this.crouch) move = 0

      // ---- climbing (W / up): only on columns, pipes, the dome ribs and the tower ladder
      const zone = this.climbZone()
      if (zone && inp.up && !this.block && !this.climbing) { this.climbing = true; this.onGround = false; this.crouch = false; this.jumping = false }
      if (this.climbing) {
        if (!zone) this.topOut()
        else if (dir && !inp.up && !inp.down) { this.climbing = false; this.vy = 0 }
        else {
          this.vy = inp.up ? -CLIMB : inp.down ? CLIMB : 0
          move *= 0.35
          this.crouch = false
          // hug narrow pipes and ladders
          if (zone.x1 - zone.x0 < 120) this.x += ((zone.x0 + zone.x1) / 2 - this.x) * Math.min(1, dt * 10)
        }
      }

      // ---- jumping (Space): coyote time, jump buffer, jump off a climb
      if (this.jumpBuf > 0 && !this.block) {
        if (this.climbing) {
          this.climbing = false; this.vy = -JUMP_V * 0.8; this.jumping = true; this.jumpBuf = 0
        } else if (this.onGround || this.coyote > 0) {
          if (inp.down && this.onGround && this.y < FLOOR - 1) { this.dropT = 0.25; this.onGround = false; this.vy = 120 }
          else { this.vy = -JUMP_V; this.jumping = true }
          this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.crouch = false
        }
      }
      if (pr.down && this.onGround && this.y < FLOOR - 1 && !inp.block && !attacking) { this.dropT = 0.25; this.onGround = false; this.vy = 120 }

      const b = free ? this.atkBuf : null
      if (b && (b.k === 's1' || b.k === 's2')) {
        this.atkBuf = null
        const i = b.k === 's1' ? 0 : 1
        if (this.energy >= SPECIAL_COST) this.startSpecial(i, game)
        else game.notEnough?.(this)
      } else if (b && b.k === 'punch') { this.atkBuf = null; this.startAttack('punch'); this.crouch = false; this.climbing = false }
      else if (b && b.k === 'kick') { this.atkBuf = null; this.startAttack(this.onGround ? 'kick' : 'airkick'); this.crouch = false; this.climbing = false }
      if (!LOCKED.has(this.act)) {
        const a = this.climbing || !this.onGround ? 'jump' : this.block ? 'block' : this.crouch ? 'crouch' : move ? 'walk' : 'idle'
        if (a !== this.act) this.setAct(a)
      }
      if (!attacking && (this.onGround || this.climbing) && opp && Math.abs(opp.x - this.x) > 8) this.face = opp.x > this.x ? 1 : -1
    } else {
      if (this.act !== 'block') this.block = false
      if (this.stunT > 0 || this.act === 'hit') { this.crouch = false; this.climbing = false }
      if (!game.fighting) this.climbing = false
    }
    // short hop: let go of Space early for a lower jump
    if (this.jumping && !inp.jump && this.vy < -JUMP_V * 0.42) this.vy = -JUMP_V * 0.42
    if (this.vy >= 0) this.jumping = false

    // walking backward plays the walk cycle in reverse
    if (this.act === 'walk' && move * this.face < 0) this.animT -= dt * 2

    // ---- physics
    if (this.act === 'special' && this.dashT > 0) {
      this.vx = this.face * (this.special.dashSpeed || 1100)
    } else if (this.onGround) {
      // quick but not instant: ~0.09 s to full speed, ~0.06 s to stop
      const acc = ((move !== 0 && Math.sign(move) === Math.sign(this.vx || move) ? 5200 : 8000) / Math.sqrt(this.mass)) * dt
      this.vx += Math.max(-acc, Math.min(acc, move - this.vx))
    } else if (this.hopT > 0) {
      this.hopT -= dt // special hop-back: keep the backwards momentum until the fire frame
    } else if (move !== 0 || !this.launched) {
      // air steering: momentum carries, you can only nudge it (2600 px/s²)
      const acc = (2600 / Math.sqrt(this.mass)) * dt
      this.vx += Math.max(-acc, Math.min(acc, move - this.vx))
    }
    this.kbv *= Math.exp(-dt * (this.onGround ? 6 : 1.6))
    if (Math.abs(this.kbv) < 5) this.kbv = 0
    const prevY = this.y
    this.x += (this.vx + this.kbv) * dt
    if (this.climbing) {
      this.y += this.vy * dt
      if (this.y >= FLOOR) { this.y = FLOOR; this.vy = 0; this.onGround = true; this.climbing = false }
    } else if (!this.onGround) {
      // rise as before, hang at the apex, fall faster: snappy, readable jumps
      const g = Math.abs(this.vy) < 220 ? GRAVITY * 0.55 : this.vy > 0 ? GRAVITY * 1.32 : GRAVITY
      this.vy = Math.min(this.vy + g * dt, 2600)
      this.y += this.vy * dt
      this.land(prevY)
    } else if (this.y < FLOOR - 1) {
      // walked off a platform edge?
      const p = PLATFORMS.find((p) => Math.abs(p.y - this.y) < 2 && overPlatform(p, this.x, 6))
      if (!p) { this.onGround = false; this.vy = 0 }
    }
    this.y = Math.max(this.H + 20, this.y)
  }

  climbZone() {
    const hands = this.H * 0.55
    return CLIMBS.find((z) => this.x >= z.x0 - 30 && this.x <= z.x1 + 30 && this.y >= z.y0 - hands && this.y <= z.y1 + 60)
  }

  // reached the top of a climb: pull up onto the ledge above if there is one
  topOut() {
    this.climbing = false
    const p = PLATFORMS.filter((p) => overPlatform(p, this.x, 40) && p.y <= this.y + 4 && p.y >= this.y - 170)
      .sort((a, b) => b.y - a.y)[0]
    if (p) {
      this.y = p.y; this.vy = 0; this.onGround = true
    } else this.vy = -560
  }

  land(prevY) {
    if (this.dropT > 0) return
    if (this.vy >= 0 && this.y >= FLOOR) {
      this.y = FLOOR
      // a KO'd body bounces once
      if (this.act === 'ko' && this.koBounce > 0 && this.vy > 300) { this.vy = -this.vy * 0.35; this.koBounce = 0; return }
      this.vy = 0; this.onGround = true; this.launched = false; return
    }
    for (const p of PLATFORMS) {
      const over = overPlatform(p, this.x, 6)
      if (!over) continue
      if (this.vy >= 0 && prevY <= p.y + 1 && this.y >= p.y) { this.y = p.y; this.vy = 0; this.onGround = true; this.launched = false; return }
      // ledge assist: near the top of a jump, feet just under a ledge? pop up onto it
      if (this.vy > -380 && this.vy < 150 && this.y > p.y && this.y - p.y < 46 && p.y < FLOOR - 1) {
        this.y = p.y; this.vy = 0; this.onGround = true; this.jumping = false; return
      }
    }
  }

  meleeCheck(m, name, opp, game) {
    if (!opp || this.ctrl === 'remote') return
    const H = this.H
    const reach = m.reach * H * this.prof.reach
    const front = this.x + this.face * this.width * 0.5
    const x0 = this.face > 0 ? front : front - reach
    const box = { x0, x1: x0 + reach, y0: this.y - m.band[1] * H, y1: this.y - m.band[0] * H }
    if (game.boxHits(box, opp)) {
      this.hitDone = true
      game.reportHit(this, opp, m.dmg * this.prof.power, name, false, { kb: m.push * this.face })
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
    this.hopBack(def, game)
    game.onSpecialStart?.(this, i)
  }

  // ranged special fired up close: hop back during the wind-up so it has room to fly.
  // back to the wall? shove the opponent out instead (only if we simulate them).
  hopBack(def, game) {
    const opp = game.opponentOf(this)
    if (!opp || !RANGED.has(def.type) || opp.act === 'ko') return
    const need = this.H * 0.6
    const gap = Math.abs(opp.x - this.x)
    if (gap >= need || Math.abs(opp.y - this.y) > this.H * 0.6) return
    const away = opp.x > this.x ? -1 : 1
    if (!this.atWall(away)) {
      this.vx = away * 600
      this.kbv = 0
      if (this.onGround) { this.vy = -520; this.onGround = false; this.jumping = false }
      this.hopT = 0.3
    } else if (opp.ctrl !== 'remote') {
      opp.kbv = -away * (need - gap + 40) * 7 // slides about (need - gap) at 7/s friction
    }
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
          const r = this.H * (def.type === 'lunge' ? 0.36 : 0.22)
          const front = this.x + this.face * this.width * 0.5
          const x0 = this.face > 0 ? front - 10 : front - r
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
      if (fx.kb) this.kbv += fx.kb * 1.33 // referee already scaled kb to 0.3: the victim slides 40%
      return
    }
    if (this.act === 'ko') return
    if (fx.kb) {
      this.kbv += fx.kb / Math.pow(this.mass, 0.7)
      // heavy special knockback launches; punches and kicks only ever slide
      if (ev.special && Math.abs(fx.kb) >= 480) {
        this.vy = -Math.min(1000, 380 + Math.abs(fx.kb) * 0.6) / Math.sqrt(this.mass)
        this.onGround = false; this.launched = true; this.jumping = false
      }
    }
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

  // round lost: fly back and bounce once
  knockOut(fromX) {
    if (this.ctrl === 'remote') return
    const away = this.x >= fromX ? 1 : -1
    this.kbv = (away * 900) / this.mass
    this.vy = -700 / Math.sqrt(this.mass)
    this.onGround = false
    this.koBounce = 1
    this.climbing = false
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

  // remote puppet: snapshots go into a short buffer and are replayed ~90 ms behind real time,
  // interpolating between them (smooth even when packets arrive unevenly)
  applySnapshot(s) {
    const now = performance.now()
    this.snaps = this.snaps || []
    this.snaps.push({ t: now, x: s.x, y: s.y, vx: s.vx, vy: s.vy })
    if (this.snaps.length > 30) this.snaps.shift()
    if (this.x === undefined || Math.abs(this.x - s.x) > 600) { this.x = s.x; this.y = s.y; this.snaps = [this.snaps.at(-1)] }
    this.face = s.f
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
  }

  updatePuppet(dt) {
    this.px = this.x; this.py = this.y
    this.animT += dt
    this.actT += dt
    this.flash = Math.max(0, this.flash - dt)
    const S = this.snaps
    if (!S || !S.length) return
    const t = performance.now() - INTERP_MS
    while (S.length > 2 && S[1].t <= t) S.shift()
    const a = S[0], b = S[1]
    if (b && t >= a.t) {
      const k = Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))
      this.x = a.x + (b.x - a.x) * k
      this.y = a.y + (b.y - a.y) * k
    } else {
      // ran out of snapshots: extrapolate briefly from the newest one
      const last = S.at(-1)
      const ahead = Math.min(0.1, Math.max(0, (t - last.t) / 1000))
      this.x = last.x + last.vx * ahead
      this.y = Math.min(FLOOR, last.y + (last.y < FLOOR - 1 ? last.vy * ahead : 0))
    }
  }
}

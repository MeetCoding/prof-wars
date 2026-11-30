import { FLOOR, GRAVITY, JUMP_V, WALK, PLATFORMS, SPAWN, overPlatform, spawnAt } from './constants.js'
import { ANIMS } from './rig.js'
import { fireSpecial, exDef, SPECIAL_ANIM, SPECIAL_FIRE_T } from './specials.js'
import {
  MOVES, MELEE, ATTACKS, SPECIAL_HITSTUN, SPECIAL_BLOCKSTUN, PARRY_WINDOW, PARRY_LOCK, PARRIED_STAGGER,
  BACKDASH, FORWARD_DASH, ROLL, DOUBLE_TAP, comboScale, JUGGLE_LIMIT, BAR, METER_MAX, METER, SPECIAL_COOLDOWN, SUPER,
  CHAIN_SKIP,
} from './moves.js'
import { activeMods } from './events.js'

export { MOVES, MELEE }

const COYOTE = 0.1 // can still jump this long after walking off a ledge
const BUFFER = 0.14 // presses this early are remembered
const INTERP_MS = 90 // remote fighter is shown this far in the past

// specials that need room to travel: up close the caster hops back during the wind-up
export const RANGED = new Set(['proj', 'double', 'spread', 'wave', 'ripple', 'lob', 'boomerang', 'ground', 'beam'])

const BUFFERED = ['punch', 'kick', 'hpunch', 'hkick', 'throw', 's1', 's2', 'ex1', 'ex2', 'super']
const DASHES = new Set(['backdash', 'fdash', 'roll'])
// acts that own the fighter until they end (no walking, no new moves)
const ROOTED = new Set(['special', 'super', 'hit', 'ko', 'victory', 'parried', 'throw', ...DASHES])
// acts the walk/idle/jump state machine must not overwrite
const LOCKED = new Set([...ROOTED, ...MELEE])

export class Fighter {
  constructor(side, prof, ctrl) {
    this.side = side
    this.prof = prof
    this.ctrl = ctrl // 'local' | 'bot' | 'remote'
    this.energy = 0
    this.arena = null // the sliding arena { c, half } shared by the game, or null (Tug of War)
    this.reset(SPAWN[side] ?? spawnAt(side, 4), side % 2 === 0 ? 1 : -1)
  }

  get H() { return this.prof.height }
  // half-width of the body (hurt box), measured from the idle frames of the sprite sheets
  get width() {
    const b = this.prof.build
    return this.H * (b === 'bulky' ? 0.24 : b === 'round' ? 0.23 : b === 'slim' || b === 'skinny' ? 0.19 : 0.21)
  }
  // heavier profs speed up slower and get knocked back less (6 ft average = 1)
  get mass() {
    const b = this.prof.build
    return (this.H / 339) * (b === 'bulky' ? 1.3 : b === 'round' ? 1.15 : b === 'tall' ? 1.05 : b === 'slim' ? 0.9 : b === 'skinny' ? 0.85 : 1)
  }
  // pinned against a wall of the sliding arena on side dir (-1 left, 1 right)?
  atWall(dir) {
    const a = this.arena
    if (!a) return false
    return dir < 0 ? this.x <= a.c - a.half + 4 : this.x >= a.c + a.half - 4
  }

  reset(x, face) {
    Object.assign(this, {
      x, y: FLOOR, vx: 0, vy: 0, kbv: 0, face, onGround: true, dropT: 0,
      act: 'idle', actT: 0, animT: 0, crouch: false, block: false,
      stunT: 0, slowT: 0, shieldT: 0, flash: 0, hitDone: false, special: null, fired: false, ex: false,
      wig: true, frozen: false, dashT: 0, hopT: 0, launched: false, koBounce: 0, spIdx: -1, climbing: false, jumping: false,
      jumpBuf: 0, atkBuf: null, coyote: 0, px: x, py: FLOOR,
      hitT: 0, blockStunT: 0, parryT: 0, parryLock: 0, invulnT: 0, armorT: 0, spCool: [0, 0],
      combo: 0, juggle: 0, lastTap: null, clock: 0, supp: false, suppUsed: false,
    })
  }

  get anim() {
    if (this.act === 'special') return this.special?.dash && this.dashT > 0 ? 'dash' : SPECIAL_ANIM[this.special?.type] || 'throw'
    if (this.stunT > 0 && this.act !== 'ko' && this.act !== 'hit') return 'stun'
    return this.act
  }

  hurtbox() {
    const H = this.H
    const h = this.act === 'ko' ? H * 0.2 : this.crouch || this.act === 'roll' ? H * 0.6 : H * 0.97
    const w = this.width
    return { x0: this.x - w, x1: this.x + w, y0: this.y - h, y1: this.y }
  }

  setAct(a) {
    if (this.act !== a) { this.act = a; this.actT = 0; this.animT = 0; this.hitDone = false }
  }

  startAttack(name, game) {
    this.setAct(name)
    // target combo: a heavy chained within 0.3 s of a light that hit skips most of its wind-up,
    // so light, light, heavy connects even with the hold-to-heavy input
    if ((name === 'hpunch' || name === 'hkick') && this.clock - (this.chainT ?? -9) < 0.3) { this.actT = CHAIN_SKIP; this.chainT = -9 }
    this.hitDone = false
    this.crouch = false
    this.block = false
    game?.sfx?.(name === 'hpunch' || name === 'hkick' ? 'whooshH' : 'whoosh', this)
  }

  update(dt, inp, game) {
    const opp = game.opponentOf(this)
    this.px = this.x; this.py = this.y // previous step, for render interpolation
    this.clock += dt
    this.animT += dt
    this.actT += dt
    this.flash = Math.max(0, this.flash - dt)
    this.stunT = Math.max(0, this.stunT - dt)
    this.slowT = Math.max(0, this.slowT - dt)
    this.shieldT = Math.max(0, this.shieldT - dt)
    this.dropT = Math.max(0, this.dropT - dt)
    this.parryT = Math.max(0, this.parryT - dt)
    this.parryLock = Math.max(0, this.parryLock - dt)
    this.invulnT = Math.max(0, this.invulnT - dt)
    this.armorT = Math.max(0, this.armorT - dt)
    this.blockStunT = Math.max(0, this.blockStunT - dt)
    this.spCool = this.spCool.map((c) => Math.max(0, c - dt))
    this.coyote = this.onGround ? COYOTE : Math.max(0, (this.coyote || 0) - dt)

    // ---- input buffering: presses made a moment too early still count
    const pr = inp.pressed || {}
    if (pr.jump) this.jumpBuf = BUFFER
    else this.jumpBuf = Math.max(0, (this.jumpBuf || 0) - dt)
    for (const k of BUFFERED) if (pr[k]) this.atkBuf = { k, t: BUFFER + 0.05 }
    if (this.atkBuf) { this.atkBuf.t -= dt; if (this.atkBuf.t <= 0) this.atkBuf = null }

    // ---- acts that end on a timer
    if (this.act === 'hit' && this.actT >= this.hitT && (this.onGround || !this.launched)) this.setAct('idle')
    if (this.act === 'parried' && this.actT >= PARRIED_STAGGER) this.setAct('idle')
    if (DASHES.has(this.act)) {
      const d = this.act === 'roll' ? ROLL : this.act === 'backdash' ? BACKDASH : FORWARD_DASH
      if (this.actT >= d.dur) this.setAct(this.onGround ? 'idle' : 'jump')
    }
    if (ATTACKS.has(this.act)) {
      const m = MOVES[this.act]
      if (!this.hitDone && this.actT >= m.on && this.actT <= m.off) {
        if (this.act === 'throw') this.throwCheck(m, opp, game)
        else this.meleeCheck(m, this.act, opp, game)
      }
      // cancels: a light cancels into anything once it hits (or after its active frames);
      // a heavy only into a special, EX or super, and only on hit (light, light, heavy target combos)
      const b = this.atkBuf
      const special = b && ['s1', 's2', 'ex1', 'ex2', 'super'].includes(b.k)
      const cancel = b && this.act !== 'throw' && (m.light ? this.actT >= (this.hitDone ? m.on + 0.02 : m.off + 0.03) : this.hitDone && special && this.actT >= m.off)
      if (this.actT >= m.dur || cancel) this.setAct(this.onGround ? 'idle' : 'jump')
    }
    if (this.act === 'special') this.updateSpecial(dt, opp, game)
    if (this.act === 'super') this.updateSuper(dt, opp, game)

    let move = 0
    const attacking = MELEE.has(this.act)
    // mobile: can walk and jump (also mid punch / kick). free: can also start new actions
    const mobile = !ROOTED.has(this.act) && this.stunT <= 0 && this.blockStunT <= 0 && !this.frozen && game.fighting
    const free = mobile && !attacking

    if (mobile) {
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0)
      this.block = !attacking && !!inp.block && this.onGround
      this.crouch = !attacking && !!inp.down && this.onGround && !this.block
      move = dir * WALK * this.prof.speed * (this.slowT > 0 ? 0.5 : 1) * (attacking ? 0.85 : 1)
      if (this.block || this.crouch) move = 0
      // walking at the opponent builds meter
      if (opp && move && Math.sign(move) === Math.sign(opp.x - this.x)) this.gain(METER.forwardPerSec * dt)

      // ---- jumping (Space): coyote time, jump buffer, short hop
      if (this.jumpBuf > 0 && !this.block && (this.onGround || this.coyote > 0)) {
        if (inp.down && this.onGround && this.y < FLOOR - 1 && !attacking) { this.dropT = 0.25; this.vy = 120 }
        else { this.vy = -JUMP_V; this.jumping = true }
        this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.crouch = false
      }
      if (pr.down && this.onGround && this.y < FLOOR - 1 && !inp.block && !attacking) { this.dropT = 0.25; this.onGround = false; this.vy = 120 }

      if (free) {
        // ---- defence: block pressed = parry window (S + block = roll); double-tap = dash
        if (pr.parry && this.onGround) {
          if (inp.down) this.startDash('roll', game)
          else if (this.parryLock <= 0) { this.parryT = PARRY_WINDOW; this.parryLock = PARRY_WINDOW + PARRY_LOCK }
        }
        if (pr.backdash && this.onGround) this.startDash('backdash', game) // the bot asks for it directly
        const tap = pr.tapLeft ? -1 : pr.tapRight ? 1 : 0
        if (tap) {
          if (this.lastTap && this.lastTap.dir === tap && this.clock - this.lastTap.t < DOUBLE_TAP && this.onGround) {
            this.startDash(opp && Math.sign(opp.x - this.x) === tap ? 'fdash' : 'backdash', game, tap)
            this.lastTap = null
          } else this.lastTap = { dir: tap, t: this.clock }
        }
      }
      if (free && !DASHES.has(this.act)) this.useBuffer(game)

      if (!LOCKED.has(this.act)) {
        const a = !this.onGround ? 'jump' : this.block ? 'block' : this.crouch ? 'crouch' : move ? 'walk' : 'idle'
        if (a !== this.act) this.setAct(a)
      }
      if (!attacking && this.onGround && opp && Math.abs(opp.x - this.x) > 8) this.face = opp.x > this.x ? 1 : -1
    } else {
      if (this.blockStunT > 0) { this.block = true; if (this.act !== 'block' && !ROOTED.has(this.act)) this.setAct('block') }
      else if (this.act !== 'block') this.block = false
      if (this.stunT > 0 || this.act === 'hit') this.crouch = false
    }
    // short hop: let go of Space early for a lower jump
    if (this.jumping && !inp.jump && this.vy < -JUMP_V * 0.42) this.vy = -JUMP_V * 0.42
    if (this.vy >= 0) this.jumping = false

    // walking backward plays the walk cycle in reverse
    if (this.act === 'walk' && move * this.face < 0) this.animT -= dt * 2

    // ---- physics
    if (this.act === 'special' && this.dashT > 0) {
      this.vx = this.face * (this.special.dashSpeed || 1100)
    } else if (DASHES.has(this.act)) {
      const d = this.act === 'roll' ? ROLL : this.act === 'backdash' ? BACKDASH : FORWARD_DASH
      const k = Math.max(0, 1 - this.actT / d.dur)
      this.vx = this.dashDir * d.speed * (this.act === 'roll' ? 1 : 0.35 + 0.65 * k)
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
    if (!this.onGround) {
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
    if (this.onGround && this.act !== 'hit') this.juggle = 0
  }

  gain(n) { this.energy = Math.min(METER_MAX, this.energy + n * (n > 0 ? activeMods.meter : 1)) }

  // spend the buffered press: super, EX, special, throw, normals
  useBuffer(game) {
    const b = this.atkBuf
    if (!b) return
    this.atkBuf = null
    const k = b.k
    if (k === 'super') {
      if (this.energy >= METER_MAX && this.onGround) this.startSuper(game)
      else game.notEnough?.(this, 'super')
    } else if (k === 'ex1' || k === 'ex2' || k === 's1' || k === 's2') {
      const i = k.endsWith('1') ? 0 : 1
      const ex = k.startsWith('ex') && this.energy >= BAR
      if (ex || this.spCool[i] <= 0) this.startSpecial(i, game, ex)
      else game.notEnough?.(this, 'cooldown')
    } else if (k === 'throw') {
      if (this.onGround) this.startAttack('throw', game)
    } else if (k === 'punch' || k === 'hpunch') this.startAttack(k, game)
    else if (k === 'kick' || k === 'hkick') this.startAttack(this.onGround ? k : 'airkick', game)
  }

  startDash(kind, game, tapDir = 0) {
    this.setAct(kind)
    this.dashDir = kind === 'roll' ? this.face : kind === 'backdash' ? -this.face : tapDir || this.face
    if (kind === 'roll') this.invulnT = ROLL.invuln
    if (kind === 'backdash') this.invulnT = BACKDASH.invuln
    this.block = false; this.crouch = false
    game?.sfx?.('dash', this)
  }

  land(prevY) {
    if (this.dropT > 0) return
    if (this.vy >= 0 && this.y >= FLOOR) {
      this.y = FLOOR
      // a KO'd body bounces once
      if (this.act === 'ko' && this.koBounce > 0 && this.vy > 300) { this.vy = -this.vy * 0.35; this.koBounce = 0; return }
      // ground bounce: a launched body coming down hard pops up once (another juggle chance)
      if (this.act === "hit" && this.launched && this.vy > 900 && !this.bounced) {
        this.vy = -520; this.bounced = true; this.groundBounce = 0.3
        return
      }
      this.bounced = false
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

  // combo bookkeeping on the attacker: is the opponent still reeling from our last hit?
  comboStep(opp) {
    const airborne = opp.y < FLOOR - 20 && !opp.onGround
    const reeling = opp.act === 'hit' || (airborne && opp.act !== 'jump')
    this.combo = reeling ? this.combo + 1 : 1
    if (!reeling) this.juggle = 0
    if (airborne && reeling) this.juggle++
    return { airborne, reeling }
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
      const { reeling } = this.comboStep(opp)
      if (reeling && this.juggle > JUGGLE_LIMIT) { this.combo = 1; return } // juggle limit: they fall out
      const dmg = m.dmg * this.prof.power * comboScale(this.combo) * (this.supp ? 1.1 : 1)
      game.reportHit(this, opp, dmg, name, false, { kb: m.push * this.face, hitstun: m.hitstun, launch: m.launch || 0 })
      if (this.combo >= 2) game.comboPopup?.(this, this.combo)
      if (m.light) this.chainT = this.clock
    }
  }

  // throws beat blocking, lose to any hit, can't grab someone in the air or reeling;
  // two throws at once = a tech, both bounce apart
  throwCheck(m, opp, game) {
    if (!opp || this.ctrl === 'remote' || !opp.onGround || opp.invulnT > 0 || ['hit', 'ko', 'parried'].includes(opp.act)) return
    const reach = m.reach * this.H
    const front = this.x + this.face * this.width * 0.5
    const x0 = this.face > 0 ? front - this.width : front - reach
    const box = { x0, x1: x0 + reach + this.width, y0: this.y - this.H * 0.9, y1: this.y - this.H * 0.2 }
    if (!game.boxHits(box, opp)) return
    this.hitDone = true
    if (opp.act === 'throw' && opp.actT <= MOVES.throw.off + 0.05) {
      this.kbv = -this.face * 700
      if (opp.ctrl !== 'remote') { opp.kbv = this.face * 700; opp.setAct('idle') }
      this.setAct('idle')
      game.tech?.(this, opp)
      return
    }
    this.combo = 1
    game.reportHit(this, opp, m.dmg * this.prof.power * (this.supp ? 1.1 : 1), 'throw', false,
      { kb: m.push * this.face, hitstun: m.hitstun, launch: m.launch, unblockable: 1 })
  }

  startSpecial(i, game, ex = false) {
    const base = this.prof.specials[i]
    const def = ex ? exDef(base) : base
    if (ex) { this.energy -= BAR; this.armorT = 0.35 }
    this.special = def
    this.ex = ex
    this.spIdx = i
    this.fired = false
    this.dashT = 0
    this.block = false
    this.crouch = false
    this.setAct('special')
    const anim = ANIMS[SPECIAL_ANIM[def.type]] || ANIMS.throw
    this.spCool[i] = (SPECIAL_COOLDOWN + Math.max(def.dur ?? anim.dur, anim.dur)) * activeMods.cool
    this.hopBack(def, game)
    game.onSpecialStart?.(this, i, ex)
  }

  startSuper(game) {
    this.energy = 0
    this.fired = false
    this.special = this.prof.specials[0]
    this.spIdx = 0
    this.block = false; this.crouch = false
    this.setAct('super')
    this.invulnT = SUPER.freeze + 0.1
    game.superStart?.(this)
  }

  updateSuper(dt, opp, game) {
    if (!this.fired && this.actT >= SUPER.fireT) {
      this.fired = true
      if (opp && this.ctrl !== 'remote' && Math.abs(opp.x - this.x) < SUPER.range && Math.abs(opp.y - this.y) < 320 && opp.invulnT <= 0) {
        this.face = opp.x > this.x ? 1 : -1
        game.reportHit(this, opp, SUPER.dmg * this.prof.power * (this.supp ? 1.1 : 1), 'super', true,
          { kb: SUPER.push * this.face, launch: SUPER.launch, hitstun: SUPER.hitstun })
      }
      game.superBlast?.(this, opp)
    }
    if (this.actT >= SUPER.dur) this.setAct(this.onGround ? 'idle' : 'jump')
  }

  // ranged special fired up close: hop back during the wind-up so it has room to fly.
  // back to a wall? shove the opponent out instead (only if we simulate them).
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
      opp.kbv = -away * (need - gap + 40) * 7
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
    if (ev.parried) return // the defender parried: no stun, no push (the game handles the rest)
    this.flash = 0.08
    const data = MOVES[ev.move]
    if (ev.blocked) {
      if (fx.kb) this.kbv += fx.kb * 1.33 // referee already scaled kb to 0.3: the victim slides 40%
      this.blockStunT = Math.max(this.blockStunT, (data?.blockstun ?? SPECIAL_BLOCKSTUN) / 60)
      return
    }
    if (this.act === 'ko') return
    // EX armour soaks one hit's stun (the damage still lands)
    if (this.armorT > 0 && ev.move !== 'throw') { this.armorT = 0; return }
    if (fx.kb) {
      this.kbv += fx.kb / Math.pow(this.mass, 0.7)
      // heavy special knockback launches
      if (ev.special && Math.abs(fx.kb) >= 480 && !fx.launch) fx.launch = Math.min(1000, 380 + Math.abs(fx.kb) * 0.6)
    }
    if (fx.launch) {
      this.vy = -fx.launch / Math.sqrt(this.mass)
      this.onGround = false; this.launched = true; this.jumping = false
    }
    if (fx.pull && attacker) {
      const dir = attacker.x > this.x ? 1 : -1
      this.kbv += dir * Math.min(900, Math.abs(attacker.x - this.x) * 2.2)
    }
    if (fx.stun) this.stunT = Math.max(this.stunT, fx.stun)
    if (fx.slow) this.slowT = Math.max(this.slowT, fx.slow)
    if (ev.move === 'drain') return
    if (this.act !== 'special' || this.special?.type !== 'dash') {
      this.setAct('hit')
      this.actT = 0 // a fresh hit restarts the stun, even mid-combo
      this.hitT = (fx.hitstun ?? data?.hitstun ?? SPECIAL_HITSTUN) / 60
      this.special = null
      this.dashT = 0
    }
    this.block = false
    this.crouch = false
    this.parryT = 0
  }

  // round lost: fly back and bounce once
  knockOut(fromX) {
    if (this.ctrl === 'remote') return
    const away = this.x >= fromX ? 1 : -1
    this.kbv = (away * 900) / this.mass
    this.vy = -700 / Math.sqrt(this.mass)
    this.onGround = false
    this.koBounce = 1
  }

  // network snapshot of this fighter
  snapshot() {
    return {
      t: 'st', x: Math.round(this.x), y: Math.round(this.y), vx: Math.round(this.vx + this.kbv), vy: Math.round(this.vy),
      f: this.face, a: this.act, at: +this.actT.toFixed(3), an: this.anim, c: this.crouch ? 1 : 0,
      bl: this.block ? 1 : 0, sh: this.shieldT > 0 ? 1 : 0, w: this.wig ? 1 : 0, s: this.stunT > 0 ? 1 : 0,
      sp: this.act === 'special' || this.act === 'super' ? this.spIdx : -1, d: this.dashT > 0 ? 1 : 0, e: Math.round(this.energy),
      pa: this.parryT > 0 ? 1 : 0, iv: this.invulnT > 0 ? 1 : 0, ex: this.ex ? 1 : 0,
    }
  }

  // remote puppet: snapshots go into a short buffer and are replayed ~90 ms behind real time,
  // interpolating between them (smooth even when packets arrive unevenly)
  applySnapshot(s, game) {
    const now = performance.now()
    this.snaps = this.snaps || []
    this.snaps.push({ t: now, x: s.x, y: s.y, vx: s.vx, vy: s.vy })
    if (this.snaps.length > 30) this.snaps.shift()
    if (this.x === undefined || Math.abs(this.x - s.x) > 600) { this.x = s.x; this.y = s.y; this.snaps = [this.snaps.at(-1)] }
    this.face = s.f
    if (s.a !== this.act) {
      if (MELEE.has(s.a)) game?.sfx?.(s.a === 'hpunch' || s.a === 'hkick' ? 'whooshH' : 'whoosh', this)
      this.act = s.a; this.animT = s.at
    }
    this.actT = s.at
    this.netAnim = s.an
    this.crouch = !!s.c; this.block = !!s.bl; this.shieldT = s.sh ? 0.2 : 0
    this.wig = !!s.w; this.stunT = s.s ? 0.2 : 0
    this.special = s.sp >= 0 ? this.prof.specials[s.sp] : null
    this.spIdx = s.sp
    this.dashT = s.d ? 0.1 : 0
    this.energy = s.e
    this.parryT = s.pa ? 0.05 : 0
    this.invulnT = s.iv ? 0.05 : 0
    this.ex = !!s.ex
    this.onGround = s.y >= FLOOR - 1 || PLATFORMS.some((p) => Math.abs(p.y - s.y) < 2)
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

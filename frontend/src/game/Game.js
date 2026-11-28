import { Application, Container, Graphics, Text } from 'pixi.js'
import { WORLD_W, WORLD_H, FLOOR, PLATFORMS } from './constants.js'
import { Fighter } from './fighter.js'
import { drawFighter } from './rig.js'
import { buildStage } from './stage.js'
import { updateEntity, drawEntity, fireSpecial } from './specials.js'
import { Bot } from './bot.js'
import { Input } from './input.js'
import { LocalReferee, NetReferee } from './referee.js'
import { loadSkin, SkinSprite } from './skins.js'

const STEP = 1 / 60

export class Game {
  // opts: { el, mode: 'bot'|'online', side, you:{name,prof}, opp:{name,prof}, net, botLevel, onEnd }
  constructor(opts) {
    this.opts = opts
    this.side = opts.mode === 'online' ? opts.side : 0
    this.input = new Input()
    this.entities = []
    this.fighting = false
    this.hitstop = 0
    this.shakeAmt = 0
    this.hud = {
      hp: [100, 100], energy: [0, 0], time: 60, round: 0, score: [0, 0], banner: null, bannerKey: 0,
      names: ['', ''], profs: ['', ''], toast: null,
    }
    this.hudVersion = 0
    this.destroyed = false
  }

  async init() {
    const { el, mode, you, opp } = this.opts
    const app = new Application()
    await app.init({ resizeTo: el, antialias: true, background: 0x000000, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true })
    if (this.destroyed) { app.destroy(true); return }
    this.app = app
    el.appendChild(app.canvas)

    this.world = new Container()
    app.stage.addChild(this.world)
    this.stage = buildStage()
    this.shadows = new Graphics()
    this.fg = [new Graphics(), new Graphics()]
    this.fxG = new Graphics()
    this.popLayer = new Container()
    this.world.addChild(this.stage.root, this.shadows, this.fg[0], this.fg[1], this.fxG, this.popLayer)

    const profs = [null, null]
    profs[this.side] = you.prof
    profs[1 - this.side] = opp.prof
    const ctrl = [null, null]
    ctrl[this.side] = 'local'
    ctrl[1 - this.side] = mode === 'online' ? 'remote' : 'bot'
    this.fighters = [new Fighter(0, profs[0], ctrl[0]), new Fighter(1, profs[1], ctrl[1])]
    this.me = this.fighters[this.side]
    this.them = this.fighters[1 - this.side]
    if (mode === 'bot') this.bot = new Bot(this.them, this.opts.botLevel ?? 0.5)
    this.hud.names[this.side] = you.name
    this.hud.names[1 - this.side] = opp.name
    this.hud.profs = [profs[0].id, profs[1].id]

    // optional sprite atlases
    this.skins = await Promise.all(this.fighters.map(async (f, i) => {
      const s = await loadSkin(f.prof.id)
      if (!s) return null
      const sk = new SkinSprite(s, f.prof)
      this.world.addChildAt(sk.sprite, this.world.getChildIndex(this.fg[i]))
      return sk
    }))

    const emit = (m) => this.onEvent(m)
    this.ref = mode === 'online' ? new NetReferee(this.opts.net, emit) : new LocalReferee(emit)
    this.input.attach()
    this.layout()
    this.onResize = () => this.layout()
    window.addEventListener('resize', this.onResize)
    this.acc = 0
    this.sendAcc = 0
    app.ticker.add((tk) => this.frame(Math.min(tk.deltaMS / 1000, 0.1)))
    this.ref.start()
  }

  layout() {
    if (!this.app) return
    const w = this.app.screen.width, h = this.app.screen.height
    // fit the arena width; crop the sky if the screen is very wide
    const s = Math.max(Math.min(w / WORLD_W, h / (WORLD_H * 0.78)), Math.min(w / WORLD_W, h / WORLD_H))
    this.scale = s
    this.world.scale.set(s)
    this.baseX = (w - WORLD_W * s) / 2
    this.baseY = h - WORLD_H * s
  }

  opponentOf(f) { return this.fighters[1 - f.side] }

  boxHits(box, target) {
    const hb = target.hurtbox()
    return box.x0 < hb.x1 && box.x1 > hb.x0 && box.y0 < hb.y1 && box.y1 > hb.y0
  }

  reportHit(attacker, target, dmg, move, special, fx = {}, proj = null) {
    if (!this.fighting) return
    // optimistic feedback
    this.spark(target.x - target.face * 8, target.y - target.H * 0.62, attacker.prof.accent)
    this.ref.hit({ from: attacker.side, target: target.side, dmg, move, special, fx, proj, mySide: this.side })
  }

  relaySpecial(f, idx, ids) {
    if (f.ctrl !== 'local' || this.opts.mode !== 'online') return
    this.ref.relay({ k: 'sp', i: idx, x: Math.round(f.x), y: Math.round(f.y), f: f.face, ids })
  }

  addEntity(e) { this.entities.push(e) }

  notEnough(f) {
    if (f.ctrl === 'local') this.toast('Not enough energy yet')
  }

  toast(text) {
    this.hud.toast = { text, key: Math.random() }
    this.hudVersion++
  }

  // ------------------------------------------------------------------ events
  onEvent(m) {
    const H = this.hud
    switch (m.t) {
      case 'round_start': {
        this.fighting = false
        H.round = m.round; H.hp = m.hp; H.score = m.score; H.time = m.time
        this.entities = []
        this.fighters[0].reset(480, 1)
        this.fighters[1].reset(1120, -1)
        this.fighters.forEach((f) => { f.tx = undefined })
        this.countdown = m.countdown
        this.banner(`Round ${m.round}`)
        setTimeout(() => { if (!this.destroyed) { this.fighting = true; this.banner('Fight!') } }, m.countdown * 1000)
        break
      }
      case 'tick': H.time = m.time; break
      case 'dmg': {
        H.hp = m.hp
        const tf = this.fighters[m.target]
        const att = this.fighters[m.from]
        if (m.proj) this.entities = this.entities.filter((e) => e.id !== m.proj)
        if (m.move !== 'drain') {
          if (tf.ctrl !== 'remote') tf.takeHit(m, att)
          else { tf.flash = 0.08 }
          if (att.ctrl !== 'remote' && m.target !== m.from) att.energy = Math.min(100, att.energy + (m.blocked ? 3 : 9))
          if (tf.ctrl !== 'remote') tf.energy = Math.min(100, tf.energy + 5)
          this.spark(tf.x, tf.y - tf.H * 0.6, m.blocked ? 0xffffff : att.prof.accent, m.blocked ? 6 : 12)
          if (m.blocked && m.amount === 0 && tf.shieldT > 0) this.popup(tf.x, tf.y - tf.H - 30, '|Γ| = 1', 0x3fd0ff)
          else if (m.blocked) this.popup(tf.x, tf.y - tf.H - 20, 'Blocked', 0xffffff)
          else this.popup(tf.x + (Math.random() - 0.5) * 40, tf.y - tf.H - 20, `-${Math.round(m.amount)}`, 0xffe53b)
          this.hitstop = m.blocked ? 0.03 : 0.06
          this.shake(m.amount > 12 ? 9 : 4)
          if (m.fx?.stun && !m.blocked && m.move === 'DISCO Notice') this.attachFx(tf, 'disco', m.fx.stun)
        } else if (Math.random() < 0.5) this.popup(tf.x, tf.y - tf.H - 10, '~', 0xc77dff)
        break
      }
      case 'round_end': {
        this.fighting = false
        H.score = m.score; H.hp = m.hp
        const w = m.winner
        this.fighters.forEach((f, i) => {
          if (w === -1) return
          if (i === w) { f.setAct('victory'); f.special = null; f.dashT = 0 } else { f.setAct('ko'); f.special = null; f.dashT = 0 }
        })
        this.banner(m.reason === 'time' ? (w === -1 ? 'Draw' : 'Time') : 'K.O.')
        this.shake(14)
        break
      }
      case 'match_end': {
        H.score = m.score
        const won = m.winner === this.side
        setTimeout(() => this.opts.onEnd?.({ won, score: m.score, side: this.side, reason: m.reason, names: H.names, profs: H.profs }), 900)
        break
      }
      case 'opp_left':
        this.banner('They left')
        break
      case 'opp_st':
        if (this.them.ctrl === 'remote') this.them.applySnapshot(m)
        break
      case 'opp_fx':
        if (m.k === 'sp') {
          const f = this.them
          const ox = f.x, oy = f.y, of = f.face
          f.x = m.x; f.y = m.y; f.face = m.f
          fireSpecial(this, f, f.prof.specials[m.i], m.i, { ids: m.ids })
          if (f.prof.specials[m.i].type === 'shield') f.shieldT = f.prof.specials[m.i].dur
          f.x = ox; f.y = oy; f.face = of
        }
        break
    }
    this.hudVersion++
  }

  banner(text) {
    this.hud.banner = text
    this.hud.bannerKey++
    this.hudVersion++
  }

  // ------------------------------------------------------------------ fx helpers
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a) }

  spark(x, y, color, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 200 + Math.random() * 500
      this.addEntity({ id: 'p' + Math.random(), kind: '_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150, ay: 1400, life: 0.35 + Math.random() * 0.2, t: 0, nohit: true, color, owner: -1 })
    }
  }

  popup(x, y, text, color = 0xffffff) {
    const t = new Text({ text, style: { fontFamily: 'Permanent Marker, cursive', fontSize: 40, fill: color, stroke: { color: 0x000000, width: 7 } } })
    t.anchor.set(0.5)
    t.x = x; t.y = y
    t.life = 0.9
    this.popLayer.addChild(t)
  }

  attachFx(f, kind, dur) {
    this.addEntity({ id: 'a' + Math.random(), kind: '_' + kind, follow: f.side, x: f.x, y: f.y, vx: 0, vy: 0, t: 0, life: dur, nohit: true, owner: -1 })
    if (kind === 'disco') this.popup(f.x, f.y - f.H - 50, 'DISCO!', 0xff7af5)
  }

  // ------------------------------------------------------------------ loop
  frame(dt) {
    if (this.destroyed) return
    if (this.hitstop > 0) { this.hitstop -= dt; this.draw(0); return }
    this.acc += dt
    while (this.acc >= STEP) {
      this.acc -= STEP
      this.step(STEP)
    }
    this.draw(dt)
    // network state at 20 Hz
    if (this.opts.mode === 'online') {
      this.sendAcc += dt
      if (this.sendAcc >= 0.05) { this.sendAcc = 0; this.ref.sendState(this.me.snapshot()) }
    }
    const e = this.hud.energy
    const ne = [Math.floor(this.fighters[0].energy), Math.floor(this.fighters[1].energy)]
    if (ne[0] !== e[0] || ne[1] !== e[1]) { this.hud.energy = ne; this.hudVersion++ }
  }

  step(dt) {
    const myIn = this.input.read()
    this.me.update(dt, myIn, this)
    if (this.them.ctrl === 'bot') this.them.update(dt, this.bot.read(dt, this), this)
    else this.them.updatePuppet(dt)
    for (const e of this.entities) {
      if (e.kind === '_spark') { e.t += dt; e.vy += e.ay * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.t > e.life) e.dead = true; continue }
      if (e.kind && e.kind[0] === '_') { e.t += dt; if (e.t > e.life) e.dead = true; continue }
      updateEntity(e, dt, this)
    }
    this.entities = this.entities.filter((e) => !e.dead)
    if (this.ref.update) this.ref.update(dt, this.fighters)
  }

  draw(dt) {
    // camera
    const mid = (this.fighters[0].x + this.fighters[1].x) / 2
    this.stage.parallax((mid - WORLD_W / 2) / (WORLD_W / 2))
    this.shakeAmt *= Math.exp(-dt * 10)
    const sx = (Math.random() - 0.5) * this.shakeAmt * this.scale
    const sy = (Math.random() - 0.5) * this.shakeAmt * this.scale
    this.world.x = this.baseX + sx
    this.world.y = this.baseY + sy

    // shadows
    const sh = this.shadows
    sh.clear()
    for (const f of this.fighters) {
      const ground = groundBelow(f)
      const k = Math.max(0.3, 1 - (ground - f.y) / 400)
      sh.ellipse(f.x, ground + 2, f.H * 0.22 * k, 9 * k).fill({ color: 0x000000, alpha: 0.5 })
    }

    this.fighters.forEach((f, i) => {
      const g = this.fg[i]
      g.clear()
      const anim = f.ctrl === 'remote' ? f.netAnim || f.anim : f.anim
      const time = f.animT
      // dash trail
      if (f.dashT > 0) {
        for (let k = 1; k <= 3; k++) {
          drawFighter(g, { x: f.x - f.face * k * 34, y: f.y, face: f.face, H: f.H, prof: { ...f.prof, accent: f.prof.accent }, anim, time, wig: f.wig })
        }
        g.alpha = 1
        drawProp(g, f)
      }
      if (this.skins[i]) {
        this.skins[i].update(f, anim, time)
      } else {
        drawFighter(g, { x: f.x, y: f.y, face: f.face, H: f.H, prof: f.prof, anim, time, flash: f.flash, wig: f.wig })
      }
      if (f.stunT > 0 && f.act !== 'ko') {
        const t = performance.now() / 300
        for (let k = 0; k < 3; k++) {
          const a = t + (k * Math.PI * 2) / 3
          g.circle(f.x + Math.cos(a) * 34, f.y - f.H - 12 + Math.sin(a) * 9, 6).fill(0xffe53b)
        }
      }
      if (f.slowT > 0) g.ellipse(f.x, f.y - 6, f.H * 0.2, 10).fill({ color: 0xff8a1f, alpha: 0.6 })
    })

    // effects
    const g = this.fxG
    g.clear()
    for (const e of this.entities) {
      if (e.kind === '_spark') {
        const k = 1 - e.t / e.life
        g.rect(e.x - 4, e.y - 4, 8 * k + 2, 8 * k + 2).fill({ color: e.color, alpha: k })
      } else if (e.kind === '_disco') {
        const f = this.fighters[e.follow]
        const x = f.x, y = f.y - f.H - 70
        g.moveTo(x, y - 60).lineTo(x, y - 22).stroke({ width: 2, color: 0xffffff })
        g.circle(x, y, 22).fill(0xd8d8f0)
        const t = e.t * 6
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
          const on = (i + j + Math.floor(t)) % 2
          g.rect(x - 16 + i * 7, y - 10 + j * 7, 5, 5).fill(on ? 0xff7af5 : 0x7af5ff)
        }
        for (let i = 0; i < 6; i++) {
          const a = t * 0.5 + i
          g.moveTo(x, y).lineTo(x + Math.cos(a) * 220, y + Math.abs(Math.sin(a)) * 260).stroke({ width: 3, color: i % 2 ? 0xff7af5 : 0x7af5ff, alpha: 0.35 })
        }
      } else drawEntity(g, e)
    }
    // popups
    for (const t of [...this.popLayer.children]) {
      t.life -= dt
      t.y -= dt * 70
      t.alpha = Math.min(1, t.life * 2.5)
      if (t.life <= 0) t.destroy()
    }
  }

  leave() {
    this.ref.leave()
  }

  destroy() {
    this.destroyed = true
    this.input.detach()
    window.removeEventListener('resize', this.onResize)
    this.ref?.dispose?.()
    if (this.app) { this.app.destroy(true, { children: true }); this.app = null }
  }
}

function groundBelow(f) {
  let g = FLOOR
  for (const p of PLATFORMS) if (f.x >= p.x0 && f.x <= p.x1 && f.y <= p.y + 1) g = Math.min(g, p.y)
  return g
}

// big props for dash specials: Brijesh's bicycle, Sparsh's GPU
function drawProp(g, f) {
  const x = f.x, y = f.y, s = f.face, c = f.prof.accent
  if (f.prof.id === 'brijesh') {
    for (const dx of [-55, 60]) g.circle(x + s * dx, y - 32, 32).stroke({ width: 6, color: 0x000000 }).circle(x + s * dx, y - 32, 32).stroke({ width: 2, color: c })
    g.moveTo(x - s * 55, y - 32).lineTo(x, y - 75).lineTo(x + s * 60, y - 32).lineTo(x + s * 35, y - 95).stroke({ width: 6, color: 0x000000 })
  } else {
    g.rect(x + (s > 0 ? 20 : -120), y - f.H * 0.72, 100, 40).fill(0x0b1f19).stroke({ width: 3, color: c })
    for (const dx of [35, 75]) g.circle(x + s * (dx + 20) + (s > 0 ? 0 : 0), y - f.H * 0.72 + 20, 14).stroke({ width: 3, color: c })
  }
}

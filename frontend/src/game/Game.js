import { Application, Container, Graphics, Text, RenderTexture, Sprite } from 'pixi.js'
import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, FLOOR, PLATFORMS, SPAWN, WALL_L, WALL_R, overPlatform, setStage, STAGES, spawnAt } from './constants.js'
import { Hazards } from './hazards.js'
import { Fighter, MOVES, MELEE } from './fighter.js'
import { METER, METER_MAX, SUPERS, SUPER, BAR } from './moves.js'
import { exDef } from './specials.js'
import { sfx, startAudio } from './audio.js'
import { startMusic, stopMusic, setIntensity, crowd, gasp } from './music.js'
import { drawFighter } from './rig.js'
import { buildStage } from './stage.js'
import { updateEntity, drawEntity, fireSpecial } from './specials.js'
import { Bot } from './bot.js'
import { QUOTES } from '../profs.js'
import { Tutor } from './tutorial.js'
import { Trainer } from './training.js'
import { ClipRecorder } from './clip.js'
import { settings } from '../settings.js'
import { setMods, todayEvent } from './events.js'
const TUG_TILE = 3840, TUG_GOAL = 2 * 3840
import { Input, KEYMAPS } from './input.js'
import { LocalReferee, NetReferee } from './referee.js'
import { loadSkin, SkinSprite } from './skins.js'
import { loadWeapons, syncWeaponSprite, dropWeaponSprite } from './weapons.js'

const STEP = 1 / 60

export class Game {
  // opts: { el, mode: 'bot'|'online', side, you:{name,prof}, opp:{name,prof}, net, botLevel, onEnd }
  constructor(opts) {
    this.opts = opts
    this.side = opts.mode === 'online' ? opts.side : 0
    this.spectate = opts.mode === 'spectate' // watching someone else's online fight: both fighters are puppets
    // the stage: picked in the lobby (offline) or by the server (online); hazards are offline only
    this.stageDef = setStage(opts.stage || 'campus')
    this.hazards = this.stageDef.twist && ['bot', 'local'].includes(opts.mode) && !opts.tutorial && !opts.training ? new Hazards(this, this.stageDef.twist) : null
    // today's event changes the rules offline only (not ranked online, tutorial or training)
    this.event = ['bot', 'local'].includes(opts.mode) && !opts.tutorial && !opts.training && opts.event !== false ? todayEvent() : null
    setMods(this.event?.mods)
    // local versus: two players on one keyboard (and gamepads 1 and 2); otherwise one player, any pad
    this.local = opts.mode === 'local'
    this.input = this.local ? new Input(KEYMAPS.p1, 0) : new Input(KEYMAPS.solo, 0)
    if (this.local) this.input2 = new Input(KEYMAPS.p2, 1)
    this.entities = []
    this.fighting = false
    this.hitstop = 0
    this.shakeAmt = 0
    this.hud = {
      hp: [100, 100], energy: [0, 0], time: 60, round: 0, score: [0, 0], banner: null, bannerKey: 0,
      names: ['', ''], profs: ['', ''], toast: null, loading: true,
    }
    if (this.event) this.hud.event = { name: this.event.name, desc: this.event.desc }
    this.cam = null
    // the controls card can hold the first round until the player has read it
    this.gate = new Promise((r) => { this.openGate = r })
    this.hudVersion = 0
    this.destroyed = false
  }

  async init() {
    const { el, mode, you, opp } = this.opts
    const app = new Application()
    await app.init({ resizeTo: el, antialias: false, background: 0x000000, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true })
    if (this.destroyed) { app.destroy(true); return }
    this.app = app
    el.appendChild(app.canvas)
    // rolling K.O. clip recorder (not in the tutorial or training room)
    if (!this.opts.tutorial && !this.opts.training) {
      try { this.clipper = new ClipRecorder(app.canvas); this.clipper.start() } catch { this.clipper = null }
    }

    this.world = new Container()
    this.stage = await buildStage()
    if (this.destroyed) return
    // effects render into a low-res texture (one texel = one 3 px stage pixel) and are scaled up with
    // nearest-neighbour, so whips, bolts, lasers and sparks snap to the same pixel grid as the art
    this.fxRoot = new Container()
    this.fxTex = RenderTexture.create({ width: 8, height: 8, resolution: 1, scaleMode: 'nearest', antialias: false })
    this.fxSprite = new Sprite(this.fxTex)
    this.over = new Container() // popups, above the effects, same transform as the world
    this.edgeG = new Graphics() // arrow pointing at an opponent who ran off screen
    app.stage.addChild(this.stage.back, this.world, this.fxSprite, this.over, this.stage.fore, this.edgeG)
    this.shadows = new Graphics()
    // free-for-all: players 3 and 4 (gamepads 3 and 4 if connected, bots otherwise)
    this.extra = mode === 'local' ? (this.opts.extra || []) : []
    this.n = 2 + this.extra.length
    this.fg = Array.from({ length: this.n }, () => new Graphics())
    this.fxG = new Graphics()
    this.wpLayer = new Container()
    this.popLayer = new Container()
    this.world.addChild(this.stage.play, this.shadows, ...this.fg, this.stage.front, this.stage.air)
    this.fxRoot.addChild(this.fxG, this.wpLayer)
    this.over.addChild(this.popLayer)

    const profs = [null, null]
    profs[this.side] = you.prof
    profs[1 - this.side] = opp.prof
    const ctrl = [null, null]
    ctrl[this.side] = 'local'
    ctrl[1 - this.side] = mode === 'online' ? 'remote' : mode === 'local' ? 'local' : 'bot'
    if (this.spectate) { ctrl[0] = 'remote'; ctrl[1] = 'remote' }
    this.fighters = [new Fighter(0, profs[0], ctrl[0]), new Fighter(1, profs[1], ctrl[1])]
    this.extra.forEach((e, k) => {
      const i = 2 + k
      const pad = navigator.getGamepads?.()[i]
      const f = new Fighter(i, e.prof, pad?.connected ? 'local' : 'bot')
      f.reset(spawnAt(i, this.n), i % 2 === 0 ? 1 : -1)
      f.input = f.ctrl === 'local' ? new Input({}, i) : null
      f.bot = f.ctrl === 'bot' ? new Bot(f, e.level ?? 0.5) : null
      this.fighters.push(f)
    })
    if (this.n > 2) { this.fighters[0].reset(spawnAt(0, this.n), 1); this.fighters[1].reset(spawnAt(1, this.n), -1) }
    // sliding arena: soft walls ~1.5 screens apart that follow the fighters (Tug of War has none)
    // Tug of War: no walls; run through to the far end (P1 goes right, P2 left), a K.O. sends you back a tile
    this.tug = !!this.opts.tug
    if (this.tug) { this.opts.arena = false; this.tugMid = (SPAWN[0] + SPAWN[1]) / 2 }
    this.arena = this.opts.arena === false ? null : { c: (SPAWN[0] + SPAWN[1]) / 2, half: 1150 }
    this.fighters.forEach((f) => { f.arena = this.arena })
    startAudio()
    startMusic({ library: 'menu', mess: 'canteen', ecelab: 'lab', cricket: 'campus', convocation: 'menu', thomso: 'canteen' }[this.stageDef.id] || 'campus')
    this.me = this.fighters[this.side]
    this.them = this.fighters[1 - this.side]
    if (mode === 'bot') this.bot = new Bot(this.them, this.opts.botLevel ?? 0.5)
    this.hud.names[this.side] = you.name
    this.hud.names[1 - this.side] = opp.name
    this.hud.profs = [profs[0].id, profs[1].id]
    this.extra.forEach((e, k) => { this.hud.names[2 + k] = this.fighters[2 + k].ctrl === 'bot' ? `${e.name} (bot)` : e.name; this.hud.profs[2 + k] = e.prof.id })
    if (this.n > 2) { this.hud.hp = Array(this.n).fill(100); this.hud.energy = Array(this.n).fill(0); this.hud.score = Array(this.n).fill(0) }

    // sprite atlases (fighters) and ability sheets
    await loadWeapons([...new Set(this.fighters.map((f) => f.prof.id))])
    this.skins = await Promise.all(this.fighters.map(async (f, i) => {
      const s = await loadSkin(f.prof.id)
      if (!s) return null
      const sk = new SkinSprite(s, f.prof, (i === this.side ? this.opts.you : this.opts.opp)?.look?.palette)
      this.world.addChildAt(sk.sprite, this.world.getChildIndex(this.fg[i]))
      return sk
    }))

    const emit = (m) => this.onEvent(m)
    this.ref = mode === 'online' || this.spectate ? new NetReferee(this.opts.net, emit, this.spectate) : new LocalReferee(emit, { endless: !!(this.opts.tutorial || this.opts.training), tug: this.tug ? { progress: () => this.tugProgress() } : null, players: this.n })
    this.stats = this.fighters.map(() => ({ dmg: 0, hits: 0, blocked: 0, combo: 0, parries: 0, throws: 0, specials: 0, supers: 0, heavies: 0 }))
    if (this.opts.tutorial) this.tutor = new Tutor(this, !!this.opts.touch)
    if (this.opts.training) { this.trainer = new Trainer(this); this.dbg = new Graphics(); this.over.addChild(this.dbg) }
    this.input.attach()
    this.input2?.attach()
    this.layout()
    this.onResize = () => this.layout()
    window.addEventListener('resize', this.onResize)

    this.acc = 0
    this.sendAcc = 0
    if (this.destroyed) return
    this.hud.loading = false
    this.hudVersion++
    app.ticker.add((tk) => this.frame(Math.min(tk.deltaMS / 1000, 0.1)))
    await this.gate
    if (!this.destroyed) this.ref.start()
  }

  // called by the UI once the controls card is dismissed (or right away on touch screens)
  begin() { this.openGate() }

  layout() {
    if (!this.app) return
    const w = this.app.screen.width, h = this.app.screen.height
    // the 1920x1080 camera view covers the screen (crops a little on very wide or tall screens)
    this.s0 = Math.max(w / VIEW_W, h / VIEW_H)
    this.viewW = w / this.s0
    this.viewH = h / this.s0
    // the campus is endless sideways, so only the height limits how far the camera zooms out
    this.zoomMin = Math.max(0.5, this.viewH / WORLD_H)
  }

  // camera: a tight, low framing like a classic 2D action game. At fighting distance the view is
  // ~1.25x zoomed with the fighters' feet ~78% down the screen, so tall buildings run off the top.
  // It zooms out when the fighters split up or climb, and pushes in a little more when they're close.
  updateCamera(dt, snap) {
    const [a, b] = this.extremes()
    for (const f of this.fighters) {
      if (f.anchorY === undefined || f.onGround || f.climbing || f.y > f.anchorY || f.y < f.anchorY - 420) f.anchorY = f.y
    }
    const dist = Math.abs(a.x - b.x)
    const needW = dist + 700
    const needH = Math.abs(a.anchorY - b.anchorY) + Math.max(a.H, b.H) + 420
    const close = 1.25 + 0.1 * Math.max(0, Math.min(1, (900 - dist) / 500))
    const zoom = Math.max(this.zoomMin, Math.min(close, this.viewW / needW, this.viewH / needH))
    const VW = this.viewW / zoom, VH = this.viewH / zoom
    // centre between the fighters, but never lose your own fighter when they run far apart
    const me = this.me
    // (local versus frames both players fairly: no bias to player 1)
    let cx = this.local ? (a.x + b.x) / 2 : Math.max(me.x - VW * 0.36, Math.min(me.x + VW * 0.36, (a.x + b.x) / 2))
    const feet = Math.max(a.anchorY, b.anchorY)
    const top = Math.min(a.anchorY - a.H, b.anchorY - b.H)
    const t = {
      x: cx - VW / 2,
      y: Math.max(0, Math.min(WORLD_H - VH, Math.min(feet - VH * 0.78, top - VH * 0.12))),
      zoom,
    }
    // K.O.: push in on the loser
    if (this.koFocus) {
      const L = this.koFocus
      t.zoom = Math.min(1.7, Math.max(zoom, close * 1.3))
      const VW3 = this.viewW / t.zoom, VH3 = this.viewH / t.zoom
      t.x = L.x - VW3 / 2
      t.y = Math.max(0, Math.min(WORLD_H - VH3, L.y - VH3 * 0.7))
    }
    if (!this.cam || snap) this.cam = t
    else {
      const k = 1 - Math.exp(-dt * 4.5)
      this.cam.zoom += (t.zoom - this.cam.zoom) * k
      const VW2 = this.viewW / this.cam.zoom, VH2 = this.viewH / this.cam.zoom
      this.cam.x += (t.x - this.cam.x) * k
      this.cam.y += (t.y - this.cam.y) * k
      this.cam.y = Math.max(0, Math.min(WORLD_H - VH2, this.cam.y))
    }
    return this.cam
  }

  // the opponent: the other fighter, or in a free-for-all the nearest one still standing
  opponentOf(f) {
    if (this.fighters.length === 2) return this.fighters[1 - f.side]
    let best = null, bd = Infinity
    for (const o of this.fighters) {
      if (o === f || o.act === 'ko') continue
      const d = Math.abs(o.x - f.x) + Math.abs(o.y - f.y) * 0.5
      if (d < bd) { bd = d; best = o }
    }
    return best || this.fighters.find((o) => o !== f)
  }
  // the two fighters at either end (camera and arena framing)
  extremes() {
    if (this.fighters.length === 2) return this.fighters
    const live = this.fighters.filter((f) => f.act !== 'ko')
    const L = live.length ? live : this.fighters
    return [L.reduce((a, b) => (b.x < a.x ? b : a)), L.reduce((a, b) => (b.x > a.x ? b : a))]
  }

  boxHits(box, target) {
    if (target.invulnT > 0) return false
    const hb = target.hurtbox()
    return box.x0 < hb.x1 && box.x1 > hb.x0 && box.y0 < hb.y1 && box.y1 > hb.y0
  }

  reportHit(attacker, target, dmg, move, special, fx = {}, proj = null) {
    if (!this.fighting || target.invulnT > 0) return
    // optimistic feedback
    this.spark(target.x - target.face * 8, target.y - target.H * 0.62, attacker.prof.accent)
    this.ref.hit({ from: attacker.side, target: target.side, dmg, move, special, fx, proj, mySide: this.side })
  }

  relaySpecial(f, idx, ids) {
    if (f.ctrl !== 'local' || this.opts.mode !== 'online') return
    this.ref.relay({ k: 'sp', i: idx, x: Math.round(f.x), y: Math.round(f.y), f: f.face, ids, ex: f.ex ? 1 : 0 })
  }

  addEntity(e) { this.entities.push(e) }

  notEnough(f, why) {
    if (f.ctrl === 'local') this.toast(why === 'super' ? 'Final Exam needs 3 full bars' : 'That special is recharging')
  }

  sfx(name, f) {
    // pan by where it happens on screen
    let pan = 0
    if (f && this.cam && this.app) pan = Math.max(-1, Math.min(1, ((f.x - this.cam.x) / (this.viewW / this.cam.zoom)) * 2 - 1)) * 0.6
    sfx(name, { pan })
  }

  comboPopup(f, n) {
    const t = this.popup(f.x + f.face * f.H * 0.5, f.y - f.H - 70, `${n} HITS`, 0xffb627)
    if (t) t.scale.set(0.75 + Math.min(0.5, n * 0.06))
    if (n >= 4) crowd(Math.min(1, 0.3 + n * 0.1)) // the crowd cheers a long string
  }

  tech(a, b) {
    this.popup((a.x + b.x) / 2, a.y - a.H - 40, 'TECH!', 0xffffff)
    this.spark((a.x + b.x) / 2, a.y - a.H * 0.6, 0xffffff, 8)
    this.sfx('tech', a)
    this.hitstop = 0.08
  }

  // Final Exam: freeze the world, show the cut-in, then the blast lands at SUPER.fireT
  superStart(f) {
    this.cinematic = SUPER.freeze
    this.hud.cutin = { prof: f.prof.id, name: SUPERS[f.prof.id] || 'Final Exam', side: f.side, key: Math.random() }
    this.hudVersion++
    this.sfx('superStart', f)
    this.camKick = 0.08
    if (f.ctrl === 'local' && this.opts.mode === 'online') this.ref.relay({ k: 'super' })
    setTimeout(() => { if (!this.destroyed) { this.hud.cutin = null; this.hudVersion++ } }, 1400)
  }

  superBlast(f, opp) {
    const x = opp && Math.abs(opp.x - f.x) < SUPER.range ? opp.x : f.x + f.face * 500
    const y = (opp ? opp.y : f.y) - f.H * 0.55
    this.addEntity({ id: 'f' + Math.random(), kind: '_flash', x, y, vx: 0, vy: 0, t: 0, life: 0.35, nohit: true, owner: -1, color: f.prof.accent, size: 220 })
    for (let i = 0; i < 4; i++) this.spark(x + (Math.random() - 0.5) * 200, y + (Math.random() - 0.5) * 160, f.prof.accent, 14)
    this.shake(18)
    this.camKick = 0.1
    this.flashScreen = 0.25
    this.sfx('superHit', f)
    crowd(0.9)
  }

  // the comeback: once a round, under 25% HP, +10% damage and half a bar
  checkComeback(f) {
    const hp = this.hud.hp[f.side]
    if (f.ctrl === 'remote' || f.suppUsed || hp > 25 || hp <= 0) return
    f.suppUsed = true
    f.supp = true
    f.gain(BAR / 2)
    this.popup(f.x, f.y - f.H - 60, 'SUPPLEMENTARY!', 0xa84b30)
    this.sfx('comeback', f)
    crowd(0.6)
  }

  // Tug of War: how far each player has pushed toward their goal, 0..1
  tugProgress() {
    const [a, b] = this.fighters
    return [Math.max(0, (a.x - this.tugMid) / TUG_GOAL), Math.max(0, (this.tugMid - b.x) / TUG_GOAL)]
  }
  // in Tug of War the bot runs for its goal (left) whenever you're not in its face
  tugBot(inp) {
    if (!this.tug) return inp
    const f = this.them, o = this.me
    if (Math.abs(o.x - f.x) > 650 || o.x > f.x + 40) return { ...inp, left: true, right: false, block: false }
    return inp
  }
  tugStep() {
    if (!this.fighting) return
    const p = this.tugProgress()
    const H = this.hud
    const q = [Math.min(1, p[0]), Math.min(1, p[1])]
    if (!H.tug || Math.abs(H.tug[0] - q[0]) > 0.005 || Math.abs(H.tug[1] - q[1]) > 0.005) { H.tug = q; this.hudVersion++ }
    if (p[0] >= 1) this.ref.goal(0)
    else if (p[1] >= 1) this.ref.goal(1)
  }

  // report-card stats (both sides), from the referee's damage events
  track(m) {
    if (m.move === 'drain' || m.target === m.from) return
    const a = this.stats[m.from], d = this.stats[m.target]
    if (!a || !d) return
    if (m.parried) { d.parries++; return }
    if (m.blocked) { d.blocked++; return }
    a.dmg += m.amount || 0
    a.hits++
    if (m.move === 'throw') a.throws++
    else if (m.move === 'super') a.supers++
    else if (m.move === 'hpunch' || m.move === 'hkick') a.heavies++
    else if (!(m.move in MOVES)) a.specials++
    const att = this.fighters[m.from]
    a.combo = Math.max(a.combo, att?.ctrl !== 'remote' ? att?.combo || 1 : 1)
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
        H.round = m.round; H.hp = m.hp; H.score = m.score; H.time = this.tutor || this.trainer ? '∞' : m.time
        this.entities.forEach(dropWeaponSprite)
        this.entities = []
        this.fighters.forEach((f, i) => f.reset(spawnAt(i, this.n), i % 2 === 0 ? 1 : -1))
        if (this.arena) this.arena.c = (SPAWN[0] + SPAWN[1]) / 2
        this.sfx('round')
        this.cam = null
        this.fighters.forEach((f) => { f.tx = undefined })
        this.countdown = m.countdown
        this.koFocus = null; this.slowmo = 0
        if (H.quote) H.quote = null
        this.banner(`Round ${m.round}`)
        setTimeout(() => { if (!this.destroyed) { this.fighting = true; this.banner('Fight!') } }, m.countdown * 1000)
        break
      }
      case 'tick': H.time = m.time; break
      case 'dmg': {
        H.hp = m.hp
        this.tutor?.hit(m)
        this.trainer?.hit(m)
        this.track(m)
        const tf = this.fighters[m.target]
        const att = this.fighters[m.from]
        // free-for-all: a fighter at 0 HP is out for the rest of the round
        if (this.n > 2 && m.hp[m.target] <= 0 && tf.act !== 'ko') { tf.setAct('ko'); tf.knockOut(att.x); this.lastKO = tf; this.popup(tf.x, tf.y - tf.H - 40, 'OUT!', 0xff5a4e) }
        if (m.proj) this.entities = this.entities.filter((e) => { if (e.id !== m.proj) return true; dropWeaponSprite(e); return false })
        if (m.move !== 'drain' && m.parried) {
          gasp()
          // parry: the defender takes nothing and gains meter, the attacker staggers
          if (tf.ctrl !== 'remote') tf.gain(METER.parry)
          if (att.ctrl !== 'remote') { att.setAct('parried'); att.special = null; att.dashT = 0; att.kbv = -Math.sign(tf.x - att.x) * 300 }
          tf.flash = 0.12
          this.addEntity({ id: 'f' + Math.random(), kind: '_flash', x: (tf.x + att.x) / 2, y: tf.y - tf.H * 0.6, vx: 0, vy: 0, t: 0, life: 0.2, nohit: true, owner: -1, color: 0xffffff, size: 90 })
          this.popup(tf.x, tf.y - tf.H - 30, 'PARRY!', 0x9fe8ff)
          this.hitstop = 0.14
          this.camKick = 0.03
          this.sfx('parry', tf)
        } else if (m.move !== 'drain') {
          if (tf.ctrl !== 'remote') tf.takeHit(m, att)
          else { tf.flash = 0.08 }
          if (att.ctrl !== 'remote' && m.target !== m.from) {
            att.gain(m.blocked ? METER.blockedHit : METER.hit)
            this.attackerPushback(att, tf, m)
          }
          if (tf.ctrl !== 'remote') tf.gain(m.blocked ? METER.blockHit : METER.takeHit)
          this.spark(tf.x, tf.y - tf.H * 0.6, m.blocked ? 0xffffff : att.prof.accent, m.blocked ? 6 : 12)
          if (m.blocked && m.amount === 0 && tf.shieldT > 0) this.popup(tf.x, tf.y - tf.H - 30, '|Γ| = 1', 0x3fd0ff)
          else if (m.blocked) this.popup(tf.x, tf.y - tf.H - 20, 'Blocked', 0xffffff)
          else this.popup(tf.x + (Math.random() - 0.5) * 40, tf.y - tf.H - 20, `-${Math.round(m.amount)}`, 0xffe53b)
          if (m.move === 'throw' && !m.blocked) this.popup(tf.x, tf.y - tf.H - 60, 'VIVA!', 0xffb627)
          // hitstop and camera punch scale with the damage
          const heavy = Math.min(1, (m.amount || 0) / 20)
          this.hitstop = m.blocked ? 0.04 : 0.05 + 0.09 * heavy
          this.hitTarget = tf
          this.camKick = Math.max(this.camKick || 0, m.blocked ? 0.01 : 0.015 + 0.035 * heavy)
          this.shake(m.blocked ? 3 : 4 + 6 * heavy)
          this.sfx(m.blocked ? 'block' : m.move === 'throw' ? 'throw' : heavy > 0.55 || m.move === 'hpunch' || m.move === 'hkick' ? 'hitH' : 'hitL', tf)
          if (m.fx?.stun && !m.blocked && m.move === 'DISCO Notice') this.attachFx(tf, 'disco', m.fx.stun)
          this.checkComeback(tf)
          if (!m.blocked && (heavy > 0.6 || m.move === 'throw')) crowd(0.35)
        } else if (Math.random() < 0.5) this.popup(tf.x, tf.y - tf.H - 10, '~', 0xc77dff)
        break
      }
      case 'round_end': {
        this.fighting = false
        H.score = m.score; H.hp = m.hp
        const w = m.winner
        this.fighters.forEach((f, i) => {
          if (w === -1) return
          if (i === w) { f.setAct('victory'); f.special = null; f.dashT = 0 } else { f.setAct('ko'); f.special = null; f.dashT = 0; if (m.reason === 'ko') f.knockOut(this.fighters[w].x) }
        })
        if (m.reason === 'goal') {
          this.banner('GOAL!')
          crowd(1)
        } else if (m.reason !== 'time' && w !== -1) {
          // the final hit: slow motion, the camera pushes in on the loser, a red FAIL stamp, then the quote
          this.slowmo = 1.2
          crowd(1)
          this.koFocus = this.n > 2 ? this.lastKO || this.fighters[(w + 1) % this.n] : this.fighters[1 - w]
          this.banner('FAIL', 'stamp')
          this.flashScreen = 0.12
          const winner = this.fighters[w]
          const look = (w === this.side ? this.opts.you : this.opts.opp)?.look
          const all = QUOTES[winner.prof.id] || []
          const lines = look?.quote != null && all[look.quote] ? [all[look.quote]] : all
          setTimeout(() => {
            if (this.destroyed || !lines.length) return
            H.quote = { name: winner.prof.name, css: winner.prof.css, text: lines[Math.floor(Math.random() * lines.length)] }
            this.hudVersion++
          }, 1300)
        } else this.banner(w === -1 ? 'Draw' : 'Time')
        this.sfx(m.reason === 'time' ? 'round' : 'ko')
        this.shake(14)
        break
      }
      case 'match_end': {
        H.score = m.score
        const won = m.winner === this.side
        setTimeout(() => {
          const clip = this.clipper?.ok ? this.clipper.grab().catch(() => null) : null
          this.opts.onEnd?.({ won, score: m.score, side: this.side, reason: m.reason, names: H.names, profs: H.profs, stats: this.stats, clip })
        }, 900)
        break
      }
      case 'respawn': {
        // Tug of War K.O.: the loser goes back one tile toward their own end, full HP, a moment of i-frames
        H.hp = m.hp
        const f = this.fighters[m.target]
        const back = m.target === 0 ? -TUG_TILE : TUG_TILE
        this.popup(f.x, f.y - f.H - 40, 'SENT BACK!', 0xff5a4e)
        this.sfx('ko', f)
        crowd(0.7)
        f.reset(f.x + back, m.target === 0 ? 1 : -1)
        f.invulnT = 1.2
        this.shake(12)
        break
      }
      case 'opp_left':
        this.banner('They left')
        break
      case 'opp_drop':
        // the opponent's connection dropped: the server holds the clock for them
        H.dropT = m.secs
        this.toast?.(`Opponent disconnected. Waiting ${m.secs} s for them to reconnect…`)
        break
      case 'opp_back':
        H.dropT = 0
        this.toast?.('They’re back. Fight on!')
        break
      case 'spectators':
        H.spectators = m.n
        break
      case 'sync': {
        // full state after a reconnect or when you start spectating mid-fight
        H.hp = m.hp; H.score = m.score; H.round = m.round; H.time = m.time
        this.fighting = !!m.active
        this.round = m.round
        break
      }
      case 'spec_st':
        this.fighters[m.side]?.applySnapshot(m, this)
        break
      case 'spec_fx':
        this.remoteFx(this.fighters[m.side], m)
        break
      case 'opp_st':
        if (this.them.ctrl === 'remote') this.them.applySnapshot(m, this)
        break
      case 'opp_fx':
        this.remoteFx(this.them, m)
        break
    }
    this.hudVersion++
  }

  // a special or super fired on another client: replay it here from where they stood
  remoteFx(f, m) {
    if (!f) return
    if (m.k === 'sp') {
      const ox = f.x, oy = f.y, of = f.face
      f.x = m.x; f.y = m.y; f.face = m.f
      fireSpecial(this, f, m.ex ? exDef(f.prof.specials[m.i]) : f.prof.specials[m.i], m.i, { ids: m.ids })
      if (f.prof.specials[m.i].type === 'shield') f.shieldT = f.prof.specials[m.i].dur
      f.x = ox; f.y = oy; f.face = of
    } else if (m.k === 'super') this.superStart(f)
  }

  // Street Fighter rules: a blocked hit pushes the attacker back too, and if the victim is
  // pinned against a wall the attacker takes the pushback instead (no corner lock-ins)
  attackerPushback(att, tf, m) {
    const mv = MOVES[m.move]
    if (!mv || !MELEE.has(m.move)) return
    const dir = tf.x > att.x ? 1 : -1
    const pinned = dir > 0 ? tf.x + tf.width >= WALL_R - 4 : tf.x - tf.width <= WALL_L + 4
    if (pinned) att.kbv -= dir * mv.push * 0.8
    else if (m.blocked) att.kbv -= dir * mv.push * 0.4
  }

  // Bodies never overlap: after both fighters have moved, split the overlap between them
  // (or give it all to the free one when the other is against a wall). Online, each client
  // only moves its own fighter against the other's last known position.
  resolveBodies() {
    const [a, b] = this.fighters
    if (a.act === 'ko' || b.act === 'ko') return
    if (Math.abs(a.y - b.y) >= Math.min(a.H, b.H) * 0.5) return
    const minD = a.width + b.width
    const d = b.x - a.x
    const over = minD - Math.abs(d)
    if (over <= 0) return
    const s = d !== 0 ? Math.sign(d) : a.face
    const canMove = (f) => f.ctrl !== 'remote'
    let ma = 0.5, mb = 0.5
    if (!canMove(a)) { ma = 0; mb = 1 } else if (!canMove(b)) { ma = 1; mb = 0 }
    else if (a.atWall(-s)) { ma = 0; mb = 1 } else if (b.atWall(s)) { ma = 1; mb = 0 }
    a.x -= s * over * ma
    b.x += s * over * mb
    a.x = Math.max(WALL_L, Math.min(WALL_R, a.x))
    b.x = Math.max(WALL_L, Math.min(WALL_R, b.x))
    // walking into someone is a slow shove, not a slide through
    if (canMove(a) && Math.sign(a.vx) === s) a.vx *= 0.3
    if (canMove(b) && Math.sign(b.vx) === -s) b.vx *= 0.3
  }

  banner(text, style = null) {
    this.hud.banner = text
    this.hud.bannerStyle = style
    this.hud.bannerKey++
    this.hudVersion++
  }

  // ------------------------------------------------------------------ fx helpers
  // options scale the screen shake, particles and flashes (0 = off)
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a * settings().shake) }

  spark(x, y, color, n = 12) {
    n = Math.round(n * settings().fx)
    this.addEntity({ id: 'f' + Math.random(), kind: '_flash', x, y, vx: 0, vy: 0, t: 0, life: 0.14, nohit: true, owner: -1, color, size: 24 + n * 3 })
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 200 + Math.random() * 500
      this.addEntity({ id: 'p' + Math.random(), kind: '_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150, ay: 1400, life: 0.35 + Math.random() * 0.2, t: 0, nohit: true, color, owner: -1 })
    }
  }

  // pixel dust puffs at the feet: landing, take-off, turn skids and KO bounces
  dust(f, ev) {
    if (ev === 'jump' || ev === 'land' || ev === 'bounce') this.sfx(ev === 'jump' ? 'jump' : 'land', f)
    const ground = f.y
    const n = Math.round((ev === 'land' || ev === 'bounce' ? 10 : ev === 'jump' ? 6 : 4) * settings().fx)
    const spread = ev === 'skid' ? [f.face * -1] : [-1, 1]
    for (let i = 0; i < n; i++) {
      const dir = spread[i % spread.length]
      const sp = 90 + Math.random() * (ev === 'bounce' ? 320 : 200)
      this.addEntity({ id: 'd' + Math.random(), kind: '_dust', x: f.x + dir * (10 + Math.random() * f.width), y: ground - 6, vx: dir * sp, vy: -40 - Math.random() * 120, ay: 300, life: 0.35 + Math.random() * 0.25, t: 0, nohit: true, owner: -1, size: 9 + 3 * Math.floor(Math.random() * 3) })
    }
  }

  popup(x, y, text, color = 0xffffff) {
    const t = new Text({ text, style: { fontFamily: 'Pixelify Sans, sans-serif', fontWeight: '700', fontSize: 54, fill: color, stroke: { color: 0x2e2620, width: 9, join: 'miter' }, dropShadow: { color: 0x2e2620, distance: 6, angle: Math.PI / 2, blur: 0, alpha: 1 } } })
    t.anchor.set(0.5)
    t.x = x; t.y = y
    t.life = 0.9
    this.popLayer.addChild(t)
    return t
  }

  attachFx(f, kind, dur) {
    this.addEntity({ id: 'a' + Math.random(), kind: '_' + kind, follow: f.side, x: f.x, y: f.y, vx: 0, vy: 0, t: 0, life: dur, nohit: true, owner: -1 })
    if (kind === 'disco') this.popup(f.x, f.y - f.H - 50, 'DISCO!', 0xff7af5)
  }

  // ------------------------------------------------------------------ loop
  frame(dt) {
    if (this.destroyed) return
    if (this.paused) { this.draw(0); return }
    if (this.cinematic > 0) { this.cinematic -= dt; this.draw(0); return }
    if (this.hitstop > 0) { this.hitstop -= dt; this.draw(0); return }
    // K.O. slow motion: quarter speed, easing back to normal over its last third
    if (this.slowmo > 0) {
      this.slowmo -= dt
      dt *= this.slowmo > 0.4 ? 0.25 : 0.25 + 0.75 * (1 - Math.max(0, this.slowmo) / 0.4)
    }
    this.acc += dt
    while (this.acc >= STEP) {
      this.acc -= STEP
      this.step(STEP)
    }
    this.draw(dt)
    // network state at 20 Hz
    if (this.opts.mode === 'online') {
      this.sendAcc += dt
      if (this.sendAcc >= 1 / 30) { this.sendAcc = 0; this.ref.sendState(this.me.snapshot()) }
    }
    // music intensity climbs as HP drops and the clock runs down
    const low = Math.min(...this.hud.hp) / 100
    setIntensity(this.fighting ? 0.25 + 0.6 * (1 - low) + (this.hud.time < 15 ? 0.3 : 0) : 0.1)
    const e = this.hud.energy
    const ne = this.fighters.map((f) => Math.floor(f.energy))
    void METER_MAX
    if (ne.some((v, i) => v !== e[i])) { this.hud.energy = ne; this.hudVersion++ }
  }

  step(dt) {
    this.clock = (this.clock || 0) + dt
    if (this.spectate) {
      for (const f of this.fighters) f.updatePuppet(dt)
      this.updateArena(dt)
      for (const e of this.entities) { if (e.kind && e.kind[0] === '_') { e.t += dt; if (e.t > e.life) e.dead = true } else updateEntity(e, dt, this) }
      this.entities = this.entities.filter((e) => { if (e.dead) dropWeaponSprite(e); return !e.dead })
      return
    }
    const myIn = this.input.read()
    const T = this.trainer
    if (T) T.myInput(myIn, dt)
    // training: while recording you drive the dummy
    this.me.update(dt, T?.recording ? { pressed: {} } : myIn, this)
    if (this.tutor) this.tutor.update(dt)
    if (T) this.them.update(dt, T.recording ? myIn : T.dummyInput(dt, this.bot), this)
    else if (this.local) this.them.update(dt, this.input2.read(), this)
    else if (this.them.ctrl === 'bot') this.them.update(dt, this.tutor ? this.tutor.botInput(dt) : this.tugBot(this.bot.read(dt, this)), this)
    else this.them.updatePuppet(dt)
    // free-for-all players 3 and 4
    for (let i = 2; i < this.fighters.length; i++) {
      const f = this.fighters[i]
      f.update(dt, f.input ? f.input.read() : f.bot.read(dt, this), this)
    }
    // fighters may overlap (no body push); the sliding arena keeps them in one fight
    this.updateArena(dt)
    for (const e of this.entities) {
      if (e.kind === '_flash') { e.t += dt; if (e.t > e.life) e.dead = true; continue }
      if (e.kind === '_dust') { e.t += dt; e.vx *= Math.exp(-dt * 5); e.vy += e.ay * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.t > e.life) e.dead = true; continue }
      if (e.kind === '_spark') { e.t += dt; e.vy += e.ay * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.t > e.life) e.dead = true; continue }
      if (e.kind && e.kind[0] === '_') { e.t += dt; if (e.t > e.life) e.dead = true; continue }
      updateEntity(e, dt, this)
    }
    this.entities = this.entities.filter((e) => { if (e.dead) dropWeaponSprite(e); return !e.dead })
    if (this.ref.update) this.ref.update(dt, this.fighters)
    if (this.tug) this.tugStep()
    this.hazards?.update(dt)
  }

  draw(dt) {
    // render between the last two 60 Hz physics steps (smooth on 90/120/144 Hz screens)
    const alpha = Math.max(0, Math.min(1, this.acc / STEP))
    const saved = []
    const lerpTo = (o) => {
      if (o.px === undefined) return
      saved.push([o, o.x, o.y])
      o.x = o.px + (o.x - o.px) * alpha
      o.y = o.py + (o.y - o.py) * alpha
    }
    this.fighters.forEach(lerpTo)
    this.entities.forEach(lerpTo)
    this.drawFrame(dt)
    for (const [o, x, y] of saved) { o.x = x; o.y = y }
  }

  drawFrame(dt) {
    // camera
    const cam = this.updateCamera(dt)
    this.camKick = (this.camKick || 0) * Math.exp(-dt * 9)
    const sc = this.s0 * cam.zoom * (1 + this.camKick)
    this.shakeAmt *= Math.exp(-dt * 10)
    const sx = (Math.random() - 0.5) * this.shakeAmt * sc
    const sy = (Math.random() - 0.5) * this.shakeAmt * sc
    this.world.scale.set(sc)
    this.world.x = -cam.x * sc + sx
    this.world.y = -cam.y * sc + sy
    this.over.scale.set(sc); this.over.position.copyFrom(this.world.position)
    this.stage.update(cam, this.s0, dt, { w: this.app.screen.width, h: this.app.screen.height }, this.fighters)

    // shadows
    const sh = this.shadows
    sh.clear()
    for (const f of this.fighters) {
      const ground = groundBelow(f)
      const k = Math.max(0.3, 1 - (ground - f.y) / 400)
      sh.ellipse(f.x, ground + 2, f.H * 0.22 * k, 9 * k).fill({ color: 0x000000, alpha: 0.5 })
      // telegraph: a special's wind-up glows in the prof's colour (gold for EX and the super)
      const sp = f.act === 'special' ? f.special : null
      const winding = (sp && f.actT < (sp.fireT ?? 0.25)) || (f.act === 'super' && f.actT < SUPER.fireT)
      if (winding) {
        const col = f.act === 'super' || f.ex ? 0xffd24a : f.prof.accent
        const t = performance.now() / 1000
        const pulse = 0.55 + 0.45 * Math.sin(t * 30)
        sh.ellipse(f.x, f.y + 2, f.H * 0.34, 15).stroke({ width: 6, color: col, alpha: 0.8 * pulse })
        for (let j = 0; j < 7; j++) {
          const ph = (t * 1.8 + j / 7) % 1
          const px = Math.round((f.x + Math.sin(j * 2.3) * f.H * 0.22) / 3) * 3
          const py = Math.round((f.y - ph * f.H * 0.9) / 3) * 3
          sh.rect(px, py, 9, 9).fill({ color: col, alpha: (1 - ph) * 0.9 })
        }
      }
    }
    // cross-up warning: the opponent is about to land on your other side, so the block direction flips
    const me = this.me, op = this.them
    if (me && op && !op.onGround && op.act !== 'hit' && op.act !== 'ko' && Math.abs(op.x - me.x) < 260) {
      const land = op.x + op.vx * 0.28
      if (Math.sign(land - me.x) !== Math.sign(op.x - me.x) && Math.abs(land - me.x) > 20) {
        const d = Math.sign(land - me.x), x0 = me.x, y0 = me.y - me.H - 34
        const blink = Math.floor(performance.now() / 90) % 2
        sh.poly([x0 - d * 18, y0 - 15, x0 + d * 15, y0, x0 - d * 18, y0 + 15, x0 - d * 6, y0]).fill({ color: blink ? 0xff4136 : 0xffffff, alpha: 0.95 })
      }
    }

    this.sortFighters()
    this.fighters.forEach((f, i) => {
      const g = this.fg[i]
      g.clear()
      const anim = f.ctrl === 'remote' ? f.netAnim || f.anim : f.anim
      const time = f.animT
      // dash trail (silhouettes only; the sprite sheets have speed lines baked in)
      if (f.dashT > 0 && !this.skins[i]) {
        for (let k = 1; k <= 3; k++) {
          drawFighter(g, { x: f.x - f.face * k * 34, y: f.y, face: f.face, H: f.H, prof: { ...f.prof, accent: f.prof.accent }, anim, time, wig: f.wig })
        }
        g.alpha = 1
        drawProp(g, f)
      }
      if (this.skins[i]) {
        // victim shudders during hitstop
        const shudder = this.hitstop > 0 && this.hitTarget === f ? (Math.floor(performance.now() / 30) % 2 ? 4 : -4) : 0
        const sk = this.skins[i]
        sk.update(f, anim, time, dt, shudder)
        for (const ev of sk.pres.events.splice(0)) this.dust(f, ev)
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

    if (this.dbg) { this.dbg.clear(); this.trainer.drawBoxes(this.dbg) }
    if (this.hazards) {
      if (!this.hzG) { this.hzG = new Graphics(); this.over.addChild(this.hzG) }
      this.hzG.clear(); this.hazards.draw(this.hzG)
    }
    // effects
    const g = this.fxG
    g.clear()
    for (const e of this.entities) {
      if (e.kind === '_dust') {
        const k = 1 - e.t / e.life
        const sz = Math.round((e.size * (0.6 + 0.6 * (e.t / e.life))) / 3) * 3
        g.rect(Math.round(e.x / 3) * 3, Math.round(e.y / 3) * 3, sz, sz).fill({ color: 0xd9c9a3, alpha: 0.75 * k })
      } else if (e.kind === '_flash') {
        // four-point impact star with a white core
        const k = 1 - e.t / e.life, s = e.size * (0.6 + 0.4 * k)
        g.poly([e.x - s, e.y, e.x - s * 0.18, e.y - s * 0.18, e.x, e.y - s, e.x + s * 0.18, e.y - s * 0.18, e.x + s, e.y, e.x + s * 0.18, e.y + s * 0.18, e.x, e.y + s, e.x - s * 0.18, e.y + s * 0.18]).fill({ color: e.color, alpha: k })
        g.poly([e.x - s * 0.5, e.y, e.x, e.y - s * 0.5, e.x + s * 0.5, e.y, e.x, e.y + s * 0.5]).fill({ color: 0xffffff, alpha: k })
      } else if (e.kind === '_spark') {
        const k = 1 - e.t / e.life
        // a short streak along the velocity
        const len = 0.03
        g.moveTo(e.x, e.y).lineTo(e.x - e.vx * len, e.y - e.vy * len).stroke({ width: 6 * k + 3, color: e.color, alpha: Math.min(1, k * 1.5) })
      } else if (e.kind === '_disco') {
        const f = this.fighters[e.follow]
        const x = f.x, y = f.y - f.H - 70
        e.x = x; e.y = y - 20
        if (syncWeaponSprite(e, this.wpLayer)) continue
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
      } else {
        const drawn = syncWeaponSprite(e, this.wpLayer)
        // the cable / chunni and the bolt glow are still drawn as vectors under the sprite
        if (!drawn || e.kind === 'whip') drawEntity(g, e, drawn)
      }
    }
    this.smears(g)
    // the arena wall someone just hit: a pixel rope that flashes
    if (this.wallFlash && this.wallFlash.t > 0) {
      const w = this.wallFlash
      w.t -= dt
      for (let k = 0; k < 10; k++) g.rect(w.x - 3, w.y - 180 + k * 36, 6, 18).fill({ color: 0xfff1d0, alpha: Math.min(1, w.t * 5) })
    }
    // full-screen flash on a super's blast
    if (this.flashScreen > 0) {
      this.flashScreen -= dt
      g.rect(this.cam.x - 200, this.cam.y - 200, this.viewW / this.cam.zoom + 400, this.viewH / this.cam.zoom + 400).fill({ color: 0xffffff, alpha: Math.min(0.8, this.flashScreen * 3) * Math.min(1, settings().fx) })
    }
    this.renderFx(sc)
    this.edgeArrow(sc)
    // popups
    for (const t of [...this.popLayer.children]) {
      t.life -= dt
      t.y -= dt * 70
      t.alpha = Math.min(1, t.life * 2.5)
      if (t.life <= 0) t.destroy()
    }
  }

  edgeArrow(sc) {
    const g = this.edgeG
    g.clear()
    const o = this.them, W = this.app.screen.width, H = this.app.screen.height
    const x = (o.x - this.cam.x) * sc + this.world.x + this.cam.x * sc, y = (o.y - o.H * 0.5 - this.cam.y) * sc
    if (x > -20 && x < W + 20) return
    const left = x < 0, m = 18, s = 6
    const ax = left ? m : W - m, ay = Math.max(80, Math.min(H - 140, y))
    const d = left ? 1 : -1
    // stepped pixel triangle in the opponent's colour, with an ink outline
    // tip at the screen edge, widening inwards
    for (let i = 0; i < 7; i++) {
      const cx = ax + d * i * s - (d < 0 ? s : 0)
      g.rect(cx, ay - (i + 1) * s, s, (i + 1) * 2 * s).fill(0x2e2620)
      if (i > 0 && i < 6) g.rect(cx, ay - i * s, s, i * 2 * s).fill(o.prof.accent)
    }
  }

  renderFx(sc) {
    const p = Math.max(2, 3 * sc) // screen px per effects texel
    const w = Math.ceil(this.app.screen.width / p) + 1, h = Math.ceil(this.app.screen.height / p) + 1
    if (this.fxTex.width !== w || this.fxTex.height !== h) {
      const old = this.fxTex
      this.fxTex = RenderTexture.create({ width: w, height: h, resolution: 1, scaleMode: 'nearest', antialias: false })
      this.fxSprite.texture = this.fxTex
      old.destroy(true)
    }
    // snap the effects grid to the stage's 3 px grid so both pixelate the same way
    const ox = ((this.world.x / p) % 1 + 1) % 1, oy = ((this.world.y / p) % 1 + 1) % 1
    this.fxRoot.scale.set(sc / p)
    this.fxRoot.position.set(this.world.x / p - ox, this.world.y / p - oy)
    this.app.renderer.render({ container: this.fxRoot, target: this.fxTex, clear: true })
    this.fxSprite.scale.set(p)
    this.fxSprite.position.set(ox * p, oy * p)
  }

  // smear arcs on punches and kicks (the swoosh classic action games draw behind a limb)
  smears(g) {
    for (const f of this.fighters) {
      const m = { punch: [0.62, 0.9, 0.36], kick: [0.3, 0.62, 0.48], airkick: [0.2, 0.6, 0.46] }[f.act]
      const mv = m && { punch: { on: 0.08, off: 0.17 }, kick: { on: 0.14, off: 0.28 }, airkick: { on: 0.08, off: 0.3 } }[f.act]
      if (!m || f.actT < mv.on - 0.04 || f.actT > mv.off + 0.06) continue
      const k = Math.min(1, (f.actT - mv.on + 0.04) / (mv.off - mv.on + 0.1))
      const cx = f.x - f.face * f.H * 0.02, cy = f.y - f.H * (m[0] + m[1]) / 2
      const r = f.H * m[2]
      const a0 = f.face > 0 ? -0.9 : Math.PI + 0.9, a1 = f.face > 0 ? 0.5 : Math.PI - 0.5
      const end = a0 + (a1 - a0) * Math.min(1, k * 1.6)
      const alpha = 1 - k
      g.arc(cx, cy, r, Math.min(a0, end), Math.max(a0, end)).stroke({ width: 18, color: f.prof.accent, alpha: 0.5 * alpha })
      g.arc(cx, cy, r, Math.min(a0, end), Math.max(a0, end)).stroke({ width: 6, color: 0xffffff, alpha: 0.9 * alpha })
    }
  }

  // the arena's centre drifts after the fighters' midpoint at most 300 px/s, so it only moves when both
  // drift the same way; fighters stop at its walls (each client clamps the fighters it simulates)
  updateArena(dt) {
    const a = this.arena
    if (!a) return
    const [p, q] = this.extremes()
    const target = (p.x + q.x) / 2
    a.c += Math.max(-300 * dt, Math.min(300 * dt, target - a.c))
    for (const f of this.fighters) {
      if (f.ctrl === 'remote') continue
      const lo = a.c - a.half, hi = a.c + a.half
      if (f.x < lo || f.x > hi) {
        const side = f.x < lo ? -1 : 1
        f.x = side < 0 ? lo : hi
        if (Math.sign(f.vx + f.kbv) === side && Math.abs(f.vx + f.kbv) > 250) { this.wallHit(f, side); f.kbv = 0 }
        f.vx = Math.sign(f.vx) === side ? 0 : f.vx
      }
    }
  }

  wallHit(f, side) {
    const t = this.clock || 0
    if (f.lastWall && t - f.lastWall < 0.3) return
    f.lastWall = t
    this.dust(f, 'land')
    this.wallFlash = { x: f.x + side * f.width, y: f.y - f.H * 0.5, t: 0.25 }
    // wall splat: a fighter knocked into the wall while reeling sticks for a moment
    if (f.act === 'hit') { f.splatT = 0.3; f.splatSide = side; this.shake(6) }
    this.sfx('wall', f)
  }

  // whoever is attacking is drawn in front, so fists and feet don't vanish into the other body
  sortFighters() {
    if (this.fighters.length > 2) return
    const atk = (f) => ['punch', 'kick', 'airkick', 'special'].includes(f.ctrl === 'remote' ? f.act : f.act)
    const [a, b] = this.fighters
    let top = this.topSide ?? 1
    if (atk(a) && !atk(b)) top = 0
    else if (atk(b) && !atk(a)) top = 1
    else if (atk(a) && atk(b)) top = a.actT < b.actT ? 0 : 1 // the most recent attacker
    if (top === this.topSide) return
    this.topSide = top
    const w = this.world
    const layer = (i) => [this.skins?.[i]?.sprite, this.fg[i]].filter(Boolean)
    const front = w.getChildIndex(this.stage.front)
    for (const i of [1 - top, top]) for (const o of layer(i)) w.setChildIndex(o, front - 1)
  }

  leave() {
    this.ref.leave()
  }

  destroy() {
    this.destroyed = true
    setMods(null)
    this.clipper?.stop()
    stopMusic()
    this.openGate?.()
    this.input.detach()
    this.input2?.detach()
    window.removeEventListener('resize', this.onResize)
    this.ref?.dispose?.()
    if (this.app) { this.app.destroy(true, { children: true }); this.app = null }
  }
}

function groundBelow(f) {
  let g = FLOOR
  for (const p of PLATFORMS) if (overPlatform(p, f.x) && f.y <= p.y + 1) g = Math.min(g, p.y)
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

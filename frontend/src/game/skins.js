import { Assets, Sprite, ColorMatrixFilter, Filter, GlProgram, defaultFilterVert } from 'pixi.js'

// one-frame white flash on the victim
const WHITE = new ColorMatrixFilter()
WHITE.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0]
import { Presence } from './present.js'
import { paletteFilter } from '../cosmetics.js'
import { MOVES } from './moves.js'

// Fighter sprite atlases (<id>.json, made by tools/sprites/polish_sprites.py). meta.scale = 0.6667, so PixiJS
// shows them at full stage size: one art pixel = 3 world px, like the stage. Falls back to the silhouette if missing.
const FPS = { idle: 8, walk: 12, jump: 10, punch: 15, kick: 14, crouch: 12, hit: 12, block: 12, ko: 10, victory: 8, backdash: 10, roll: 13, getup: 16 }
// Attack frames are timed to the move data, not a flat fps: [startup frames, active frames, recovery frames]
// of each sheet, so the extended pose is on screen exactly while the hitbox is out.
const PHASES = { punch: [3, 3, 2], hpunch: [5, 2, 3], kick: [3, 3, 2], hkick: [4, 3, 3], throw: [2, 2, 2] }
function phaseFrame(sheetName, move, t) {
  const [a, b, c] = PHASES[sheetName]
  const m = MOVES[move]
  if (!m) return 0
  if (t < m.on) return Math.floor((t / m.on) * a)
  if (t < m.off) return a + Math.floor(((t - m.on) / (m.off - m.on)) * b)
  return Math.min(a + b + c - 1, a + b + Math.floor(((t - m.off) / Math.max(0.01, m.dur - m.off)) * c))
}
const LOOP = new Set(['idle', 'walk', 'victory'])
const cache = {}

export function loadSkin(id) {
  if (!(id in cache)) {
    cache[id] = Assets.load(`${import.meta.env.BASE_URL}sprites/characters/${id}.json`)
      .then((sheet) => {
        if (!sheet?.animations) return null
        for (const tex of Object.values(sheet.textures)) tex.source.scaleMode = 'nearest'
        return { sheet }
      })
      .catch(() => null)
  }
  return cache[id]
}

export class SkinSprite {
  constructor(skin, prof, palette = null) {
    this.skin = skin
    this.sprite = new Sprite()
    // cosmetic palette swap (a colour matrix), kept under the hit flash
    this.palette = paletteFilter({ Filter, GlProgram, defaultFilterVert }, palette)
    if (this.palette) this.sprite.filters = [this.palette]
    const anims = skin.sheet.animations
    this.sp = [Object.keys(anims).find((k) => k.startsWith('special1')), Object.keys(anims).find((k) => k.startsWith('special2'))]
    this.prof = prof
    this.pres = new Presence()
  }
  update(f, anim, time, dt = 0, shudder = 0) {
    const anims = this.skin.sheet.animations
    const pres = this.pres.update(f, dt)
    let name = { airkick: 'kick', stun: 'hit', dash: 'walk', climb: 'jump', fdash: 'walk', parried: 'hit' }[anim] ?? anim
    let fps = FPS[name] || 12
    let loop = LOOP.has(name)
    let fixed = null
    // hit reactions: big hits and launches crumple; a launched fighter who lands gets up (visual only)
    if (anim === 'hit' && anims.crumple && (f.launched || f.hitT >= 0.45)) {
      name = 'crumple'
      fixed = f.onGround ? Math.min(4, 2 + Math.floor(Math.max(0, time - 0.15) * 10)) : Math.min(1, Math.floor(time * 12))
    }
    if (f.act === 'hit' && f.launched) this.wasLaunched = true
    else if (f.act !== 'hit') {
      if (this.wasLaunched && f.onGround && f.act !== 'ko') this.getupT = 0
      this.wasLaunched = false
    }
    if (this.getupT != null) {
      this.getupT += dt
      if (this.getupT > 0.2 || !(f.act === 'idle' || f.act === 'walk') || !anims.getup) this.getupT = null
      else { name = 'getup'; fixed = 2 + Math.min(2, Math.floor(this.getupT * 15)) }
    }
    if (anim === 'block' && f.parryT > 0 && anims.parry) { name = 'parry'; fixed = 0 }
    // wall splat and ground bounce hold the crumple's first frame
    if (f.splatT > 0) { f.splatT -= dt; if (anims.crumple) { name = 'crumple'; fixed = 0 } }
    if (f.groundBounce > 0) { f.groundBounce -= dt; if (anims.crumple) { name = 'crumple'; fixed = 1 } }
    if (PHASES[name] && anims[name] && f.act === anim) fixed = phaseFrame(name, anim, f.actT)
    if (f.act !== 'special') {
      const o = pres.frameFor(f, name, anims)
      if (o) { name = o[0]; fixed = o[1] }
    }
    if ((f.act === 'special' || f.act === 'super') && f.spIdx >= 0 && this.sp[f.spIdx]) {
      name = this.sp[f.spIdx]
      fps = 12
      loop = false
      time = f.actT
      // a charging dash holds the run-up frames until the hit lands
      if (f.dashT > 0) time = Math.min(time, 4 / 12) - (Math.floor(f.animT * 12) % 2) / 12
    }
    if (anim === 'climb') { loop = true; fps = 6 }
    if (!anims[name]) name = 'idle'
    const frames = anims[name]
    let i = fixed ?? Math.max(0, Math.floor(time * fps))
    i = loop ? i % frames.length : Math.min(i, frames.length - 1)
    const tex = frames[i]
    if (this.sprite.texture !== tex) {
      this.sprite.texture = tex
      if (tex.defaultAnchor) this.sprite.anchor.copyFrom(tex.defaultAnchor)
    }
    this.sprite.x = f.x + shudder
    this.sprite.y = f.y
    this.sprite.scale.set(f.face * pres.sx, pres.sy)
    // spin-out: a launched fighter from a big hit tumbles while airborne
    const spin = f.act === 'hit' && f.launched && !f.onGround && f.hitT >= 0.45
    this.spinA = spin ? (this.spinA || 0) - f.face * dt * 11 : 0
    this.sprite.rotation = pres.rot + this.spinA
    if (f.splatT > 0) this.sprite.scale.x *= 0.82 // flattened against the wall
    const white = f.flash > 0.045
    if (white !== this.white) { this.white = white; this.sprite.filters = white ? [WHITE] : this.palette ? [this.palette] : null }
    // defender-state read at a glance: hurt red, dazed yellow, EX armour gold, guarding cool blue, i-frames ghosted
    this.sprite.tint = f.flash > 0 && !white ? 0xffb0a0
      : f.stunT > 0 ? 0xfff2a0
      : f.armorT > 0 ? 0xffd870
      : f.blockStunT > 0 || (f.block && f.act !== 'hit') ? 0xc4d8ff
      : 0xffffff
    this.sprite.alpha = f.invulnT > 0 && f.act !== 'ko' ? (Math.floor(performance.now() / 50) % 2 ? 0.55 : 0.8) : f.act === 'ko' && time > 2 ? 0.9 : 1
  }
}

import { Assets, Sprite, ColorMatrixFilter } from 'pixi.js'

// one-frame white flash on the victim
const WHITE = new ColorMatrixFilter()
WHITE.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0]
import { Presence } from './present.js'

// Fighter sprite atlases (<id>.json, made by tools/sprites/polish_sprites.py). meta.scale = 0.6667, so PixiJS
// shows them at full stage size: one art pixel = 3 world px, like the stage. Falls back to the silhouette if missing.
const FPS = { idle: 8, walk: 12, jump: 10, punch: 15, kick: 14, crouch: 12, hit: 12, block: 12, ko: 10, victory: 8 }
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
  constructor(skin, prof) {
    this.skin = skin
    this.sprite = new Sprite()
    const anims = skin.sheet.animations
    this.sp = [Object.keys(anims).find((k) => k.startsWith('special1')), Object.keys(anims).find((k) => k.startsWith('special2'))]
    this.prof = prof
    this.pres = new Presence()
  }
  update(f, anim, time, dt = 0, shudder = 0) {
    const anims = this.skin.sheet.animations
    const pres = this.pres.update(f, dt)
    let name = { airkick: 'kick', stun: 'hit', dash: 'walk', climb: 'jump', hpunch: 'punch', hkick: 'kick', throw: 'punch', backdash: 'jump', fdash: 'walk', roll: 'crouch', parried: 'hit' }[anim] ?? anim
    // heavies play the light frames slower, with the wind-up held (until the 12-frame sets land)
    if (anim === 'hpunch' || anim === 'hkick') time *= 0.55
    let fps = FPS[name] || 12
    let loop = LOOP.has(name)
    let fixed = null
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
    this.sprite.rotation = pres.rot
    const white = f.flash > 0.045
    if (white !== this.white) { this.white = white; this.sprite.filters = white ? [WHITE] : null }
    this.sprite.tint = f.flash > 0 && !white ? 0xffb0a0 : f.stunT > 0 ? 0xfff2a0 : 0xffffff
    this.sprite.alpha = f.act === 'ko' && time > 2 ? 0.9 : 1
  }
}

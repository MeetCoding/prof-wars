import { Assets, Sprite } from 'pixi.js'

// Fighter sprite atlases from assets/sprites/characters (<id>@0.5x.json, meta.scale = 0.5,
// so PixiJS shows them at full stage size). Falls back to the procedural silhouette if missing.
const FPS = { idle: 8, walk: 12, jump: 10, punch: 15, kick: 14, crouch: 12, hit: 12, block: 12, ko: 10, victory: 8 }
const LOOP = new Set(['idle', 'walk', 'victory'])
const cache = {}

export function loadSkin(id) {
  if (!(id in cache)) {
    cache[id] = Assets.load(`${import.meta.env.BASE_URL}sprites/characters/${id}@0.5x.json`)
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
  }
  update(f, anim, time) {
    const anims = this.skin.sheet.animations
    let name = { airkick: 'kick', stun: 'hit', dash: 'walk', climb: 'jump' }[anim] ?? anim
    let fps = FPS[name] || 12
    let loop = LOOP.has(name)
    if (f.act === 'special' && f.spIdx >= 0 && this.sp[f.spIdx]) {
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
    let i = Math.max(0, Math.floor(time * fps))
    i = loop ? i % frames.length : Math.min(i, frames.length - 1)
    const tex = frames[i]
    if (this.sprite.texture !== tex) {
      this.sprite.texture = tex
      if (tex.defaultAnchor) this.sprite.anchor.copyFrom(tex.defaultAnchor)
    }
    this.sprite.x = f.x
    this.sprite.y = f.y
    this.sprite.scale.set(f.face, 1)
    this.sprite.tint = f.flash > 0 ? 0xff9090 : f.stunT > 0 ? 0xfff2a0 : 0xffffff
    this.sprite.alpha = f.act === 'ko' && time > 2 ? 0.9 : 1
  }
}

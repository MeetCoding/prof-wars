import { Assets, Sprite } from 'pixi.js'

// Optional: if the Prof Wars sprite atlases are copied into public/sprites/characters/,
// fighters use them instead of the procedural silhouettes.
const FPS = { idle: 8, walk: 12, jump: 10, punch: 15, kick: 14, crouch: 12, hit: 12, block: 12, ko: 10, victory: 8 }
const HOLD = new Set(['crouch', 'block', 'ko', 'jump'])
const LOOP = new Set(['idle', 'walk', 'victory'])
const cache = {}

export async function loadSkin(id) {
  if (id in cache) return cache[id]
  cache[id] = null
  for (const file of [`${id}@0.5x.json`, `${id}.json`]) {
    const url = `${import.meta.env.BASE_URL}sprites/characters/${file}`
    try {
      const head = await fetch(url, { method: 'GET' })
      if (!head.ok || !(head.headers.get('content-type') || '').includes('json')) continue
      const sheet = await Assets.load(url)
      if (!sheet?.animations) continue
      for (const tex of Object.values(sheet.textures)) tex.source.scaleMode = 'nearest'
      cache[id] = { sheet, half: file.includes('@0.5x') }
      break
    } catch { /* not present */ }
  }
  return cache[id]
}

export class SkinSprite {
  constructor(skin, prof) {
    this.skin = skin
    this.sprite = new Sprite()
    // atlases: 5.5 ft ≈ 312 px at full size; our world draws 5.5 ft at 250 units
    this.scale = (250 / 312) * (skin.half ? 2 : 1)
    const anims = skin.sheet.animations
    this.sp = [Object.keys(anims).find((k) => k.startsWith('special1')), Object.keys(anims).find((k) => k.startsWith('special2'))]
    this.prof = prof
  }
  update(f, anim, time) {
    const anims = this.skin.sheet.animations
    let name = { airkick: 'kick', stun: 'hit', dash: null, throw: null }[anim] ?? anim
    if (f.act === 'special' && f.spIdx >= 0) name = this.sp[f.spIdx] || 'punch'
    if (!anims[name]) name = 'idle'
    const frames = anims[name]
    const fps = FPS[name] || 12
    let i = Math.floor(time * fps)
    if (LOOP.has(name)) i %= frames.length
    else i = Math.min(i, frames.length - 1)
    if (!HOLD.has(name) && !LOOP.has(name)) i = Math.min(i, frames.length - 1)
    const tex = frames[i]
    if (this.sprite.texture !== tex) {
      this.sprite.texture = tex
      if (tex.defaultAnchor) this.sprite.anchor.copyFrom(tex.defaultAnchor)
    }
    this.sprite.x = f.x
    this.sprite.y = f.y
    this.sprite.scale.set(this.scale * f.face, this.scale)
    this.sprite.tint = f.flash > 0 ? 0xff8080 : 0xffffff
  }
}

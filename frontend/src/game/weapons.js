import { Assets, Sprite } from 'pixi.js'

// Ability sprites from assets/sprites/weapons/<prof>_weapons.json (drawn at 2x; meta.scale = 2).
const SHEETS = {}
export async function loadWeapons(ids) {
  await Promise.all(ids.map(async (id) => {
    if (id in SHEETS) return
    SHEETS[id] = null
    try {
      const sheet = await Assets.load(`${import.meta.env.BASE_URL}sprites/weapons/${id}_weapons.json`)
      for (const t of Object.values(sheet.textures)) t.source.scaleMode = 'nearest'
      SHEETS[id] = sheet
    } catch { /* fall back to vector effects */ }
  }))
}

// entity kind -> [sheet, animation, mode]; mode: 'loop' | 'once' | 'stretch'
const MAP = {
  bicycle: ['brijesh', 'bicycle_spin', 'loop'],
  controller: ['brijesh', 'controller_spin', 'loop'],
  fish: ['biplab', 'fish_spin', 'loop'],
  bowl: ['biplab', 'pbm_bowl_spin', 'loop'],
  splash: ['biplab', 'pbm_splash', 'once'],
  perceptron: ['tharun', 'perceptron_fly', 'loop'],
  ripple: ['tharun', 'zen_rings', 'loop'],
  notice: ['vinod', 'notice_fly', 'loop'],
  clap: ['vinod', 'conv_clap', 'once'],
  _disco: ['vinod', 'disco_overlay', 'loop'],
  ram: ['sparsh', 'ram_spin', 'loop'],
  gpu: ['sparsh', 'gpu_spin', 'loop'],
  star: ['sarvana', 'opamp_star_spin', 'loop'],
  wig: ['sarvana', 'wig_spin', 'loop'],
  wave: ['meenakshi', 'dft_wave', 'loop'],
  chunni: ['meenakshi', 'whip_crack', 'once'],
  quake: ['pyari', 'shockwave', 'loop'],
  laser: ['pyari', 'laser_segment', 'stretch'],
  bolt: ['akhilesh', 'bolt', 'stretch'],
  smith: ['akhilesh', 'smith_shield', 'loop'],
}

function framesFor(e) {
  const key = e.kind === 'whip' ? e.tip : e.kind
  const m = MAP[key]
  if (!m) return null
  const sheet = SHEETS[m[0]]
  const frames = sheet?.animations?.[m[1]]
  return frames ? { frames, mode: m[2] } : null
}

// keep one Sprite per entity in `layer`; returns true if the entity is drawn by a sprite
export function syncWeaponSprite(e, layer) {
  if (e._spr === undefined) {
    const f = framesFor(e)
    if (!f) { e._spr = null; return false }
    e._spr = new Sprite(f.frames[0])
    e._frames = f
    if (f.mode === 'stretch') e._spr.anchor.set(0, 0.5)
    layer.addChild(e._spr)
  }
  if (!e._spr) return false
  const { frames, mode } = e._frames
  const s = e._spr
  let i = Math.floor((e.t || 0) * 14)
  i = mode === 'once' ? Math.min(i, frames.length - 1) : i % frames.length
  if (s.texture !== frames[i]) {
    s.texture = frames[i]
    if (mode !== 'stretch' && frames[i].defaultAnchor) s.anchor.copyFrom(frames[i].defaultAnchor)
  }
  const dir = Math.sign(e.vx || e.face || e.flip || 1)
  s.visible = !(e.delay > 0)
  if (e.kind === 'whip') {
    s.x = e.x + e.face * e.len * Math.min(1, (e.t / e.life) * 2.2)
    s.y = e.y + 10
    s.scale.set(e.face, 1)
  } else if (mode === 'stretch') {
    s.x = e.x; s.y = e.y
    const w = frames[i].width || 1
    s.scale.set((e.len / w) * e.face, e.kind === 'laser' ? 1.4 : 1)
    s.rotation = e.kind === 'laser' ? Math.atan2(110, e.len) * e.face : 0
    s.alpha = 1 - Math.max(0, (e.t / e.life - 0.6) / 0.4)
  } else {
    s.x = e.x; s.y = e.y
    s.scale.set(dir * (e.kind === 'bicycle' ? 1.1 : 1), 1)
    if (e.kind === 'smith') s.alpha = Math.min(1, (e.life - e.t) * 3)
  }
  return true
}

export function dropWeaponSprite(e) {
  if (e._spr) { e._spr.destroy(); e._spr = null }
}

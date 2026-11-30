import { useEffect, useRef, useState } from 'react'
import Silhouette from './Silhouette.jsx'

// Draws a prof from their sprite sheet on a 2D canvas (menus only; the fight uses PixiJS).
const atlases = {}
function loadAtlas(id) {
  if (!atlases[id]) {
    const base = `${import.meta.env.BASE_URL}sprites/characters/${id}`
    atlases[id] = Promise.all([
      fetch(`${base}.json`).then((r) => (r.ok ? r.json() : Promise.reject())),
      new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = `${base}.png` }),
    ]).then(([json, img]) => ({ json, img })).catch(() => null)
  }
  return atlases[id]
}

const FPS = { idle: 8, walk: 12, victory: 8, ko: 10, hit: 12, punch: 15, kick: 14, hpunch: 14, hkick: 14, throw: 12, parry: 10, roll: 13, backdash: 10 }
const LOOP = new Set(['idle', 'walk', 'victory'])

export default function ProfSprite({ prof, anim = 'idle', animate = true, size = 150, face = 1, loop = false }) {
  const ref = useRef(null)
  const [atlas, setAtlas] = useState(undefined)
  useEffect(() => {
    let live = true
    loadAtlas(prof.id).then((a) => live && setAtlas(a))
    return () => { live = false }
  }, [prof.id])

  useEffect(() => {
    if (!atlas) return
    const cv = ref.current
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const W = size, H = size * 1.3
    cv.width = W * dpr
    cv.height = H * dpr
    const ctx = cv.getContext('2d')
    ctx.imageSmoothingEnabled = false
    const frames = atlas.json.animations[anim] || atlas.json.animations.idle
    const fps = FPS[anim] || 10
    let raf
    const t0 = performance.now()
    const draw = () => {
      const t = (performance.now() - t0) / 1000
      let i = Math.floor(t * fps)
      // loop: replay the move with a short rest on its last frame (move-list previews)
      if (loop) i = Math.min(i % (frames.length + 6), frames.length - 1)
      else i = LOOP.has(anim) ? i % frames.length : Math.min(i, frames.length - 1)
      if (!animate) i = 0
      const fr = atlas.json.frames[frames[i]]
      const { x, y, w, h } = fr.frame
      const a = fr.anchor || { x: 0.5, y: 1 }
      // the tallest prof (~381 px in the stage = 254 atlas px at scale 2/3) fills ~92% of the box
      const s = (H * dpr * 0.92) / 254
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      ctx.translate(cv.width / 2, cv.height * 0.97)
      ctx.scale(face * s, s)
      ctx.drawImage(atlas.img, x, y, w, h, -a.x * w, -a.y * h, w, h)
      if (animate && (loop || LOOP.has(anim) || i < frames.length - 1)) raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [atlas, anim, animate, size, face, loop])

  if (atlas === null) return <Silhouette prof={prof} animate={animate} anim={anim === 'ko' ? 'stun' : anim} size={size} face={face} />
  return <canvas ref={ref} className="silhouette" style={{ width: size, height: size * 1.3 }} aria-hidden="true" />
}

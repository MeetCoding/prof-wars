import { useEffect, useRef } from 'react'
import { drawFighter } from '../game/rig.js'

// Canvas2D adapter for the subset of the PixiJS Graphics API that drawFighter uses,
// so the character-select cards can show the real silhouettes without nine WebGL contexts.
function canvasGraphics(ctx) {
  const hex = (c) => '#' + c.toString(16).padStart(6, '0')
  const g = {
    moveTo(x, y) { ctx.moveTo(x, y); return g },
    lineTo(x, y) { ctx.lineTo(x, y); return g },
    quadraticCurveTo(a, b, c, d) { ctx.quadraticCurveTo(a, b, c, d); return g },
    arc(x, y, r, a0, a1, ccw) { ctx.arc(x, y, r, a0, a1, ccw); return g },
    circle(x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); return g },
    ellipse(x, y, rx, ry) { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); return g },
    rect(x, y, w, h) { ctx.rect(x, y, w, h); return g },
    poly(pts) { ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); return g },
    stroke(o) {
      ctx.lineWidth = o.width; ctx.strokeStyle = hex(o.color); ctx.globalAlpha = o.alpha ?? 1
      ctx.lineCap = o.cap || 'butt'; ctx.lineJoin = o.join || 'miter'; ctx.stroke(); ctx.beginPath(); ctx.globalAlpha = 1; return g
    },
    fill(o) {
      const c = typeof o === 'number' ? o : o.color
      ctx.fillStyle = hex(c); ctx.globalAlpha = typeof o === 'number' ? 1 : o.alpha ?? 1
      ctx.fill(); ctx.beginPath(); ctx.globalAlpha = 1; return g
    },
  }
  return g
}

export default function Silhouette({ prof, animate = false, anim = 'idle', size = 150, face = 1 }) {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    cv.width = size * dpr
    cv.height = size * 1.3 * dpr
    const ctx = cv.getContext('2d')
    const g = canvasGraphics(ctx)
    let raf, t0 = performance.now()
    const render = () => {
      const t = (performance.now() - t0) / 1000
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      // scale so the tallest prof (325) fills the frame; everyone keeps relative height
      const s = (cv.height * 0.86) / 340
      ctx.setTransform(s, 0, 0, s, cv.width / 2, cv.height * 0.96)
      ctx.beginPath()
      drawFighter(g, { x: 0, y: 0, face, H: prof.height, prof, anim, time: animate ? t : 0.3 })
      if (animate) raf = requestAnimationFrame(render)
    }
    render()
    return () => cancelAnimationFrame(raf)
  }, [prof, animate, anim, size, face])
  return <canvas ref={ref} className="silhouette" style={{ width: size, height: size * 1.3 }} aria-hidden="true" />
}

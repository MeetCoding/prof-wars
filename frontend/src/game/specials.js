import { FLOOR, K } from './constants.js'

export const SPECIAL_ANIM = {
  beam: 'beam', shield: 'shield', lob: 'throw', lunge: 'lunge', dash: 'lunge', proj: 'throw', wave: 'throw',
  whip: 'whip', ground: 'stomp', boomerang: 'throw', spread: 'throw', double: 'throw', ripple: 'clap', aoe: 'clap',
}
export const SPECIAL_FIRE_T = {
  beam: 0.16, shield: 0.12, lob: 0.24, lunge: 0.1, dash: 0.08, proj: 0.24, wave: 0.24, whip: 0.26, ground: 0.24,
  boomerang: 0.24, spread: 0.24, double: 0.24, ripple: 0.2, aoe: 0.22,
}

let seq = 0

// EX version of a special (1 bar): harder, faster, longer
export function exDef(def) {
  return {
    ...def, ex: true, name: `${def.name} EX`,
    dmg: def.dmg * 1.3,
    speed: def.speed ? def.speed * 1.25 : def.speed,
    range: def.range ? def.range * 1.2 : def.range,
    radius: def.radius ? def.radius * 1.2 : def.radius,
    stun: def.stun ? def.stun * 1.3 : def.stun,
    slow: def.slow ? def.slow * 1.3 : def.slow,
    kb: def.kb ? def.kb * 1.2 : def.kb,
  }
}

// Fire a special. If `remote` is given, this is a visual replay of the opponent's special.
export function fireSpecial(game, f, def, idx, remote = null) {
  const sim = !remote
  const ids = remote ? remote.ids.slice() : []
  const nextId = () => (remote ? ids.shift() : `${f.side}.${++seq}`)
  const H = f.H
  const face = f.face
  const opp = game.opponentOf(f)
  // projectiles leave from the hand, but never spawn past the opponent's front edge
  let reachX = H * 0.42
  if (opp && Math.sign(opp.x - f.x) === face) reachX = Math.max(f.width * 0.6, Math.min(reachX, Math.abs(opp.x - f.x) - opp.width - 20))
  const hand = { x: f.x + face * reachX, y: f.y - H * 0.72 }
  const target = opp ? opp.side : 1 - f.side
  const base = { owner: f.side, target, sim, def, prof: f.prof.id, color: def.color, t: 0, hits: 0, maxHits: 1 }
  const ents = []
  const ent = (o) => { const e = { id: nextId(), ...base, ...o }; ents.push(e); return e }

  switch (def.type) {
    case 'proj':
      ent({ kind: def.kind || 'perceptron', x: hand.x, y: hand.y - (def.big ? 20 : 0), vx: def.speed * K * face, vy: 0, r: (def.big ? 60 : 30) * K, life: 2.6 })
      break
    case 'double':
      ent({ kind: 'ram', x: hand.x, y: hand.y, vx: def.speed * K * face, vy: 0, r: 26 * K, life: 2.2 })
      ent({ kind: 'gpu', x: hand.x, y: hand.y - 20, vx: def.speed * K * face, vy: 0, r: 34 * K, life: 2.2, delay: def.second || 0.15 })
      break
    case 'spread':
      ent({ kind: 'star', x: hand.x, y: hand.y, vx: def.speed * K * face, vy: -60, r: 24 * K, life: 1.8 })
      ent({ kind: 'star', x: hand.x, y: hand.y + 30, vx: def.speed * K * face, vy: 60, r: 24 * K, life: 1.8, delay: def.second || 0.15 })
      break
    case 'wave':
      ent({ kind: 'wave', x: hand.x, y: hand.y, y0: hand.y, vx: def.speed * K * face, vy: 0, r: 40 * K, life: 3 })
      break
    case 'ripple':
      ent({ kind: 'ripple', x: f.x + face * H * 0.3, y: f.y - H * 0.5, vx: def.speed * K * face, vy: 0, r: H * 0.42, life: 2.8 })
      game.popup(f.x, f.y - H - 40, 'ommm…', def.color)
      break
    case 'lob':
      {
        // aim the lob at the opponent: flight time to the floor is ~0.86 s
        // aim at the opponent: vertical solve for the landing height, then horizontal speed
        const vy0 = -900, ay = 2400
        const ty = opp ? opp.y - 10 : FLOOR
        const dy = ty - (hand.y - 20)
        const tFlight = (-vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * ay * dy))) / ay
        const dist = opp ? Math.abs(opp.x - hand.x) : 700
        ent({ kind: 'bowl', x: hand.x, y: hand.y - 20, vx: Math.max(300, Math.min(1300, dist / Math.max(tFlight, 0.3))) * face, vy: vy0, ay, r: 32, life: 3, landY: ty })
      }
      break
    case 'boomerang':
      f.wig = false
      ent({ kind: 'wig', x: hand.x, y: f.y - H * 0.85, vx: def.speed * K * face, vy: 0, r: 34 * K, life: 2.6, maxHits: 2, boomer: true, turnAt: 0.55 })
      break
    case 'ground':
      ent({ kind: 'quake', x: f.x + face * H * 0.35, y: f.y, vx: def.speed * K * face, vy: 0, r: 50 * K, life: 2, ground: true })
      game.shake(10)
      break
    case 'beam': {
      const origin = def.fromEye ? { x: f.x + face * H * 0.06, y: f.y - H * 0.87 } : { x: f.x + face * H * 0.44, y: f.y - H * 0.7 }
      const len = def.range * K
      ent({ kind: def.fromEye ? 'laser' : 'bolt', x: origin.x, y: origin.y, vx: 0, vy: 0, r: 0, life: 0.38, len, face, nohit: true })
      if (sim && opp) {
        // the beam hurts from the caster's body outwards, so it can't whiff point-blank
        const start = f.x + face * f.width * 0.5
        const x0 = face > 0 ? start : origin.x - len
        const box = { x0, x1: face > 0 ? origin.x + len : start, y0: origin.y - 50, y1: origin.y + (def.fromEye ? 180 : 80) }
        if (game.boxHits(box, opp)) game.reportHit(f, opp, def.dmg, def.name, true, { stun: def.stun || 0, kb: 180 * face })
      }
      game.shake(def.fromEye ? 8 : 5)
      break
    }
    case 'shield':
      f.shieldT = def.shieldT
      ent({ kind: 'smith', x: f.x, y: f.y - H * 0.55, vx: 0, vy: 0, r: 0, life: def.shieldT, follow: f.side, nohit: true })
      break
    case 'whip': {
      const range = def.range * K
      ent({ kind: 'whip', tip: def.kind, x: hand.x, y: hand.y, vx: 0, vy: 0, r: 0, life: 0.3, len: range, face, nohit: true })
      if (sim && opp) {
        const x0 = face > 0 ? f.x : f.x - range
        const box = { x0, x1: x0 + range, y0: f.y - H * 0.95, y1: f.y - H * 0.3 }
        const fx = def.pull ? { pull: true } : { stun: def.stun || 0, kb: 200 * face }
        if (game.boxHits(box, opp)) game.reportHit(f, opp, def.dmg, def.name, true, fx)
      }
      break
    }
    case 'aoe': {
      const radius = def.radius * K
      ent({ kind: 'clap', x: f.x + face * 30, y: f.y - H * 0.55, vx: 0, vy: 0, r: 0, life: 0.5, radius, nohit: true })
      if (sim && opp) {
        const dx = opp.x - f.x, dy = (opp.y - opp.H * 0.5) - (f.y - H * 0.55)
        if (Math.hypot(dx, dy) < radius + opp.width) game.reportHit(f, opp, def.dmg, def.name, true, { kb: def.kb * (dx >= 0 ? 1 : -1), drain: def.drain || 0 })
      }
      game.shake(7)
      break
    }
    case 'dash':
      f.dashT = def.dashT || 0.35
      break
    case 'lunge':
      f.dashT = 0.22
      ent({ kind: 'fish', x: hand.x, y: hand.y, vx: 0, vy: 0, r: 0, life: 0.45, follow: f.side, nohit: true })
      break
  }
  for (const e of ents) game.addEntity(e)
  game.sfx?.(def.ex ? 'specialEx' : 'special', f)
  if (sim) game.relaySpecial(f, idx, ents.map((e) => e.id))
}

// --- per-frame entity simulation (all clients move them; only the owner's client resolves hits)
export function updateEntity(e, dt, game) {
  e.px = e.x; e.py = e.y
  if (e.delay > 0) { e.delay -= dt; return }
  e.t += dt
  if (e.t > e.life) { e.dead = true; return }
  if (e.follow !== undefined) {
    const f = game.fighters[e.follow]
    if (f) { e.flip = f.face; e.x = f.x + (e.kind === 'fish' ? f.face * f.H * 0.42 : 0); e.y = f.y - f.H * (e.kind === 'fish' ? 0.72 : 0.55) }
  }
  if (e.boomer && !e.back && e.t >= e.turnAt) { e.back = true; e.hitLocked = false }
  if (e.boomer && e.back) {
    const o = game.fighters[e.owner]
    const dx = o.x - e.x, dy = (o.y - o.H * 0.85) - e.y
    const d = Math.hypot(dx, dy) || 1
    const sp = Math.abs(e.def.speed) * K * 1.05
    e.vx = (dx / d) * sp; e.vy = (dy / d) * sp
    if (d < 40) { e.dead = true; o.wig = true; return }
  }
  if (e.ay) e.vy += e.ay * dt
  e.x += e.vx * dt
  e.y += e.vy * dt
  if (e.kind === 'wave') e.y = e.y0 + Math.sin(e.t * 11) * 38
  if (e.kind === 'bowl' && e.vy > 0 && e.y >= Math.min(FLOOR, e.landY ?? FLOOR) - 10) {
    e.dead = true
    game.addEntity({ id: e.id + 's', kind: 'splash', prof: e.prof, x: e.x, y: e.y + 10, vx: 0, vy: 0, r: 0, life: 0.5, t: 0, nohit: true, color: e.color, owner: e.owner })
    if (e.sim) {
      const tf = game.fighters[e.target]
      if (tf && Math.abs(tf.x - e.x) < 150 + tf.width && Math.abs(tf.y - e.y) < 160) game.reportHit(game.fighters[e.owner], tf, e.def.dmg, e.def.name, true, { slow: e.def.slow || 0 }, e.id)
    }
    return
  }
  if (e.nohit || !e.sim || e.hitLocked) return
  const tf = game.fighters[e.target]
  if (!tf) return
  const box = e.ground
    ? { x0: e.x - e.r, x1: e.x + e.r, y0: e.y - 55, y1: e.y + 5 }
    : { x0: e.x - e.r, x1: e.x + e.r, y0: e.y - e.r, y1: e.y + e.r }
  if (!game.boxHits(box, tf)) return
  if (tf.shieldT > 0 && e.target !== e.owner && !e.ground) {
    // Smith chart shield: total reflection
    e.vx = -e.vx * 1.1; e.vy = -e.vy
    e.target = e.owner
    e.boomer = false
    game.popup(tf.x, tf.y - tf.H - 30, '|Γ| = 1', 0x3fd0ff)
    return
  }
  e.hits++
  e.hitLocked = true
  if (e.hits >= e.maxHits) e.dead = true
  const fx = {}
  const d = e.def
  if (d.stun) fx.stun = d.stun
  if (d.drain) fx.drain = d.drain
  if (d.kb) fx.kb = d.kb * Math.sign(e.vx || 1)
  else fx.kb = 140 * Math.sign(e.vx || 1)
  game.reportHit(game.fighters[e.owner], tf, d.dmg, d.name, true, fx, e.id)
  if (d.paper) game.attachFx(tf, 'disco', d.stun || 1)
}

// --- drawing
export function drawEntity(g, e, spriteDrawn = false) {
  if (e.delay > 0) return
  const c = e.color ?? 0xffffff
  const s = Math.sign(e.vx || e.face || 1)
  switch (e.kind) {
    case 'controller': {
      glow(g, e.x, e.y, 34, c)
      const a = e.t * 14
      rot(g, e.x, e.y, a, [[-26, -10], [26, -10], [30, 12], [10, 8], [-10, 8], [-30, 12]], 0x111122, c)
      g.circle(e.x + Math.cos(a) * 12, e.y + Math.sin(a) * 12, 4).fill(c)
      break
    }
    case 'perceptron':
      glow(g, e.x, e.y, 34, c)
      for (const dy of [-18, 0, 18]) g.moveTo(e.x - s * 34, e.y + dy).lineTo(e.x, e.y).stroke({ width: 6, color: c })
      g.circle(e.x, e.y, 13).fill(0x000000).circle(e.x, e.y, 13).stroke({ width: 6, color: c })
      g.moveTo(e.x, e.y).lineTo(e.x + s * 24, e.y).stroke({ width: 6, color: c })
      break
    case 'notice':
      glow(g, e.x, e.y, 36, 0xff7af5)
      rot(g, e.x, e.y, Math.sin(e.t * 9) * 0.25, [[-22, -28], [22, -28], [22, 28], [-22, 28]], 0xffffff, 0xff7af5)
      for (let i = 0; i < 4; i++) g.moveTo(e.x - 14, e.y - 14 + i * 9).lineTo(e.x + 14, e.y - 14 + i * 9).stroke({ width: 6, color: 0x7a3a7a })
      g.rect(e.x - 14, e.y - 24, 28, 6).fill(0xe5484d)
      break
    case 'ram':
      glow(g, e.x, e.y, 30, c)
      rot(g, e.x, e.y, e.t * 18, [[-30, -8], [30, -8], [30, 8], [-30, 8]], 0x0a3d2f, c)
      break
    case 'star': {
      glow(g, e.x, e.y, 26, 0x7cff6b)
      const pts = []
      for (let i = 0; i < 6; i++) {
        const a = e.t * 20 + (i * Math.PI) / 3
        pts.push([e.x + Math.cos(a) * 20, e.y + Math.sin(a) * 20], [e.x + Math.cos(a + 0.5) * 7, e.y + Math.sin(a + 0.5) * 7])
      }
      g.poly(pts.flat()).fill(0x1a2a18).stroke({ width: 6, color: 0x7cff6b })
      g.circle(e.x, e.y, 4).fill(0x7cff6b)
      break
    }
    case 'wave': {
      glow(g, e.x, e.y, 40, c)
      g.moveTo(e.x - s * 90, e.y0 + Math.sin((e.t - 0.08) * 11) * 38)
      for (let i = 0; i <= 18; i++) {
        const k = i / 18
        g.lineTo(e.x - s * 90 * (1 - k), e.y0 + Math.sin((e.t - 0.08 * (1 - k)) * 11) * 38)
      }
      g.stroke({ width: 6, color: c, cap: 'butt' })
      g.circle(e.x, e.y, 9).fill(0xffffff)
      break
    }
    case 'ripple':
      for (let i = 0; i < 3; i++) {
        const r = e.r * (0.45 + 0.28 * i) + Math.sin(e.t * 8 + i) * 6
        g.ellipse(e.x, e.y, r * 0.55, r).stroke({ width: 6 - i, color: c, alpha: 0.8 - i * 0.2 })
      }
      break
    case 'bowl':
      glow(g, e.x, e.y, 30, c)
      g.ellipse(e.x, e.y, 28, 14).fill(0xff8a1f)
      g.moveTo(e.x - 28, e.y).arc(e.x, e.y, 28, Math.PI, 0, true).fill(0xffffff)
      break
    case 'splash': {
      const k = e.t / e.life
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + (i / 8) * Math.PI
        g.circle(e.x + Math.cos(a) * 110 * k, e.y + Math.sin(a) * 70 * k - 10, 10 * (1 - k)).fill({ color: 0xff8a1f, alpha: 1 - k })
      }
      break
    }
    case 'wig': {
      const a = e.t * 16
      glow(g, e.x, e.y, 32, 0x7cff6b)
      rot(g, e.x, e.y, a, [[-30, 6], [-26, -10], [-10, -20], [12, -20], [28, -8], [30, 6], [10, 0], [-10, 0]], 0x000000, 0x7cff6b)
      break
    }
    case 'quake':
      for (let i = 0; i < 5; i++) {
        const x = e.x - s * i * 26
        const h = (5 - i) * 13 + Math.sin(e.t * 30 + i) * 6
        g.poly([x - 16, e.y, x, e.y - h, x + 16, e.y]).fill({ color: 0x5a4135 }).stroke({ width: 6, color: c, alpha: 0.9 })
      }
      glow(g, e.x, e.y - 20, 50, c)
      break
    case 'bolt': {
      const k = 1 - e.t / e.life
      for (const [w, col, al] of [[24, c, 0.4 * k], [12, c, k], [4, 0xffffff, k]]) {
        g.moveTo(e.x, e.y)
        const n = 12
        for (let i = 1; i <= n; i++) g.lineTo(e.x + e.face * e.len * (i / n), e.y + (i < n ? (Math.random() - 0.5) * 60 : 0))
        g.stroke({ width: w, color: col, alpha: al, join: 'miter' })
      }
      // Yagi-Uda antenna in hand
      g.moveTo(e.x - e.face * 10, e.y).lineTo(e.x + e.face * 46, e.y).stroke({ width: 6, color: 0xd6f6ff })
      for (let i = 0; i < 4; i++) g.moveTo(e.x + e.face * i * 13, e.y - 14 + i).lineTo(e.x + e.face * i * 13, e.y + 14 - i).stroke({ width: 6, color: 0xd6f6ff })
      break
    }
    case 'laser': {
      const k = 1 - e.t / e.life
      const x1 = e.x + e.face * e.len, y1 = e.y + 110
      g.moveTo(e.x, e.y).lineTo(x1, y1).stroke({ width: 36 * k + 12, color: c, alpha: 0.45 })
      g.moveTo(e.x, e.y).lineTo(x1, y1).stroke({ width: 18 * k + 6, color: c })
      g.moveTo(e.x, e.y).lineTo(x1, y1).stroke({ width: 6 * k + 3, color: 0xfff4ee })
      g.circle(e.x, e.y, 16 * k + 5).fill(0xffffff)
      break
    }
    case 'smith': {
      const r = 88 + Math.sin(e.t * 6) * 3
      const fade = Math.min(1, (e.life - e.t) * 3)
      g.circle(e.x, e.y, r).fill({ color: 0x3fd0ff, alpha: 0.12 * fade }).circle(e.x, e.y, r).stroke({ width: 6, color: 0x3fd0ff, alpha: fade })
      for (const k of [0.33, 0.6]) g.circle(e.x + r * k, e.y, r * (1 - k)).stroke({ width: 6, color: 0x9fe8ff, alpha: 0.8 * fade })
      g.moveTo(e.x - r, e.y).lineTo(e.x + r, e.y).stroke({ width: 6, color: 0x9fe8ff, alpha: 0.8 * fade })
      for (const sgn of [1, -1]) g.moveTo(e.x + r, e.y).arc(e.x + r, e.y + sgn * r, r, sgn > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, sgn > 0).stroke({ width: 6, color: 0x9fe8ff, alpha: 0.6 * fade })
      break
    }
    case 'whip': {
      const k = e.t / e.life
      const len = e.len * Math.min(1, k * 2.2)
      const cable = e.tip === 'controller'
      g.moveTo(e.x, e.y).quadraticCurveTo(e.x + e.face * len * 0.5, e.y - 60 * (1 - k), e.x + e.face * len, e.y + 10)
        .stroke({ width: cable ? 6 : 12, color: cable ? 0x222233 : c, cap: 'butt' })
      if (!spriteDrawn && k > 0.4) g.circle(e.x + e.face * len, e.y + 10, 16 * (1 - k) + 4).fill({ color: 0xffffff, alpha: 1 - k })
      break
    }
    case 'bicycle':
      for (const dx of [-45, 45]) g.circle(e.x + dx, e.y + 10, 30).stroke({ width: 6, color: 0x222222 })
      g.moveTo(e.x - 45, e.y + 10).lineTo(e.x, e.y - 30).lineTo(e.x + 45, e.y + 10).stroke({ width: 6, color: c })
      break
    case 'gpu':
      rot(g, e.x, e.y, e.t * 14, [[-40, -14], [40, -14], [40, 14], [-40, 14]], 0x0b1f19, c)
      break
    case 'clap': {
      const k = e.t / e.life
      g.circle(e.x, e.y, e.radius * k).stroke({ width: 10 * (1 - k) + 2, color: c, alpha: 1 - k })
      // 3x3 convolution kernel grid
      const sz = 22
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) g.rect(e.x + i * sz - sz / 2, e.y + j * sz - sz / 2 - 120 * k, sz - 3, sz - 3).fill({ color: c, alpha: (1 - k) * (i === 0 && j === 0 ? 1 : 0.5) })
      break
    }
    case 'fish': {
      const sx = Math.sign(e.vx) || 1
      const f = e.flip ?? 1
      g.ellipse(e.x + 30 * f, e.y, 36, 13).fill(0xbfe3ff).stroke({ width: 6, color: 0x24425a })
      g.poly([e.x + 60 * f, e.y, e.x + 80 * f, e.y - 16, e.x + 80 * f, e.y + 16]).fill(0xbfe3ff)
      void sx
      break
    }
  }
}

function glow(g, x, y, r, c) {
  g.circle(x, y, r).fill({ color: c, alpha: 0.18 })
}

function rot(g, x, y, a, pts, fill, stroke) {
  const ca = Math.cos(a), sa = Math.sin(a)
  g.poly(pts.flatMap(([px, py]) => [x + px * ca - py * sa, y + px * sa + py * ca])).fill(fill).stroke({ width: 6, color: stroke })
}

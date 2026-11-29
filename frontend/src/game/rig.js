// Procedural silhouette rig. Poses use IK targets in "H units" (fractions of standing height).
// Local coords: x forward (facing direction), y up from the floor.

const L = { thigh: 0.245, shin: 0.235, upper: 0.17, fore: 0.16, torso: 0.29, neck: 0.035, head: 0.08 }

const G = { lean: 0.08, hip: 0.45, head: 0, fh: [0.17, 0.06], bh: [0.1, 0.1], ff: [0.13, 0], bf: [-0.13, 0] }
const P = (o) => ({ ...G, ...o })

const POSES = {
  guard: G,
  guard2: P({ hip: 0.437, fh: [0.17, 0.035], bh: [0.1, 0.08] }),
  w1: P({ ff: [0.2, 0], bf: [-0.16, 0], hip: 0.445 }),
  w2: P({ ff: [0.02, 0.08], bf: [0.0, 0], hip: 0.47 }),
  w3: P({ ff: [-0.16, 0], bf: [0.2, 0], hip: 0.445 }),
  w4: P({ ff: [0.0, 0], bf: [0.02, 0.08], hip: 0.47 }),
  jump: P({ lean: 0.15, ff: [0.13, 0.17], bf: [-0.07, 0.12], fh: [0.12, 0.13], bh: [0.04, 0.16] }),
  fall: P({ lean: 0.05, ff: [0.12, 0.05], bf: [-0.1, 0.03], fh: [0.15, 0.16], bh: [0.0, 0.2] }),
  punch: P({ lean: 0.24, hip: 0.43, fh: [0.44, 0.05], bh: [0.05, 0.08], ff: [0.19, 0], bf: [-0.16, 0] }),
  punchWind: P({ lean: 0.02, fh: [0.08, 0.04], bh: [0.12, 0.1] }),
  kickCh: P({ lean: -0.05, hip: 0.47, ff: [0.2, 0.3], bf: [-0.05, 0] }),
  kick: P({ lean: -0.32, hip: 0.47, ff: [0.52, 0.42], bf: [-0.08, 0], fh: [0.12, 0.1], bh: [-0.06, 0.04], head: -0.1 }),
  crouch: P({ hip: 0.25, lean: 0.32, ff: [0.18, 0], bf: [-0.15, 0], fh: [0.16, 0.02], bh: [0.1, 0.05] }),
  block: P({ lean: -0.02, hip: 0.44, fh: [0.11, 0.23], bh: [0.07, 0.19] }),
  hit: P({ lean: -0.35, head: -0.35, fh: [-0.05, -0.1], bh: [-0.12, 0.02], ff: [0.13, 0], bf: [-0.18, 0] }),
  stunA: P({ lean: 0.18, head: 0.35, hip: 0.43, fh: [0.05, -0.27], bh: [-0.02, -0.27] }),
  stunB: P({ lean: -0.08, head: 0.25, hip: 0.44, fh: [0.08, -0.25], bh: [0.0, -0.27] }),
  ko: P({ rot: -1.5, lean: 0, hip: 0.47, ff: [0.1, 0], bf: [-0.04, 0.02], fh: [-0.08, 0.26], bh: [0.03, 0.27], head: 0.1 }),
  victory: P({ lean: 0, hip: 0.47, fh: [0.04, 0.43], bh: [0.1, 0.04], ff: [0.11, 0], bf: [-0.1, 0] }),
  victory2: P({ lean: 0.02, hip: 0.455, fh: [0.08, 0.41], bh: [0.1, 0.06], ff: [0.11, 0], bf: [-0.1, 0] }),
  throwWind: P({ lean: -0.08, fh: [-0.22, 0.16], bh: [0.15, 0.08] }),
  throw: P({ lean: 0.26, hip: 0.43, fh: [0.43, 0.1], bh: [-0.05, 0.02], ff: [0.2, 0], bf: [-0.16, 0] }),
  beam: P({ lean: 0.1, fh: [0.44, 0.07], bh: [0.4, 0.03], ff: [0.18, 0], bf: [-0.18, 0] }),
  eye: P({ lean: 0.18, head: 0.2, fh: [0.14, 0.02], bh: [0.08, 0.05], ff: [0.18, 0], bf: [-0.18, 0] }),
  stompUp: P({ hip: 0.47, ff: [0.16, 0.36], lean: -0.05, fh: [0.12, 0.2], bh: [-0.05, 0.2] }),
  stomp: P({ hip: 0.36, lean: 0.28, ff: [0.22, 0], bf: [-0.18, 0], fh: [0.25, -0.1], bh: [0.15, -0.1] }),
  clapWide: P({ fh: [0.02, 0.33], bh: [-0.2, 0.28], lean: -0.05 }),
  clap: P({ fh: [0.3, 0.06], bh: [0.29, 0.06], lean: 0.15 }),
  shield: P({ fh: [0.37, 0.13], bh: [0.2, 0.12], lean: 0.05 }),
  dash: P({ lean: 0.5, hip: 0.4, fh: [0.32, -0.04], bh: [0.26, 0.0], ff: [0.2, 0], bf: [-0.26, 0.05] }),
  whipUp: P({ lean: -0.1, fh: [-0.1, 0.36], bh: [0.05, 0.1] }),
  whip: P({ lean: 0.22, fh: [0.45, 0.18], bh: [0.0, 0.05], ff: [0.2, 0], bf: [-0.15, 0] }),
  lunge: P({ lean: 0.4, hip: 0.4, fh: [0.46, 0.08], bh: [0.0, 0.05], ff: [0.26, 0], bf: [-0.22, 0] }),
}

// anim: { loop, dur, keys: [[t, poseName]] }
export const ANIMS = {
  idle: { loop: true, dur: 1.2, keys: [[0, 'guard'], [0.6, 'guard2'], [1.2, 'guard']] },
  walk: { loop: true, dur: 0.66, keys: [[0, 'w1'], [0.165, 'w2'], [0.33, 'w3'], [0.495, 'w4'], [0.66, 'w1']] },
  jump: { loop: false, dur: 0.4, keys: [[0, 'jump'], [0.4, 'fall']] },
  punch: { loop: false, dur: 0.32, keys: [[0, 'punchWind'], [0.08, 'punch'], [0.17, 'punch'], [0.32, 'guard']] },
  kick: { loop: false, dur: 0.48, keys: [[0, 'guard'], [0.1, 'kickCh'], [0.16, 'kick'], [0.28, 'kick'], [0.48, 'guard']] },
  airkick: { loop: false, dur: 0.4, keys: [[0, 'jump'], [0.1, 'kick'], [0.3, 'kick'], [0.4, 'fall']] },
  crouch: { loop: false, dur: 0.1, keys: [[0, 'guard'], [0.1, 'crouch']] },
  block: { loop: false, dur: 0.08, keys: [[0, 'guard'], [0.08, 'block']] },
  hit: { loop: false, dur: 0.3, keys: [[0, 'hit'], [0.18, 'hit'], [0.3, 'guard']] },
  stun: { loop: true, dur: 0.9, keys: [[0, 'stunA'], [0.45, 'stunB'], [0.9, 'stunA']] },
  ko: { loop: false, dur: 0.55, keys: [[0, 'hit'], [0.2, 'hit'], [0.55, 'ko']] },
  victory: { loop: true, dur: 0.8, keys: [[0, 'victory'], [0.4, 'victory2'], [0.8, 'victory']] },
  throw: { loop: false, dur: 0.42, keys: [[0, 'throwWind'], [0.16, 'throwWind'], [0.24, 'throw'], [0.42, 'guard']] },
  beam: { loop: false, dur: 0.6, keys: [[0, 'throwWind'], [0.15, 'beam'], [0.5, 'beam'], [0.6, 'guard']] },
  eye: { loop: false, dur: 0.65, keys: [[0, 'guard'], [0.15, 'eye'], [0.55, 'eye'], [0.65, 'guard']] },
  stomp: { loop: false, dur: 0.5, keys: [[0, 'guard'], [0.15, 'stompUp'], [0.24, 'stomp'], [0.38, 'stomp'], [0.5, 'guard']] },
  clap: { loop: false, dur: 0.5, keys: [[0, 'guard'], [0.14, 'clapWide'], [0.22, 'clap'], [0.38, 'clap'], [0.5, 'guard']] },
  shield: { loop: false, dur: 0.4, keys: [[0, 'guard'], [0.12, 'shield'], [0.32, 'shield'], [0.4, 'guard']] },
  dash: { loop: true, dur: 0.2, keys: [[0, 'dash'], [0.2, 'dash']] },
  climb: { loop: true, dur: 0.6, keys: [[0, 'jump'], [0.3, 'fall'], [0.6, 'jump']] },
  whip: { loop: false, dur: 0.5, keys: [[0, 'whipUp'], [0.18, 'whipUp'], [0.26, 'whip'], [0.4, 'whip'], [0.5, 'guard']] },
  lunge: { loop: false, dur: 0.45, keys: [[0, 'punchWind'], [0.12, 'lunge'], [0.32, 'lunge'], [0.45, 'guard']] },
}

const BUILD = {
  average: { arm: 0.055, leg: 0.07, torso: 0.15 },
  bulky: { arm: 0.088, leg: 0.098, torso: 0.23 },
  round: { arm: 0.062, leg: 0.078, torso: 0.17 },
  tall: { arm: 0.05, leg: 0.064, torso: 0.135 },
  skinny: { arm: 0.04, leg: 0.05, torso: 0.11 },
  slim: { arm: 0.046, leg: 0.058, torso: 0.12 },
}

const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
const lerp2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]

export function samplePose(animName, time) {
  const an = ANIMS[animName] || ANIMS.idle
  let t = an.loop ? ((time % an.dur) + an.dur) % an.dur : Math.min(Math.max(time, 0), an.dur)
  const k = an.keys
  let i = 0
  while (i < k.length - 2 && t > k[i + 1][0]) i++
  const [t0, n0] = k[i]
  const [t1, n1] = k[Math.min(i + 1, k.length - 1)]
  const u = t1 > t0 ? smooth(Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))) : 0
  const a = POSES[n0], b = POSES[n1]
  return {
    lean: lerp(a.lean, b.lean, u), hip: lerp(a.hip, b.hip, u), head: lerp(a.head || 0, b.head || 0, u),
    rot: lerp(a.rot || 0, b.rot || 0, u),
    fh: lerp2(a.fh, b.fh, u), bh: lerp2(a.bh, b.bh, u), ff: lerp2(a.ff, b.ff, u), bf: lerp2(a.bf, b.bf, u),
  }
}

// two-bone IK in local (x fwd, y up) space. prefer: 'fwd' (knee forward) or 'down' (elbow down)
function ik(root, target, a, b, prefer) {
  let dx = target[0] - root[0], dy = target[1] - root[1]
  let d = Math.hypot(dx, dy)
  const max = a + b - 1e-4
  if (d > max) { dx *= max / d; dy *= max / d; d = max }
  d = Math.max(d, Math.abs(a - b) + 1e-4)
  const base = Math.atan2(dy, dx)
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosA)))
  const c1 = [root[0] + Math.cos(base + alpha) * a, root[1] + Math.sin(base + alpha) * a]
  const c2 = [root[0] + Math.cos(base - alpha) * a, root[1] + Math.sin(base - alpha) * a]
  const mid = prefer === 'fwd' ? (c1[0] > c2[0] ? c1 : c2) : (c1[1] < c2[1] ? c1 : c2)
  return [mid, [root[0] + dx, root[1] + dy]]
}

// Build skeleton joints in local H units.
export function skeleton(pose) {
  const hip = [0, pose.hip]
  const sh = [Math.sin(pose.lean) * L.torso, pose.hip + Math.cos(pose.lean) * L.torso]
  const hd = pose.lean * 0.6 + pose.head
  const neck = [sh[0] + Math.sin(hd) * L.neck, sh[1] + Math.cos(hd) * L.neck]
  const head = [neck[0] + Math.sin(hd) * L.head, neck[1] + Math.cos(hd) * L.head]
  const [fk, ff] = ik(hip, pose.ff, L.thigh, L.shin, 'fwd')
  const [bk, bf] = ik(hip, pose.bf, L.thigh, L.shin, 'fwd')
  const fhT = [sh[0] + pose.fh[0], sh[1] + pose.fh[1]]
  const bhT = [sh[0] + pose.bh[0], sh[1] + pose.bh[1]]
  const [fe, fh] = ik(sh, fhT, L.upper, L.fore, 'down')
  const [be, bh] = ik(sh, bhT, L.upper, L.fore, 'down')
  return { hip, sh, neck, head, hd, fk, ff, bk, bf, fe, fh, be, bh }
}

// Draw a fighter. g: PIXI.Graphics (cleared by caller). opts: { x, y, face, H, prof, anim, time, alpha, flash, wig }
export function drawFighter(g, opts) {
  const { x, y, face, H, prof, flash = 0 } = opts
  const pose = samplePose(opts.anim, opts.time)
  const s = skeleton(pose)
  const B = BUILD[prof.build] || BUILD.average
  const rot = pose.rot
  const cr = Math.cos(rot), sr = Math.sin(rot)
  const lift = rot ? Math.abs(Math.sin(rot)) * B.torso * 0.5 * H : 0
  const W = (p) => {
    // rotate around feet origin, then to world
    const lx = p[0] * cr - p[1] * sr
    const ly = p[0] * sr + p[1] * cr
    return [x + face * lx * H, y - ly * H + lift * 0]
  }
  const prims = []
  const line = (pts, w) => prims.push({ k: 'l', pts: pts.map(W), w: w * H })
  const circ = (p, r) => prims.push({ k: 'c', p: W(p), r: r * H })
  const poly = (pts) => prims.push({ k: 'p', pts: pts.map(W) })
  const ell = (p, rx, ry) => prims.push({ k: 'e', p: W(p), rx: rx * H, ry: ry * H })

  const look = prof.look || {}
  const t = opts.time || 0
  const foot = (ankle, w) => line([ankle, [ankle[0] + 0.07, ankle[1] - 0.005]], w * 0.75)

  // hair behind
  if (look.longHair) {
    const h = s.head, sw = Math.sin(t * 3) * 0.015
    poly([[h[0] - 0.02, h[1] + 0.07], [h[0] - 0.09, h[1] + 0.02], [h[0] - 0.12 + sw, h[1] - 0.14], [h[0] - 0.09 + sw, h[1] - 0.27],
      [h[0] - 0.03, h[1] - 0.2], [h[0], h[1] - 0.04]])
  }
  // back limbs
  line([s.sh, s.be, s.bh], B.arm)
  circ(s.bh, B.arm * 0.62)
  line([s.hip, s.bk, s.bf], B.leg)
  foot(s.bf, B.leg)
  // torso
  line([s.hip, s.sh], B.torso)
  if (look.belly) ell([s.hip[0] * 0.4 + s.sh[0] * 0.6 + 0.06, s.hip[1] + 0.12], 0.13, 0.12)
  if (look.chunni || prof.build === 'slim') {
    const hx = s.hip[0], hy = s.hip[1]
    poly([[hx - 0.085, hy + 0.02], [hx + 0.085, hy + 0.02], [hx + 0.11, hy - 0.13], [hx - 0.11, hy - 0.13]]) // kurti
  }
  line([s.sh, s.neck], B.arm * 1.1)
  // front leg
  line([s.hip, s.fk, s.ff], B.leg)
  foot(s.ff, B.leg)
  // head
  const h = s.head, hd = s.hd
  circ(h, L.head)
  if (look.helmet) {
    poly(arc(h, L.head * 1.25, Math.PI * 0.05 - hd, Math.PI * 0.95 - hd, 10).concat([[h[0] - 0.1, h[1] - 0.005], [h[0] + 0.1, h[1] - 0.005]]))
  }
  if (look.spiky) {
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.3 + i * 0.15) - hd
      const p0 = [h[0] + Math.cos(a) * L.head * 0.8, h[1] + Math.sin(a) * L.head * 0.8]
      const p1 = [h[0] + Math.cos(a + 0.08) * L.head * 1.55, h[1] + Math.sin(a + 0.08) * L.head * 1.55]
      const p2 = [h[0] + Math.cos(a + 0.28) * L.head * 0.8, h[1] + Math.sin(a + 0.28) * L.head * 0.8]
      poly([p0, p1, p2])
    }
  }
  if (look.bun) circ([h[0] - 0.045, h[1] + 0.075], 0.035)
  if (look.tuft && opts.wig !== false) {
    poly([[h[0] - 0.07, h[1] + 0.03], [h[0] - 0.05, h[1] + 0.1], [h[0] + 0.02, h[1] + 0.105], [h[0] + 0.075, h[1] + 0.07], [h[0] + 0.02, h[1] + 0.06]])
  }
  if (look.longHair) poly(arc(h, L.head * 1.12, Math.PI * 0.15, Math.PI * 1.05, 9).concat([[h[0], h[1] + 0.02]]))
  // front arm
  line([s.sh, s.fe, s.fh], B.arm)
  circ(s.fh, B.arm * 0.62)
  if (look.collar) {
    poly([[s.neck[0] - 0.035, s.neck[1] - 0.01], [s.neck[0] + 0.045, s.neck[1] - 0.012], [s.neck[0] + 0.005, s.neck[1] - 0.06]])
  }

  // outline pass (accent) then fill pass (black)
  const rim = prof.accent
  for (const pass of [0, 1]) {
    const pad = pass === 0 ? H * 0.011 : 0
    const col = pass === 0 ? rim : (flash > 0 ? 0xffffff : 0x000000)
    const alpha = pass === 0 ? 0.85 : 1
    for (const pr of prims) {
      if (pr.k === 'l') {
        g.moveTo(pr.pts[0][0], pr.pts[0][1])
        for (let i = 1; i < pr.pts.length; i++) g.lineTo(pr.pts[i][0], pr.pts[i][1])
        g.stroke({ width: pr.w + pad * 2, color: col, alpha, cap: 'round', join: 'round' })
      } else if (pr.k === 'c') {
        g.circle(pr.p[0], pr.p[1], pr.r + pad).fill({ color: col, alpha })
      } else if (pr.k === 'e') {
        g.ellipse(pr.p[0], pr.p[1], pr.rx + pad, pr.ry + pad).fill({ color: col, alpha })
      } else if (pr.k === 'p') {
        g.poly(pr.pts.flat())
        if (pad) g.stroke({ width: pad * 2, color: col, alpha, join: 'round' })
        g.fill({ color: col, alpha })
      }
    }
  }
  // details on top: glowing eye, glasses glint, chunni
  const eyeP = W([h[0] + Math.cos(hd) * 0.045 + Math.sin(hd) * 0.0, h[1] + 0.01 - Math.sin(hd) * 0.04])
  const eyeCol = look.eyepatch ? 0xff2a1a : rim
  g.circle(eyeP[0], eyeP[1], H * (look.eyepatch ? 0.017 : 0.011)).fill({ color: eyeCol })
  if (look.eyepatch) g.circle(eyeP[0], eyeP[1], H * 0.03).fill({ color: 0xff2a1a, alpha: 0.25 })
  if (look.glasses) {
    g.circle(eyeP[0], eyeP[1], H * 0.02).stroke({ width: H * 0.006, color: rim })
  }
  if (look.chunni) {
    const a = W([s.sh[0] + 0.03, s.sh[1] - 0.02])
    const sw = Math.sin(t * 4) * 0.03
    const b = W([s.sh[0] - 0.16, s.sh[1] - 0.06 + sw])
    const c = W([s.sh[0] - 0.24, s.sh[1] - 0.2 + sw])
    g.moveTo(a[0], a[1]).quadraticCurveTo(b[0], b[1], c[0], c[1]).stroke({ width: H * 0.03, color: rim, cap: 'round' })
  }
  // return handy world points for effects
  return { hand: W(s.fh), eye: eyeP, head: W(h), chest: W([s.sh[0] * 0.7, (s.sh[1] + s.hip[1]) / 2]) }
}

function arc(c, r, a0, a1, n) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n)
    pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r])
  }
  return pts
}

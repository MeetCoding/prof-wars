// Presentation only (never networked): squash/stretch, lean, recoil tilt, turn squeeze,
// stride-locked walk cycle, jump frame from vertical speed, landing crouch and dust cues.
// Works from positions alone, so local, bot and remote fighters all look the same.

const K = 520 // spring stiffness
const C = 22 // spring damping

export class Presence {
  constructor() {
    this.sx = 1; this.sy = 1; this.vsx = 0; this.vsy = 0
    this.rot = 0; this.recoil = 0
    this.lastX = null; this.lastY = null; this.vx = 0; this.vy = 0
    this.air = false; this.face = null; this.act = null
    this.walkPhase = 0
    this.landT = 0
    this.events = [] // 'land' | 'jump' | 'skid' | 'bounce', consumed by the game for dust
  }

  update(f, dt) {
    if (dt <= 0) return this
    if (this.lastX === null) { this.lastX = f.x; this.lastY = f.y; this.face = f.face }
    const vx = (f.x - this.lastX) / dt
    const vy = (f.y - this.lastY) / dt
    this.vx += (vx - this.vx) * Math.min(1, dt * 20)
    this.vy = vy
    this.lastX = f.x; this.lastY = f.y

    const air = !f.onGround && !f.climbing
    if (this.air && !air) {
      // landed: squash, a short crouch frame and a puff of dust
      const hard = Math.min(1, Math.max(0, this.fallV / 1800))
      this.sy = 1 - 0.1 - 0.12 * hard; this.sx = 1 + 0.08 + 0.1 * hard
      this.landT = 0.06 + 0.06 * hard
      this.events.push(f.act === 'ko' ? 'bounce' : 'land')
    } else if (!this.air && air && vy < -500) {
      this.sy = 1.14; this.sx = 0.9 // take-off stretch
      this.events.push('jump')
    }
    if (air) this.fallV = Math.max(0, vy)
    this.air = air

    // turn squeeze
    if (this.face !== null && f.face !== this.face) { this.sx = 0.62; this.events.push('skid') }
    this.face = f.face

    // hit recoil tilt (top of the body snaps away from the hit)
    if (f.act !== this.act && (f.act === 'hit' || f.act === 'ko')) this.recoil = -0.16 * f.face
    this.act = f.act
    this.recoil *= Math.exp(-dt * 9)

    // squash/stretch spring back to 1 (semi-implicit, in small steps so slow frames stay stable)
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      this.vsx += (-K * (this.sx - 1) - C * this.vsx) * h
      this.vsy += (-K * (this.sy - 1) - C * this.vsy) * h
      this.sx += this.vsx * h
      this.sy += this.vsy * h
    }

    // lean into ground movement (pivot is the feet)
    const lean = f.onGround && f.act !== 'ko' ? Math.max(-1, Math.min(1, this.vx / 650)) * 0.07 : Math.max(-1, Math.min(1, this.vx / 900)) * 0.04
    this.rot += (lean + this.recoil - this.rot) * Math.min(1, dt * 14)

    // stride-locked walk: one 8-frame cycle per ~0.95 H of ground covered
    if (f.onGround) this.walkPhase += (this.vx * f.face * dt) / (f.H * 0.95)
    this.landT = Math.max(0, this.landT - dt)
    return this
  }

  // frame override for the sprite sheet: returns [animName, frameIndex] or null
  frameFor(f, anim, frames) {
    if (anim === 'walk') {
      const n = frames.walk?.length || 1
      return ['walk', ((Math.floor(this.walkPhase * n) % n) + n) % n]
    }
    if (anim === 'jump' && frames.jump) {
      const n = frames.jump.length
      const t = Math.max(0, Math.min(1, (this.vy + 1500) / 3000))
      return ['jump', Math.round(t * (n - 1))]
    }
    if (this.landT > 0 && (anim === 'idle' || anim === 'walk') && frames.crouch) return ['crouch', Math.min(1, frames.crouch.length - 1)]
    return null
  }
}

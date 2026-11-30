// Training mode (TASKS.md 8.1): an endless room with a configurable dummy, record / playback,
// a hitbox and frame-data overlay, and an input display.
import { MOVES } from './moves.js'

export const DUMMY_MODES = [
  ['stand', 'Stand'], ['crouch', 'Crouch'], ['block', 'Block all'], ['jump', 'Jump'], ['cpu', 'Fight back'], ['playback', 'Playback'],
]
const ICON = { punch: 'LP', hpunch: 'HP', kick: 'LK', hkick: 'HK', throw: 'THR', s1: 'S1', s2: 'S2', ex1: 'EX1', ex2: 'EX2', super: 'SUP', jump: '↑', down: '↓', parry: 'BLK', tapLeft: '←', tapRight: '→' }
const REC_MAX = 6 // seconds

export class Trainer {
  constructor(game) {
    this.game = game
    this.mode = 'stand'
    this.boxes = true
    this.rec = null // { frames: [], t } while recording
    this.tape = null // recorded inputs for the dummy
    this.playI = 0
    this.inputs = []
    this.jumpT = 0
    this.publish()
  }

  publish(extra = {}) {
    const H = this.game.hud
    H.training = { mode: this.mode, boxes: this.boxes, rec: !!this.rec, tape: !!this.tape, inputs: this.inputs.slice(-10), fdata: H.training?.fdata, ...extra }
    this.game.hudVersion++
  }

  setMode(m) { this.mode = m; this.playI = 0; this.publish() }
  toggleBoxes() { this.boxes = !this.boxes; this.publish() }
  // record: you drive the dummy for up to 6 s; stop to save the tape, then pick Playback
  toggleRecord() {
    if (this.rec) { this.tape = this.rec.frames; this.rec = null; this.mode = 'playback'; this.playI = 0 }
    else this.rec = { frames: [], t: 0 }
    this.publish()
  }

  // every step: my input (for the display and recording)
  myInput(inp, dt) {
    const p = Object.keys(inp.pressed || {}).filter((k) => ICON[k])
    if (p.length) {
      this.inputs.push(p.map((k) => ICON[k]).join('+'))
      if (this.inputs.length > 10) this.inputs.shift()
      this.publish()
    }
    if (this.rec) {
      this.rec.frames.push({ ...inp, pressed: { ...inp.pressed } })
      this.rec.t += dt
      if (this.rec.t >= REC_MAX) this.toggleRecord()
    }
  }

  // while recording, the player controls the dummy instead
  get recording() { return !!this.rec }

  dummyInput(dt, bot) {
    const g = this.game, f = g.them
    if (!g.fighting) return { pressed: {} }
    const atk = ['punch', 'kick', 'hpunch', 'hkick', 'airkick', 'special', 'throw', 'super'].includes(g.me.act)
    switch (this.mode) {
      case 'crouch': return { down: true, pressed: {} }
      case 'block': return { block: atk || g.entities.some((e) => !e.nohit && e.owner === g.me.side), pressed: {} }
      case 'jump':
        this.jumpT -= dt
        if (this.jumpT <= 0 && f.onGround) { this.jumpT = 1.1; return { jump: true, pressed: { jump: true } } }
        return { jump: !f.onGround && f.vy < 0, pressed: {} }
      case 'cpu': return bot.read(dt, g)
      case 'playback': {
        if (!this.tape?.length) return { pressed: {} }
        const fr = this.tape[this.playI % this.tape.length]
        this.playI++
        return fr
      }
      default: return { pressed: {} }
    }
  }

  // frame data for the move that just connected (from the player)
  hit(m) {
    const g = this.game
    if (m.from !== g.me.side) return
    const d = MOVES[m.move]
    const name = d ? d.name : m.move
    const adv = d ? (m.blocked ? d.onBlock : d.onHit) : null
    const fdata = { name, startup: d?.startup, adv, blocked: !!m.blocked, dmg: Math.round(m.amount * 10) / 10, combo: g.me.combo || 1 }
    this.game.hud.training = { ...this.game.hud.training, fdata }
    this.game.hudVersion++
  }

  // hurtboxes (green) and the active hitbox (red) for both fighters
  drawBoxes(gfx) {
    if (!this.boxes) return
    for (const f of this.game.fighters) {
      const hb = f.hurtbox()
      gfx.rect(hb.x0, hb.y0, hb.x1 - hb.x0, hb.y1 - hb.y0).stroke({ width: 3, color: 0x4dff7a, alpha: 0.9 })
      const m = MOVES[f.act]
      if (m && f.actT >= m.on && f.actT <= m.off && f.act !== 'throw') {
        const H = f.H, reach = m.reach * H * f.prof.reach
        const front = f.x + f.face * f.width * 0.5
        const x0 = f.face > 0 ? front : front - reach
        gfx.rect(x0, f.y - m.band[1] * H, reach, (m.band[1] - m.band[0]) * H).fill({ color: 0xff3b30, alpha: 0.35 }).stroke({ width: 3, color: 0xff3b30 })
      }
    }
  }
}

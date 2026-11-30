// Lectures (TASKS.md 7.5): a guided practice mode. Each lecture names one skill, scripts the bot so the
// skill can be practised, and ticks off when the game sees it done. The referee runs endless (no clock,
// HP refills) while a tutorial is on.
import { METER_MAX, MOVES } from './moves.js'

const KB = {
  move: 'A / D to walk, W or Space to jump.',
  light: 'Tap J to punch, tap K to kick.',
  heavy: 'Hold J or K for a heavy. The heavy kick launches them into the air.',
  combo: 'Tap J, tap J, then hold K: light, light, heavy.',
  block: 'Hold L (or Shift) while they swing.',
  parry: 'Tap L just before their heavy punch lands.',
  throw: 'Walk up and press J + K together.',
  special: 'U and I are your specials. Hold one for the EX version (costs a bar).',
  super: 'With all 3 bars full, press U + I together.',
}
const TOUCH = {
  move: 'Use the arrows to walk, ▲ to jump.',
  light: 'Tap Punch or Kick.',
  heavy: 'Hold Punch or Kick for a heavy. The heavy kick launches them.',
  combo: 'Tap Punch, tap Punch, then hold Kick: light, light, heavy.',
  block: 'Hold Block while they swing.',
  parry: 'Tap Block just before their heavy punch lands.',
  throw: 'Walk up and press Punch + Kick together.',
  special: 'The two special buttons. Hold one for EX (costs a bar).',
  super: 'With all 3 bars full, press both specials together.',
}

export const LECTURES = [
  { id: 'move', title: 'Lecture 1 · Attendance', goal: 'Walk both ways and jump', need: 3, bot: 'dummy' },
  { id: 'light', title: 'Lecture 2 · Light work', goal: 'Land 3 light hits', need: 3, bot: 'dummy' },
  { id: 'heavy', title: 'Lecture 3 · Heavy reading', goal: 'Launch them with a heavy kick', need: 1, bot: 'dummy' },
  { id: 'combo', title: 'Lecture 4 · Chain rule', goal: 'Land a 3-hit combo', need: 1, bot: 'dummy' },
  { id: 'block', title: 'Lecture 5 · Defence', goal: 'Block 3 hits', need: 3, bot: 'poke' },
  { id: 'parry', title: 'Lecture 6 · Perfect timing', goal: 'Parry a heavy punch', need: 1, bot: 'heavy' },
  { id: 'throw', title: 'Lecture 7 · Viva voce', goal: 'Throw them while they block', need: 1, bot: 'turtle' },
  { id: 'special', title: 'Lecture 8 · Specialisation', goal: 'Hit with 2 specials', need: 2, bot: 'dummy', meter: 100 },
  { id: 'super', title: 'Final lecture · Final Exam', goal: 'Land your super', need: 1, bot: 'dummy', meter: METER_MAX },
]

export class Tutor {
  constructor(game, touch) {
    this.game = game
    this.text = touch ? TOUCH : KB
    this.i = 0
    this.n = 0
    this.flags = {}
    this.wait = 0
    this.botT = 0
    this.publish()
  }
  get lec() { return LECTURES[this.i] }

  publish() {
    const L = this.lec
    this.game.hud.lesson = L
      ? { n: this.i + 1, of: LECTURES.length, title: L.title, goal: L.goal, how: this.text[L.id], have: Math.min(this.n, L.need), need: L.need, done: this.wait > 0 }
      : { done: true, finished: true, n: LECTURES.length, of: LECTURES.length, title: 'Class dismissed', goal: 'You know every tool. Go fight someone.' }
    this.game.hudVersion++
  }

  progress(k = 1) {
    if (!this.lec || this.wait > 0) return
    this.n += k
    if (this.n >= this.lec.need) {
      this.wait = 1.4
      this.game.sfx('comeback', this.game.me)
      this.game.popup(this.game.me.x, this.game.me.y - this.game.me.H - 50, 'PASSED!', 0x7dff8a)
    }
    this.publish()
  }

  next() {
    this.i++
    this.n = 0
    this.flags = {}
    const L = this.lec
    const me = this.game.me
    if (L?.meter) me.energy = Math.max(me.energy, L.meter)
    me.spCool = [0, 0]
    this.publish()
  }

  update(dt) {
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.next() }
    const L = this.lec
    if (!L) return
    const me = this.game.me
    if (L.meter && me.energy < L.meter && me.act !== 'super') me.energy = Math.min(METER_MAX, me.energy + dt * 30)
    if (L.id === 'move') {
      for (const [k, ok] of [['l', me.vx < -50], ['r', me.vx > 50], ['j', !me.onGround && me.vy < 0]]) {
        if (ok && !this.flags[k]) { this.flags[k] = true; this.progress() }
      }
    }
  }

  // events from the game
  hit(m) {
    const L = this.lec
    if (!L) return
    const mine = m.from === this.game.side, onMe = m.target === this.game.side
    if (L.id === 'light' && mine && !m.blocked && (m.move === 'punch' || m.move === 'kick' || m.move === 'airkick')) this.progress()
    if (L.id === 'heavy' && mine && !m.blocked && m.move === 'hkick') this.progress()
    if (L.id === 'combo' && mine && !m.blocked && this.game.me.combo >= 3) this.progress()
    if (L.id === 'block' && onMe && m.blocked && !m.parried) this.progress()
    if (L.id === 'parry' && onMe && m.parried) this.progress()
    if (L.id === 'throw' && mine && m.move === 'throw') this.progress()
    if (L.id === 'special' && mine && !m.blocked && !(m.move in MOVES) && m.move !== 'super' && m.move !== 'drain') this.progress()
    if (L.id === 'super' && mine && m.move === 'super') this.progress()
  }

  // the scripted bot for each lecture
  botInput(dt) {
    const L = this.lec, f = this.game.them, me = this.game.me
    const none = { pressed: {} }
    if (!L || !this.game.fighting) return none
    const dx = me.x - f.x, dist = Math.abs(dx), dir = Math.sign(dx) || 1
    this.botT -= dt
    const out = { pressed: {} }
    const approach = (d) => { if (dist > d) out[dir > 0 ? 'right' : 'left'] = true }
    if (L.bot === 'dummy') {
      // keep a fair distance so the player has to walk in
      if (dist < 140) out[dir > 0 ? 'left' : 'right'] = true
      return out
    }
    if (L.bot === 'turtle') { out.block = true; return out }
    approach(L.bot === 'heavy' ? 190 : 170)
    if (this.botT <= 0 && dist < 260 && ['idle', 'walk'].includes(f.act)) {
      out.pressed[L.bot === 'heavy' ? 'hpunch' : Math.random() < 0.5 ? 'punch' : 'kick'] = true
      this.botT = L.bot === 'heavy' ? 1.6 : 0.9
    }
    return out
  }
}

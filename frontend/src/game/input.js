// Keyboard (and on-screen touch buttons) -> per-step input for the local fighter.
//   J / K   tap = light punch / kick, hold 0.15 s = heavy (the wind-up starts as soon as it turns heavy)
//   J + K   together (within 80 ms) = throw
//   U / I   tap = special 1 / 2, hold 0.2 s = EX version (costs 1 bar)
//   U + I   together = super (3 bars)
//   L/Shift press = parry window, hold = block;  S + block = roll;  double-tap left/right = dash
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down',
  KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', ShiftLeft: 'block', ShiftRight: 'block',
  KeyU: 's1', KeyI: 's2',
}
import { ACTIONS, settings, onSettings } from '../settings.js'

// the solo layout with the player's remapped keys layered on: a remapped action loses its default key
export function soloKeys() {
  const map = { ...KEYS }
  const custom = settings().keys || {}
  for (const [action, , def] of ACTIONS) {
    const code = custom[action]
    if (!code || code === def) continue
    delete map[def]
    if (action === 'jump') delete map.Space
    map[code] = action
  }
  return map
}

// local versus on one keyboard: player 1 on the left half, player 2 on the arrows plus numpad
// (or , . / ; ' on keyboards without a numpad)
export const KEYMAPS = {
  solo: KEYS,
  p1: {
    KeyA: 'left', KeyD: 'right', KeyW: 'jump', Space: 'jump', KeyS: 'down',
    KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', ShiftLeft: 'block', KeyU: 's1', KeyI: 's2',
  },
  p2: {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', ArrowDown: 'down',
    Numpad1: 'punch', Numpad2: 'kick', Numpad3: 'block', Numpad0: 'block', Numpad4: 's1', Numpad5: 's2',
    Comma: 'punch', Period: 'kick', Slash: 'block', ShiftRight: 'block', Semicolon: 's1', Quote: 's2',
  },
}
// standard gamepad layout: A jump, X punch, Y kick, B / RB / RT block, LB / LT specials, d-pad or left stick
const PAD = [[0, 'jump'], [2, 'punch'], [3, 'kick'], [1, 'block'], [5, 'block'], [7, 'block'], [4, 's1'], [6, 's2'], [12, 'jump'], [13, 'down'], [14, 'left'], [15, 'right']]
export const HEAVY_HOLD = 150 // ms
export const EX_HOLD = 200 // ms
const TOGETHER = 80 // ms
const EDGE = new Set(['jump', 'down'])
// charge buttons: what a tap and a hold produce
const CHARGE = { punch: ['punch', 'hpunch', HEAVY_HOLD], kick: ['kick', 'hkick', HEAVY_HOLD], s1: ['s1', 'ex1', EX_HOLD], s2: ['s2', 'ex2', EX_HOLD] }
const PAIR = { punch: 'kick', kick: 'punch', s1: 's2', s2: 's1' }

// Shared by keyboard and the on-screen touch controls.
export class Input {
  constructor(keys = KEYS, pad = 0) {
    this.keys = keys === KEYS ? soloKeys() : keys
    if (keys === KEYS) this.offSettings = onSettings(() => { this.keys = soloKeys() })
    this.pad = pad // gamepad index this player reads (null: none)
    this.padHeld = {}
    this.held = {}
    this.queued = {}
    this.charge = {} // key -> { at, fired }
    this.onKey = (e) => {
      const k = this.keys[e.code]
      if (!k) return
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return
      e.preventDefault()
      if (e.type === 'keydown') { if (!e.repeat) this.down(k) }
      else this.up(k)
    }
  }
  attach() { window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey) }
  detach() { window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey) }

  down(k) {
    const now = performance.now()
    if (this.held[k]) return
    this.held[k] = true
    if (EDGE.has(k)) this.queued[k] = true
    if (k === 'block') this.queued.parry = true
    if (k === 'left') this.queued.tapLeft = true
    if (k === 'right') this.queued.tapRight = true
    if (CHARGE[k]) {
      this.charge[k] = { at: now, fired: false }
      // two buttons together: throw (J + K) or super (U + I)
      const o = this.charge[PAIR[k]]
      if (o && !o.fired && this.held[PAIR[k]] && now - o.at <= TOGETHER) {
        o.fired = true; this.charge[k].fired = true
        this.queued[k === 'punch' || k === 'kick' ? 'throw' : 'super'] = true
      }
    }
  }

  up(k) {
    this.held[k] = false
    const c = this.charge[k]
    if (c && !c.fired) { c.fired = true; this.queued[CHARGE[k][0]] = true } // released early: the tap version
  }

  tap(k) { this.queued[k] = true }

  // gamepads are polled, not evented: turn button edges into the same down / up calls as keys
  pollPad() {
    if (this.pad == null || !navigator.getGamepads) return
    const gp = navigator.getGamepads()[this.pad]
    if (!gp || !gp.connected) return
    const now = {}
    for (const [b, k] of PAD) if (gp.buttons[b]?.pressed) now[k] = true
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0
    if (ax < -0.45) now.left = true
    if (ax > 0.45) now.right = true
    if (ay > 0.6) now.down = true
    if (ay < -0.7) now.jump = true
    for (const k of new Set([...Object.keys(now), ...Object.keys(this.padHeld)])) {
      if (now[k] && !this.padHeld[k]) this.down(k)
      else if (!now[k] && this.padHeld[k]) this.up(k)
    }
    this.padHeld = now
  }

  read() {
    this.pollPad()
    const now = performance.now()
    for (const [k, c] of Object.entries(this.charge)) {
      if (!c.fired && this.held[k] && now - c.at >= CHARGE[k][2]) {
        // the partner button may still arrive for a throw / super: wait out the TOGETHER window first
        c.fired = true
        this.queued[CHARGE[k][1]] = true
      }
    }
    const pressed = this.queued
    this.queued = {}
    return { ...this.held, pressed }
  }
}

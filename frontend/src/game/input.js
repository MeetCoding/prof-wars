const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down',
  KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', ShiftLeft: 'block', ShiftRight: 'block',
  KeyU: 's1', KeyI: 's2',
}
const EDGE = new Set(['jump', 'down', 'punch', 'kick', 's1', 's2'])

// Shared by keyboard and the on-screen touch controls.
export class Input {
  constructor() {
    this.held = {}
    this.queued = {}
    this.onKey = (e) => {
      const k = KEYS[e.code]
      if (!k) return
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return
      e.preventDefault()
      if (e.type === 'keydown') { if (!e.repeat) this.down(k) }
      else this.up(k)
    }
  }
  attach() { window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey) }
  detach() { window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey) }
  down(k) { if (!this.held[k] && EDGE.has(k)) this.queued[k] = true; this.held[k] = true }
  up(k) { this.held[k] = false }
  tap(k) { this.queued[k] = true }
  read() {
    const pressed = this.queued
    this.queued = {}
    return { ...this.held, pressed }
  }
}

// Player options (TASKS.md 9): key remapping, colour-blind-safe player colours, screen shake and effects
// intensity. Stored in localStorage; the game reads them live.
const KEY = 'pw.settings'

// the solo keyboard layout's remappable actions and their defaults (KeyboardEvent.code)
export const ACTIONS = [
  ['left', 'Walk left', 'KeyA'], ['right', 'Walk right', 'KeyD'], ['jump', 'Jump', 'KeyW'], ['down', 'Crouch / drop', 'KeyS'],
  ['punch', 'Punch (hold: heavy)', 'KeyJ'], ['kick', 'Kick (hold: heavy)', 'KeyK'], ['block', 'Block / parry', 'KeyL'],
  ['s1', 'Special 1', 'KeyU'], ['s2', 'Special 2', 'KeyI'],
]
// Okabe-Ito blue and orange: distinguishable with every common colour-vision deficiency
export const CB_COLOURS = ['#0072B2', '#E69F00']

const DEFAULTS = { keys: {}, cb: false, shake: 1, fx: 1 }
let cur = load()
const subs = new Set()

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return { ...DEFAULTS } }
}
export function settings() { return cur }
export function setSetting(k, v) {
  cur = { ...cur, [k]: v }
  try { localStorage.setItem(KEY, JSON.stringify(cur)) } catch { /* private mode */ }
  subs.forEach((fn) => fn(cur))
}
export function onSettings(fn) { subs.add(fn); return () => subs.delete(fn) }

// the custom bindings as an extra key map (code -> action), layered over the defaults
export function customKeys() {
  const out = {}
  for (const [action, , def] of ACTIONS) {
    const code = cur.keys[action]
    if (code && code !== def) out[code] = action
  }
  return out
}
// a key's readable name
export function keyName(code) {
  if (!code) return '—'
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ').replace(/^Arrow/, '').replace('Left', ' L').replace('Right', ' R')
}

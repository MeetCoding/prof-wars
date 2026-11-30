// Cosmetics (TASKS.md 9): palette swaps, title badges and a chosen victory quote, bought with merit points
// from daily challenges (or unlocked by Semester Mode). Equipped cosmetics travel with you online.
import { merit, spendMerit } from './game/events.js'

// colour-matrix palette swaps, named after campus outfits
export const PALETTES = [
  { id: 'default', name: 'Daily wear', cost: 0 },
  { id: 'fest', name: 'Fest T-shirt', cost: 20, hue: 150, sat: 1.25 },
  { id: 'labcoat', name: 'Lab coat', cost: 20, desat: 0.75, bright: 1.15 },
  { id: 'night', name: 'Night shift', cost: 30, hue: 220, bright: 0.85 },
  { id: 'convocation', name: 'Convocation gold', cost: 40, sepia: true, sat: 1.3 },
  { id: 'chalk', name: 'Chalkboard', cost: 30, mono: true },
]
export const TITLES = [
  { id: '', name: 'No title', cost: 0 },
  { id: 'backbencher', name: 'Backbencher', cost: 10 },
  { id: 'proxy', name: 'Proxy King', cost: 10 },
  { id: 'viva', name: 'Viva Survivor', cost: 20 },
  { id: 'topper', name: 'Class Topper', cost: 40 },
  { id: 'deans', name: "Dean's List", cost: 0, unlock: 'deansList' },
]

const LS = 'pw.cosmetics'
function load() {
  try { return { owned: ['default', ''], palette: {}, title: '', quote: {}, ...JSON.parse(localStorage.getItem(LS) || '{}') } } catch { return { owned: ['default', ''], palette: {}, title: '', quote: {} } }
}
function save(v) { localStorage.setItem(LS, JSON.stringify(v)) }
export function cosmetics() { return load() }

export function owns(id) {
  const v = load()
  const t = TITLES.find((x) => x.id === id)
  if (t?.unlock === 'deansList') return localStorage.getItem('pw.deansList') === '1'
  return v.owned.includes(id)
}
export function buy(id) {
  const item = [...PALETTES, ...TITLES].find((x) => x.id === id)
  if (!item || owns(id)) return true
  if (item.unlock || !spendMerit(item.cost)) return false
  const v = load(); v.owned.push(id); save(v)
  return true
}
export function equip(kind, value, prof) {
  const v = load()
  if (kind === 'palette') v.palette[prof] = value
  else if (kind === 'quote') v.quote[prof] = value
  else v.title = value
  save(v)
}
// what you wear as a given prof: sent to the server so opponents see it too
export function loadout(prof) {
  const v = load()
  return { palette: v.palette[prof] || 'default', title: v.title || '', quote: v.quote[prof] ?? null }
}
export { merit }

// The outfit shader: recolours clothing only. Skin tones (warm hues at mid saturation) and near-greys
// (hair, outlines, whites) are left alone, so faces and hands keep their real colours.
const FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uHue;
uniform float uSat;
uniform float uBright;
uniform float uMono;
uniform float uGold;
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
void main() {
  vec4 t = texture(uTexture, vTextureCoord);
  if (t.a < 0.01) { finalColor = t; return; }
  vec3 c = t.rgb / t.a;
  vec3 h = rgb2hsv(c);
  bool skin = h.x > 0.0 && h.x < 0.13 && h.y > 0.12 && h.y < 0.72 && h.z > 0.22;
  bool grey = h.y < 0.13;
  if (skin || grey) { finalColor = t; return; }
  if (uMono > 0.5) { float l = dot(c, vec3(0.3, 0.59, 0.11)); c = vec3(l * 0.9 + 0.08, l + 0.1, l * 0.9 + 0.08); }
  else if (uGold > 0.5) { h.x = 0.11; h.y = min(1.0, h.y * uSat + 0.25); h.z = min(1.0, h.z * uBright); c = hsv2rgb(h); }
  else { h.x = fract(h.x + uHue); h.y = clamp(h.y * uSat, 0.0, 1.0); h.z = clamp(h.z * uBright, 0.0, 1.0); c = hsv2rgb(h); }
  finalColor = vec4(c * t.a, t.a);
}`

export function paletteFilter(pixi, id) {
  const p = PALETTES.find((x) => x.id === id)
  if (!p || p.id === 'default') return null
  const { Filter, GlProgram, defaultFilterVert } = pixi
  return new Filter({
    glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: FRAG, name: 'outfit' }),
    resources: {
      outfit: {
        uHue: { value: (p.hue || 0) / 360, type: 'f32' },
        uSat: { value: p.desat ? 1 - p.desat : p.sat || 1, type: 'f32' },
        uBright: { value: p.bright || 1, type: 'f32' },
        uMono: { value: p.mono ? 1 : 0, type: 'f32' },
        uGold: { value: p.sepia ? 1 : 0, type: 'f32' },
      },
    },
  })
}
export function titleName(id) { return id ? TITLES.find((t) => t.id === id)?.name || '' : '' }

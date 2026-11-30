// Prof Wars music (TASKS.md 7.4): a small generated tracker, no audio files.
// Chiptune pulse arps and bass over a tanpura drone, a Karplus-Strong sitar lead, and dhol / tabla
// percussion. Each theme is a raga-ish scale, tempo and groove; patterns are generated from a seed so a
// theme always sounds the same. setIntensity(0..1) adds layers (hats, arps, double-time dhol) as a round
// gets close; crowd() swells a filtered-noise crowd on big moments.
import { audioContext, musicOut } from './audio.js'

const THEMES = {
  menu: { bpm: 92, root: 50, scale: [0, 1, 4, 5, 7, 8, 11], seed: 3, groove: 'theka', calm: true }, // Bhairav, D
  campus: { bpm: 132, root: 45, scale: [0, 2, 3, 5, 7, 9, 10], seed: 11, groove: 'bhangra' }, // Kafi, A
  canteen: { bpm: 140, root: 47, scale: [0, 2, 4, 5, 7, 9, 10], seed: 29, groove: 'bhangra' }, // Khamaj, B
  lab: { bpm: 124, root: 43, scale: [0, 1, 3, 5, 7, 8, 10], seed: 7, groove: 'four' }, // Bhairavi, G
}

let ctx, out, timer = null, theme = null, step = 0, nextT = 0, intensity = 0, targetInt = 0
let bars = null, noiseBuf = null
const ksCache = new Map()

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function noise() {
  if (noiseBuf) return noiseBuf
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noiseBuf
}

// Karplus-Strong plucked string, with a slight bridge buzz (the sitar's jawari) and a sympathetic shimmer.
function sitarBuf(midi) {
  if (ksCache.has(midi)) return ksCache.get(midi)
  const sr = ctx.sampleRate, f = mtof(midi), N = Math.max(2, Math.round(sr / f))
  const len = Math.floor(sr * 1.6)
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0)
  const ring = new Float32Array(N)
  const r = rng(midi * 97)
  for (let i = 0; i < N; i++) ring[i] = r() * 2 - 1
  let p = 0, prev = 0
  for (let i = 0; i < len; i++) {
    const a = ring[p], b = ring[(p + 1) % N]
    let v = 0.4985 * (a + b)
    // jawari: a soft clip that grows as the string decays, giving the buzzy bloom
    v = v + 0.18 * Math.tanh(v * 6) * Math.min(1, i / (sr * 0.05))
    ring[p] = v * 0.996
    p = (p + 1) % N
    const y = v + 0.25 * prev
    prev = v
    d[i] = y * 0.5
  }
  ksCache.set(midi, buf)
  return buf
}

// ---------------------------------------------------------------- voices
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec)
}
function osc(type, freq, t, dur, peak, dest = out, detune = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.value = freq; o.detune.value = detune
  env(g, t, 0.004, peak, dur)
  o.connect(g).connect(dest)
  o.start(t); o.stop(t + dur + 0.05)
  return o
}
function sitar(midi, t, vel = 1, pan = 0.15) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), bp = ctx.createBiquadFilter()
  s.buffer = sitarBuf(midi)
  bp.type = 'peaking'; bp.frequency.value = 2400; bp.gain.value = 6
  g.gain.value = 0.32 * vel
  p.pan.value = pan
  s.connect(bp).connect(g).connect(p).connect(out)
  s.start(t)
  // meend: some notes slide up into pitch
  if (vel > 0.9) { s.playbackRate.setValueAtTime(0.944, t); s.playbackRate.linearRampToValueAtTime(1, t + 0.09) }
}
function dhol(t, low = true, vel = 1) {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'
  o.frequency.setValueAtTime(low ? 120 : 210, t)
  o.frequency.exponentialRampToValueAtTime(low ? 52 : 150, t + 0.12)
  env(g, t, 0.002, 0.8 * vel, low ? 0.28 : 0.12)
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.4)
  // stick slap
  const n = ctx.createBufferSource(), ng = ctx.createGain(), hp = ctx.createBiquadFilter()
  n.buffer = noise(); hp.type = 'bandpass'; hp.frequency.value = low ? 900 : 2200; hp.Q.value = 1.2
  env(ng, t, 0.001, 0.25 * vel, 0.04)
  n.connect(hp).connect(ng).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.08)
}
function tabla(t, kind, vel = 1) {
  // 'na' ringing treble, 'ge' bass bend, 'ti' dry tap
  if (kind === 'ge') {
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(135, t + 0.18)
    env(g, t, 0.003, 0.45 * vel, 0.3)
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.4)
    return
  }
  const f = kind === 'na' ? 620 : 900
  osc('sine', f, t, kind === 'na' ? 0.22 : 0.05, 0.22 * vel)
  osc('triangle', f * 2.01, t, 0.06, 0.08 * vel)
}
function hat(t, vel = 1, open = false) {
  const n = ctx.createBufferSource(), g = ctx.createGain(), hp = ctx.createBiquadFilter()
  n.buffer = noise(); hp.type = 'highpass'; hp.frequency.value = 7000
  env(g, t, 0.001, 0.09 * vel, open ? 0.14 : 0.03)
  n.connect(hp).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.2)
}
function clap(t, vel = 1) {
  const n = ctx.createBufferSource(), g = ctx.createGain(), bp = ctx.createBiquadFilter()
  n.buffer = noise(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.8
  g.gain.setValueAtTime(0.0001, t)
  for (let k = 0; k < 3; k++) { g.gain.setValueAtTime(0.32 * vel, t + k * 0.011); g.gain.exponentialRampToValueAtTime(0.02, t + k * 0.011 + 0.01) }
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
  n.connect(bp).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.2)
}
let drone = null
function startDrone(root) {
  stopDrone()
  const t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 2)
  const oscs = [root - 12, root - 5, root, root + 0.08].map((m, i) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = i * 3
    o.connect(lp); o.start(t); return o
  })
  // the tanpura's slow shimmer
  const lfo = ctx.createOscillator(), lg = ctx.createGain()
  lfo.frequency.value = 0.23; lg.gain.value = 500
  lfo.connect(lg).connect(lp.frequency); lfo.start(t)
  lp.connect(g).connect(out)
  drone = { g, oscs: [...oscs, lfo] }
}
function stopDrone() {
  if (!drone) return
  const t = ctx.currentTime
  drone.g.gain.setTargetAtTime(0, t, 0.3)
  for (const o of drone.oscs) o.stop(t + 1.5)
  drone = null
}

// ---------------------------------------------------------------- patterns
function makeBars(th) {
  const r = rng(th.seed)
  const deg = (i) => th.root + 12 + th.scale[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7)
  const phrases = []
  for (let b = 0; b < 4; b++) {
    // a sitar phrase: stepwise motion with leaps, resting on Sa or Pa at the bar's end
    let pos = b === 3 ? 4 : Math.floor(r() * 5)
    const mel = []
    for (let s = 0; s < 16; s++) {
      const on = s === 0 || (s % 2 === 0 ? r() < 0.6 : r() < 0.22)
      if (!on) { mel.push(null); continue }
      pos += [-2, -1, -1, 1, 1, 2, 3][Math.floor(r() * 7)]
      pos = Math.max(-2, Math.min(9, pos))
      if (s >= 14) pos = r() < 0.5 ? 0 : 4
      mel.push(deg(pos))
    }
    const arp = [0, 2, 4, 7].map((i) => deg(i + [0, 3, 4, 0][b] - 7))
    phrases.push({ mel, arp, bass: th.root + th.scale[[0, 3, 4, 0][b]] - 12 })
  }
  return phrases
}

const GROOVES = {
  // dhol "dha-dhin" bhangra: low on 1, highs on the off-beats
  bhangra: (s) => ({ low: s === 0 || s === 6 || s === 10, high: s % 4 === 2 || s === 15, clap: s === 4 || s === 12 }),
  theka: (s) => ({ ge: s === 0 || s === 6, na: s === 3 || s === 8 || s === 11, ti: s % 2 === 1 }),
  four: (s) => ({ low: s % 4 === 0, high: s === 14, clap: s === 4 || s === 12 }),
}

function playStep(t, s16, bar) {
  const th = theme, ph = bars[bar % 4], I = intensity
  const gr = GROOVES[th.groove](s16)
  const dur16 = 60 / th.bpm / 4
  if (gr.low) dhol(t, true, 0.9)
  if (gr.high && (I > 0.15 || th.calm)) dhol(t, false, 0.6)
  if (gr.clap && !th.calm) clap(t, 0.6 + 0.3 * I)
  if (gr.ge) tabla(t, 'ge', 0.9)
  if (gr.na) tabla(t, 'na', 0.8)
  if (gr.ti) tabla(t, 'ti', 0.4)
  // intensity: double-time dhol and hats
  if (I > 0.5 && s16 % 2 === 1) hat(t, 0.6 + 0.4 * I, s16 === 7 || s16 === 15)
  if (I > 0.75 && s16 % 4 === 3) dhol(t, false, 0.45)
  // bass: chiptune triangle on the beat, octave pops on the "and"
  if (!th.calm && s16 % 4 === 0) osc('triangle', mtof(ph.bass), t, dur16 * 3, 0.3)
  if (!th.calm && s16 % 4 === 2) osc('triangle', mtof(ph.bass + 12), t, dur16, 0.18)
  // pulse arp (layer 2)
  if (!th.calm && I > 0.3) osc('square', mtof(ph.arp[s16 % 4] + 12), t, dur16 * 0.8, 0.035 + 0.03 * I)
  // sitar lead; the calm theme only plays every other bar
  const n = ph.mel[s16]
  if (n != null && (!th.calm || bar % 2 === 0)) sitar(n, t, s16 % 4 === 0 ? 1 : 0.7, 0.2)
}

function tick() {
  if (!theme) return
  intensity += (targetInt - intensity) * 0.05
  const dur16 = 60 / theme.bpm / 4
  while (nextT < ctx.currentTime + 0.15) {
    playStep(nextT, step % 16, Math.floor(step / 16))
    nextT += dur16 * (step % 2 ? 0.94 : 1.06) // a little swing
    step++
  }
}

// ---------------------------------------------------------------- API
export function startMusic(name = 'campus') {
  ctx = audioContext(); out = musicOut()
  if (!ctx || !out) return
  if (theme === THEMES[name]) return
  stopMusic(true)
  theme = THEMES[name] || THEMES.campus
  bars = makeBars(theme)
  step = 0; nextT = ctx.currentTime + 0.1; intensity = targetInt = 0
  startDrone(theme.root)
  timer = setInterval(tick, 25)
}
export function stopMusic(quick = false) {
  if (timer) clearInterval(timer)
  timer = null
  if (ctx) stopDrone()
  theme = null
  void quick
}
export function setIntensity(x) { targetInt = Math.max(0, Math.min(1, x)) }

// a crowd swell: filtered noise "roar" with a few whoops on top. amount 0..1
let crowdUntil = 0
// a crowd gasp (parries): a short intake of breath, filtered noise sweeping up and cut off
export function gasp() {
  ctx = audioContext(); out = musicOut()
  if (!ctx || !out) return
  const t = ctx.currentTime
  const n = ctx.createBufferSource(), g = ctx.createGain(), bp = ctx.createBiquadFilter()
  n.buffer = noise(); bp.type = 'bandpass'; bp.Q.value = 1.4
  bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(1800, t + 0.35)
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
  n.connect(bp).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.5)
}
export function crowd(amount = 0.5) {
  ctx = audioContext(); out = musicOut()
  if (!ctx || !out) return
  const t = ctx.currentTime
  if (t < crowdUntil - 0.4) return
  const len = 0.8 + amount * 1.4
  crowdUntil = t + len
  const n = ctx.createBufferSource(), g = ctx.createGain(), bp = ctx.createBiquadFilter()
  n.buffer = noise(); n.loop = true
  bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6
  bp.frequency.linearRampToValueAtTime(1100, t + len * 0.4)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(0.12 + 0.18 * amount, t + 0.15)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  n.connect(bp).connect(g).connect(out); n.start(t); n.stop(t + len + 0.1)
  for (let k = 0; k < 2 + amount * 4; k++) {
    const o = ctx.createOscillator(), og = ctx.createGain(), t0 = t + 0.05 + Math.random() * len * 0.5
    o.type = 'sawtooth'
    const f0 = 380 + Math.random() * 300
    o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * 1.6, t0 + 0.25); o.frequency.linearRampToValueAtTime(f0 * 1.2, t0 + 0.45)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800
    env(og, t0, 0.04, 0.025, 0.45)
    o.connect(lp).connect(og).connect(out); o.start(t0); o.stop(t0 + 0.6)
  }
}

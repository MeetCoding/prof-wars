// Prof Wars sound: every effect is synthesised in WebAudio (no recordings), TASKS.md 6.7.
// Hits layer a noise crack, a body thump and (for heavies) a low boom; every play is pitch-jittered
// by ±5% so repeats don't sound mechanical. Volumes live in localStorage ('pw.vol').

let ctx = null
let master, sfxBus, musicBus, comp
const VOL_KEY = 'pw.vol'
export const volumes = (() => {
  try { return { master: 0.8, music: 0.55, sfx: 0.9, ...JSON.parse(localStorage.getItem(VOL_KEY) || '{}') } } catch { return { master: 0.8, music: 0.55, sfx: 0.9 } }
})()

function ensure() {
  if (ctx) return ctx
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14; comp.ratio.value = 4
  master = ctx.createGain(); sfxBus = ctx.createGain(); musicBus = ctx.createGain()
  sfxBus.connect(master); musicBus.connect(master); master.connect(comp); comp.connect(ctx.destination)
  applyVolumes()
  return ctx
}

export function applyVolumes() {
  if (!ctx) return
  master.gain.value = volumes.master
  sfxBus.gain.value = volumes.sfx
  musicBus.gain.value = volumes.music
}
export function setVolume(kind, v) {
  volumes[kind] = v
  try { localStorage.setItem(VOL_KEY, JSON.stringify(volumes)) } catch { /* private mode */ }
  applyVolumes()
}
export function audioContext() { return ensure() }
export function musicOut() { ensure(); return musicBus }

// browsers only allow sound after a click or key press
let armed = false
export function startAudio() {
  if (armed) return
  armed = true
  const go = () => { const c = ensure(); if (c && c.state === 'suspended') c.resume() }
  window.addEventListener('pointerdown', go, { once: false, passive: true })
  window.addEventListener('keydown', go, { once: false })
}

let noiseBuf = null
function noise() {
  if (noiseBuf) return noiseBuf
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noiseBuf
}

// one voice: oscillator or noise -> optional filter -> envelope -> pan -> bus
function voice({ type = 'sine', f0 = 440, f1 = null, dur = 0.1, gain = 0.4, attack = 0.002, filter = null, q = 1, fEnd = null, delay = 0, out = null, pan = 0 }) {
  const t0 = ctx.currentTime + delay
  let src
  if (type === 'noise') {
    src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true
  } else {
    src = ctx.createOscillator(); src.type = type
    src.frequency.setValueAtTime(f0, t0)
    if (f1) src.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur)
  }
  let node = src
  if (filter) {
    const fl = ctx.createBiquadFilter(); fl.type = filter; fl.frequency.setValueAtTime(f0, t0); fl.Q.value = q
    if (fEnd) fl.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), t0 + dur)
    node.connect(fl); node = fl
  }
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  node.connect(g)
  let last = g
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p }
  last.connect(out || sfxBus)
  src.start(t0); src.stop(t0 + dur + 0.05)
}

const J = () => 1 + (Math.random() - 0.5) * 0.1 // ±5% pitch jitter

const BANK = {
  hitL: (p) => {
    const j = J()
    voice({ ...p, type: 'noise', filter: 'bandpass', f0: 1800 * j, fEnd: 700, q: 0.8, dur: 0.07, gain: 0.5 })
    voice({ ...p, type: 'sine', f0: 210 * j, f1: 90, dur: 0.09, gain: 0.55 })
  },
  hitH: (p) => {
    const j = J()
    voice({ ...p, type: 'noise', filter: 'lowpass', f0: 2600 * j, fEnd: 300, dur: 0.16, gain: 0.6 })
    voice({ ...p, type: 'sine', f0: 140 * j, f1: 42, dur: 0.22, gain: 0.85 })
    voice({ ...p, type: 'square', f0: 90 * j, f1: 40, dur: 0.12, gain: 0.18 })
    duckMusic(0.15)
  },
  block: (p) => {
    const j = J()
    voice({ ...p, type: 'square', f0: 820 * j, f1: 560, dur: 0.05, gain: 0.16 })
    voice({ ...p, type: 'noise', filter: 'highpass', f0: 3200, dur: 0.04, gain: 0.25 })
  },
  parry: (p) => {
    voice({ ...p, type: 'triangle', f0: 1480, dur: 0.35, gain: 0.35 })
    voice({ ...p, type: 'triangle', f0: 2220, dur: 0.28, gain: 0.22, delay: 0.01 })
    voice({ ...p, type: 'noise', filter: 'highpass', f0: 5000, dur: 0.06, gain: 0.3 })
  },
  tech: (p) => { voice({ ...p, type: 'square', f0: 660, f1: 990, dur: 0.1, gain: 0.15 }); voice({ ...p, type: 'noise', filter: 'bandpass', f0: 1500, dur: 0.06, gain: 0.25 }) },
  throw: (p) => {
    voice({ ...p, type: 'noise', filter: 'lowpass', f0: 900, fEnd: 120, dur: 0.25, gain: 0.6 })
    voice({ ...p, type: 'sine', f0: 110, f1: 35, dur: 0.3, gain: 0.9, delay: 0.04 })
  },
  whoosh: (p) => voice({ ...p, type: 'noise', filter: 'bandpass', f0: 500 * J(), fEnd: 2200, q: 1.2, dur: 0.1, gain: 0.12, attack: 0.02 }),
  whooshH: (p) => voice({ ...p, type: 'noise', filter: 'bandpass', f0: 300 * J(), fEnd: 1500, q: 1.4, dur: 0.2, gain: 0.18, attack: 0.05 }),
  dash: (p) => voice({ ...p, type: 'noise', filter: 'bandpass', f0: 1200, fEnd: 400, dur: 0.14, gain: 0.12, attack: 0.01 }),
  jump: (p) => voice({ ...p, type: 'square', f0: 280, f1: 560, dur: 0.07, gain: 0.05 }),
  land: (p) => voice({ ...p, type: 'noise', filter: 'lowpass', f0: 420, dur: 0.06, gain: 0.18 }),
  wall: (p) => { voice({ ...p, type: 'noise', filter: 'lowpass', f0: 600, dur: 0.12, gain: 0.4 }); voice({ ...p, type: 'sine', f0: 80, f1: 50, dur: 0.15, gain: 0.5 }) },
  special: (p) => {
    voice({ ...p, type: 'sawtooth', f0: 220 * J(), f1: 880, dur: 0.18, gain: 0.08, filter: 'lowpass', fEnd: 4000 })
    voice({ ...p, type: 'noise', filter: 'bandpass', f0: 2000, fEnd: 600, dur: 0.14, gain: 0.12 })
  },
  specialEx: (p) => {
    BANK.special(p)
    voice({ ...p, type: 'square', f0: 660, f1: 1320, dur: 0.16, gain: 0.08, delay: 0.03 })
  },
  superStart: () => {
    ;[0, 4, 7, 12].forEach((n, i) => voice({ type: 'square', f0: 330 * 2 ** (n / 12), dur: 0.12, gain: 0.12, delay: i * 0.06 }))
    voice({ type: 'noise', filter: 'bandpass', f0: 300, fEnd: 6000, dur: 0.6, gain: 0.2, attack: 0.3 })
    duckMusic(1.2)
  },
  superHit: () => {
    voice({ type: 'sine', f0: 120, f1: 30, dur: 0.7, gain: 1 })
    voice({ type: 'noise', filter: 'lowpass', f0: 3000, fEnd: 150, dur: 0.6, gain: 0.7 })
  },
  comeback: () => [0, 3, 7].forEach((n, i) => voice({ type: 'triangle', f0: 440 * 2 ** (n / 12), dur: 0.18, gain: 0.14, delay: i * 0.08 })),
  ko: () => {
    voice({ type: 'sine', f0: 90, f1: 28, dur: 0.9, gain: 1 })
    voice({ type: 'noise', filter: 'lowpass', f0: 2000, fEnd: 100, dur: 0.6, gain: 0.6 })
    ;[12, 7, 3, 0].forEach((n, i) => voice({ type: 'square', f0: 330 * 2 ** (n / 12), dur: 0.16, gain: 0.08, delay: 0.25 + i * 0.12 }))
  },
  round: () => beepSpeech(5, 300),
  ui: () => voice({ type: 'square', f0: 1000, dur: 0.03, gain: 0.05 }),
}

// "beep speech": the announcer and the profs talk in pitched blips, like an old RPG
export function beepSpeech(syllables = 5, base = 260, delay = 0) {
  if (!ensure()) return
  for (let i = 0; i < syllables; i++) {
    const f = base * (1 + [0, 0.25, 0.12, 0.33, 0.06, 0.2][i % 6] + (Math.random() - 0.5) * 0.06)
    voice({ type: 'square', f0: f, f1: f * 0.92, dur: 0.07, gain: 0.07, delay: delay + i * 0.085 })
  }
}

let duckUntil = 0
function duckMusic(sec) {
  if (!ctx) return
  const t = ctx.currentTime
  duckUntil = Math.max(duckUntil, t + sec)
  musicBus.gain.cancelScheduledValues(t)
  musicBus.gain.setTargetAtTime(volumes.music * 0.35, t, 0.02)
  musicBus.gain.setTargetAtTime(volumes.music, duckUntil, 0.15)
}

export function sfx(name, opts = {}) {
  const c = ensure()
  if (!c || c.state !== 'running' || !BANK[name]) return
  try { BANK[name](opts) } catch { /* never let sound break the game */ }
}

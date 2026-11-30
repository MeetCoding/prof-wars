// Daily challenges and seasonal events (TASKS.md 9). Everything is derived from the date (India time),
// so every player sees the same event and challenges on the same day. Events change the rules of offline
// fights only (bot, local, Tug of War, Semester); ranked online fights stay standard.

const EVENTS = [
  { id: 'exam', name: 'Exam Week', desc: 'Double damage. Every hit counts.', mods: { dmg: 2 } },
  { id: 'fest', name: 'Thomso Night', desc: 'Meter fills twice as fast. Supers everywhere.', mods: { meter: 2 } },
  { id: 'lab', name: 'Lab Day', desc: 'Special cooldowns are halved.', mods: { cool: 0.5 } },
  { id: 'viva', name: 'Viva Voce', desc: 'Throws deal double damage.', mods: { throwDmg: 2 } },
  { id: 'holiday', name: 'Gazetted Holiday', desc: 'Half damage: long, scrappy fights.', mods: { dmg: 0.5 } },
]
// seasons override the weekday rotation (month index 0-11)
const SEASONS = { 10: 'exam', 11: 'exam', 9: 'fest', 4: 'exam' }

export const NO_MODS = { dmg: 1, meter: 1, cool: 1, throwDmg: 1 }
// the rules the current fight runs under; Game sets it at the start of an offline fight
export let activeMods = { ...NO_MODS }
export function setMods(m) { activeMods = { ...NO_MODS, ...(m || {}) } }

function ist(d = new Date()) { return new Date(d.getTime() + (330 + d.getTimezoneOffset()) * 60000) }
export function dayKey(d = new Date()) { const t = ist(d); return `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}` }
function seed(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

export function todayEvent(d = new Date()) {
  const t = ist(d)
  const season = SEASONS[t.getMonth()]
  // seasonal events run on weekends; weekdays rotate
  if (season && (t.getDay() === 0 || t.getDay() === 6)) return { ...EVENTS.find((e) => e.id === season), seasonal: true }
  return EVENTS[seed(dayKey(d)) % EVENTS.length]
}

// ---------------------------------------------------------------- daily challenges
const POOL = [
  { id: 'win2', text: 'Win 2 fights', need: 2, of: (r) => (r.won ? 1 : 0) },
  { id: 'throws', text: 'Land 3 throws', need: 3, of: (r) => r.st.throws },
  { id: 'parries', text: 'Parry 2 attacks', need: 2, of: (r) => r.st.parries },
  { id: 'super', text: 'Land your super', need: 1, of: (r) => r.st.supers },
  { id: 'combo', text: 'Land a 3-hit combo', need: 1, of: (r) => (r.st.combo >= 3 ? 1 : 0) },
  { id: 'specials', text: 'Hit with 5 specials', need: 5, of: (r) => r.st.specials },
  { id: 'heavies', text: 'Land 6 heavy attacks', need: 6, of: (r) => r.st.heavies },
  { id: 'perfect', text: 'Win a round without losing it on time', need: 1, of: (r) => (r.won && r.reason !== 'time' ? 1 : 0) },
  { id: 'dmg', text: 'Deal 300 damage', need: 300, of: (r) => Math.round(r.st.dmg) },
]
export const MERIT_PER = 10

export function todayChallenges(d = new Date()) {
  const s = seed('ch' + dayKey(d)), picks = []
  for (let i = 0; picks.length < 3; i++) {
    const c = POOL[(s + i * 7919) % POOL.length]
    if (!picks.includes(c)) picks.push(c)
  }
  return picks
}

const LS = 'pw.daily'
function loadDaily() {
  try {
    const v = JSON.parse(localStorage.getItem(LS) || '{}')
    return v.day === dayKey() ? v : { day: dayKey(), prog: {}, done: [] }
  } catch { return { day: dayKey(), prog: {}, done: [] } }
}
export function dailyState() {
  const v = loadDaily()
  return todayChallenges().map((c) => ({ ...c, have: Math.min(c.need, v.prog[c.id] || 0), done: v.done.includes(c.id) }))
}
export function merit() { return +(localStorage.getItem('pw.merit') || 0) }
export function spendMerit(n) { if (merit() < n) return false; localStorage.setItem('pw.merit', merit() - n); return true }

// after a fight: add progress; returns the challenges finished just now
export function recordFight(result) {
  const st = result.stats?.[result.side]
  if (!st) return []
  const v = loadDaily(), fresh = []
  for (const c of todayChallenges()) {
    if (v.done.includes(c.id)) continue
    v.prog[c.id] = (v.prog[c.id] || 0) + (c.of({ ...result, st }) || 0)
    if (v.prog[c.id] >= c.need) { v.done.push(c.id); fresh.push(c) }
  }
  localStorage.setItem(LS, JSON.stringify(v))
  if (fresh.length) localStorage.setItem('pw.merit', merit() + fresh.length * MERIT_PER)
  return fresh
}

export const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')
const WS = API.replace(/^http/, 'ws')

// Render's free plan sleeps after 15 idle minutes and takes ~30-60 s to boot.
// Ping it as soon as the page opens so it's usually awake by the time someone types a name.
let wake = null
export function wakeServer(onTick) {
  if (!wake) {
    wake = (async () => {
      const t0 = Date.now()
      while (Date.now() - t0 < 120000) {
        try {
          const ctl = new AbortController()
          const to = setTimeout(() => ctl.abort(), 8000)
          const r = await fetch(`${API}/api/health`, { signal: ctl.signal, cache: 'no-store' })
          clearTimeout(to)
          if (r.ok) return true
        } catch { /* still booting */ }
        await new Promise((r) => setTimeout(r, 2000))
      }
      wake = null
      return false
    })()
  }
  return wake
}

export async function login(username, pin = '') {
  if (!(await wakeServer())) throw new Error('The game server didn’t wake up. Check your connection and try again.')
  const saved = JSON.parse(localStorage.getItem('pw.session') || 'null')
  const token = saved && saved.name.toLowerCase() === username.trim().toLowerCase() ? saved.token : undefined
  let res
  try {
    res = await fetch(`${API}/api/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, token, pin: pin || undefined }),
    })
  } catch {
    throw new Error('Can’t reach the game server. It may be waking up, so try again in 30 seconds.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'That name didn’t work. Try another.')
  localStorage.setItem('pw.session', JSON.stringify({ name: data.name, token: data.token }))
  return data
}

// Tiny reconnecting WebSocket client with a listener set.
export class Net {
  constructor(token) {
    this.token = token
    this.listeners = new Set()
    this.queue = []
    this.closed = false
    this.status = 'connecting'
    this.connect()
    this.ping = setInterval(() => this.send({ t: 'ping', ts: Date.now() }), 20000)
  }
  connect() {
    const ws = new WebSocket(`${WS}/ws/${this.token}`)
    this.ws = ws
    ws.onopen = () => {
      this.status = 'open'
      this.retry = 0
      this.queue.splice(0).forEach((m) => ws.send(m))
      this.emit({ t: '_status', status: 'open' })
    }
    ws.onmessage = (e) => {
      let m
      try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'error' && (m.code === 'auth' || m.code === 'replaced')) this.closed = true
      this.emit(m)
    }
    ws.onclose = () => {
      if (this.closed) return
      this.status = 'reconnecting'
      this.emit({ t: '_status', status: 'reconnecting' })
      this.retry = Math.min((this.retry || 0) + 1, 6)
      setTimeout(() => !this.closed && this.connect(), 500 * this.retry)
    }
  }
  emit(m) { this.listeners.forEach((fn) => fn(m)) }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  send(m) {
    const s = JSON.stringify(m)
    if (this.ws?.readyState === 1) this.ws.send(s)
    else if (m.t !== 'st' && m.t !== 'ping') this.queue.push(s)
  }
  close() { this.closed = true; clearInterval(this.ping); this.ws?.close() }
}

// CGPA ranks (TASKS.md 8.3): the title shown next to a CGPA
export function rankTitle(cgpa) {
  if (cgpa == null) return ''
  if (cgpa >= 9) return 'Gold medallist'
  if (cgpa >= 8) return 'Distinction'
  if (cgpa >= 6.5) return 'First class'
  if (cgpa >= 5) return 'Pass'
  return 'On probation'
}

export async function fetchLeaderboard() {
  try {
    const r = await fetch(`${API}/api/leaderboard`)
    return r.ok ? await r.json() : []
  } catch { return [] }
}

export async function fetchDepartments() {
  try {
    const r = await fetch(`${API}/api/departments`)
    return r.ok ? await r.json() : []
  } catch { return [] }
}

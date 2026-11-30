import { useEffect, useState } from 'react'
import { wakeServer } from '../net.js'
import { PROFS } from '../profs.js'
import ProfSprite from './ProfSprite.jsx'

export default function Login({ onLogin, notice }) {
  const saved = JSON.parse(localStorage.getItem('pw.session') || 'null')
  const [name, setName] = useState(saved?.name || '')
  const [pin, setPin] = useState('')
  const [err, setErr] = useState(notice?.text || '')
  const [busy, setBusy] = useState(false)
  const [server, setServer] = useState('checking') // checking | waking | ready | down
  const [secs, setSecs] = useState(0)

  useEffect(() => {
    let live = true
    const t0 = Date.now()
    // only call it "waking up" if the first answer takes more than ~1.5 s
    const slow = setTimeout(() => live && setServer((s) => (s === 'checking' ? 'waking' : s)), 1500)
    const tick = setInterval(() => live && setSecs(Math.round((Date.now() - t0) / 1000)), 1000)
    wakeServer().then((ok) => { if (live) { setServer(ok ? 'ready' : 'down'); clearInterval(tick) } })
    return () => { live = false; clearTimeout(slow); clearInterval(tick) }
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setErr('')
    try { await onLogin(name, pin) } catch (x) { setErr(x.message) }
    setBusy(false)
  }

  return (
    <main className="page login">
      <section className="login-copy">
        <h1 className="title">
          <span className="title-row">Prof</span>
          <span className="title-row">Wars</span>
        </h1>
        <p className="lede">Pick a professor, walk into the lobby, and settle it in a best-of-three on the Thomason lawn.</p>

        <form className="hall-ticket" onSubmit={submit}>
          <div className="ticket-head">
            <span>Hall ticket</span>
            <span className="ticket-no">Exam: End-sem brawl</span>
          </div>
          <label htmlFor="name">Your name on the scoreboard</label>
          <input
            id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname"
            placeholder="e.g. backbencher_42" autoFocus spellCheck={false}
          />
          <label htmlFor="pin">Pass phrase <small>(optional)</small></label>
          <input
            id="pin" type="password" value={pin} onChange={(e) => setPin(e.target.value)} maxLength={64} autoComplete="current-password"
            placeholder="keeps your name and CGPA yours"
          />
          <p className="hint">New name? Add a pass phrase to protect it on any device. Already protected? Enter it to sign back in.</p>
          {server === 'waking' && (
            <p className="server-status" role="status">
              <span className="dot" /> The game server was asleep and is starting up ({secs}s). This takes up to a minute; you can type your name meanwhile.
            </p>
          )}
          {server === 'down' && <p className="error">Can’t reach the game server. Refresh the page to try again.</p>}
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn btn-primary" disabled={busy || name.trim().length < 2}>
            {busy ? (server === 'ready' ? 'Checking the register…' : `Waking the server… ${secs}s`) : 'Enter campus'}
          </button>
        </form>
      </section>
      <section className="login-art" aria-hidden="true">
        <div className="lineup">
          {[PROFS[4], PROFS[5], PROFS[3]].map((p, i) => (
            <div key={p.id} className={`lineup-${i}`}><ProfSprite prof={p} animate size={i === 1 ? 190 : 150} face={i === 2 ? -1 : 1} /></div>
          ))}
        </div>
        <p className="margin-note">attendance: 9 profs present</p>
      </section>
    </main>
  )
}

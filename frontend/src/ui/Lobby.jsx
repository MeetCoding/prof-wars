import { useEffect, useRef, useState } from 'react'
import { PROF, PROFS } from '../profs.js'
import ProfSprite from './ProfSprite.jsx'
import Options from './Options.jsx'
import Today from './Today.jsx'
import { STAGES, STAGE_ORDER } from '../game/constants.js'
import { rankTitle, fetchLeaderboard, fetchDepartments } from '../net.js'

const STATUS = { idle: 'In the lobby', queue: 'Looking for a fight', fighting: 'Fighting', practice: 'Practising', hosting: 'Waiting in a private room', watching: 'Watching a fight' }

// IIT Roorkee departments: your team for the weekly ladder (inter-department wins count double)
const DEPTS = ['CSE', 'ECE', 'EE', 'ME', 'CE', 'CHE', 'MME', 'PH', 'BT', 'ARCH', 'MATH', 'PIE', 'HSS', 'MGMT', 'OTHER']
const YEAR = new Date().getFullYear()
function Departments({ onDept }) {
  const saved = JSON.parse(localStorage.getItem('pw.dept') || '{}')
  const [dept, setDept] = useState(saved.dept || '')
  const [batch, setBatch] = useState(saved.batch || '')
  const [rows, setRows] = useState([])
  useEffect(() => {
    let live = true
    const load = () => fetchDepartments().then((r) => live && setRows(r))
    load()
    const t = setInterval(load, 60000)
    return () => { live = false; clearInterval(t) }
  }, [])
  const save = (d, b) => {
    setDept(d); setBatch(b)
    localStorage.setItem('pw.dept', JSON.stringify({ dept: d, batch: b }))
    onDept?.(d, b ? +b : null)
  }
  return (
    <div className="merit depts" aria-label="Department ladder">
      <h2 className="h2">Department ladder <small>this week</small></h2>
      <div className="dept-pick">
        <label>Your department
          <select value={dept} onChange={(e) => save(e.target.value, batch)}>
            <option value="">Pick one</option>
            {DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label>Batch
          <select value={batch} onChange={(e) => save(dept, e.target.value)}>
            <option value="">—</option>
            {Array.from({ length: 8 }, (_, i) => YEAR + 3 - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      </div>
      {rows.length ? (
        <ol>
          {rows.slice(0, 8).map((r, i) => (
            <li key={r.dept} className={r.dept === dept ? 'mine' : ''}><span className="n">{i + 1}</span><b>{r.dept}</b><span>{r.players} players · {r.wins} wins</span><span className="num">{r.points}</span></li>
          ))}
        </ol>
      ) : <p className="hint">No ranked fights this week yet. Win online for your department: beating another department counts double.</p>}
    </div>
  )
}

// the Dean's merit list: top CGPAs from ranked online matches
function MeritList() {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let live = true
    const load = () => fetchLeaderboard().then((r) => live && setRows(r))
    load()
    const t = setInterval(load, 60000)
    return () => { live = false; clearInterval(t) }
  }, [])
  if (!rows?.length || rows[0].cgpa == null) return null
  return (
    <div className="merit" aria-label="Merit list">
      <h2 className="h2">Merit list</h2>
      <ol>
        {rows.slice(0, 8).map((r, i) => (
          <li key={r.name}><span className="n">{i + 1}</span><b>{r.name}</b><span>{rankTitle(r.cgpa)}</span><span className="num">{Number(r.cgpa).toFixed(2)}</span></li>
        ))}
      </ol>
    </div>
  )
}

export default function Lobby({ me, prof, players, invites, sent, chat, conn, onChallenge, onCancel, onAnswer, onQueue, onPractice, onLectures, onMode, onLook, onDept, hosting, onRoom, onWatch, onChangeProf, onChat }) {
  const self = players.find((p) => p.name === me.name)
  const queued = self?.status === 'queue'
  const others = players.filter((p) => p.name !== me.name)
  const [msg, setMsg] = useState('')
  const [level, setLevel] = useState(0.5)
  const [code, setCode] = useState('')
  const [ffaCount, setFfaCount] = useState(2)
  const [stage, setStage] = useState(() => localStorage.getItem('pw.stage') || 'random')
  const [opts, setOpts] = useState(false)
  const [p2, setP2] = useState(() => PROFS.find((p) => p.id !== prof.id)?.id || 'biplab')
  const chatEnd = useRef(null)
  useEffect(() => { chatEnd.current?.scrollIntoView({ block: 'nearest' }) }, [chat])

  return (
    <main className="page lobby">
      <header className="page-head lobby-head">
        <div>
          <h1 className="h1">Lobby</h1>
          <p className="sub">
            {conn === 'open' ? `${players.length} ${players.length === 1 ? 'student' : 'students'} on campus` : 'Reconnecting to the server…'}
          </p>
        </div>
        <button className="you-card" onClick={onChangeProf} style={{ '--accent': prof.css }} aria-label={`You are playing as ${prof.name}. Change professor`}>
          <img className="you-face" src={`${import.meta.env.BASE_URL}sprites/portraits/${prof.id}.png`} alt="" />
          <span><b>{me.name}</b>{localStorage.getItem('pw.deansList') === '1' && <em className="deans" title="Cleared Semester Mode">Dean's List</em>}<br />as {prof.name}<br /><u>Change prof</u></span>
          {self && (
            <span className="record">
              {self.cgpa != null && <><b className="cgpa">CGPA {Number(self.cgpa).toFixed(2)}</b><small>{rankTitle(self.cgpa)}</small></>}
              {self.wins}W {self.losses}L
            </span>
          )}
        </button>
      </header>

      {invites.length > 0 && (
        <div className="invites">
          {invites.map((i) => (
            <div key={i.from} className="invite" style={{ '--accent': PROF[i.prof]?.css }}>
              <img className="invite-face" src={`${import.meta.env.BASE_URL}sprites/portraits/${i.prof}.png`} alt="" />
              <p><b>{i.from}</b> challenged you. They’re playing {PROF[i.prof]?.name}.</p>
              <button className="btn btn-primary" onClick={() => onAnswer(i.from, true)}>Accept</button>
              <button className="btn btn-quiet" onClick={() => onAnswer(i.from, false)}>Decline</button>
            </div>
          ))}
        </div>
      )}

      <section className="register" aria-label="Students online">
        <h2 className="h2">Attendance register</h2>
        {others.length === 0 ? (
          <div className="empty">
            <p>Nobody else is here yet. Send the link to your class group, or warm up against a bot while you wait.</p>
          </div>
        ) : (
          <table>
            <thead><tr><th>Name</th><th>Prof</th><th className="num">CGPA</th><th className="num">Record</th><th><span className="sr">Action</span></th></tr></thead>
            <tbody>
              {others.map((p) => {
                const pr = PROF[p.prof]
                const pending = sent.has(p.name.toLowerCase())
                const busy = p.status === 'fighting' || p.status === 'practice'
                return (
                  <tr key={p.name}>
                    <td><b>{p.name}</b><span className="status">{STATUS[p.status]}</span></td>
                    <td><span className="chip" style={{ '--accent': pr?.css }}>{pr?.name.replace('Prof. ', '')}</span></td>
                    <td className="num" title={rankTitle(p.cgpa)}>{p.cgpa != null ? Number(p.cgpa).toFixed(2) : '–'}</td>
                    <td className="num">{p.wins}–{p.losses}</td>
                    <td className="act">
                      {p.status === 'fighting' && p.room ? <button className="btn btn-quiet" onClick={() => onWatch(p.room)}>Watch</button>
                        : busy ? <span className="muted">Busy</span>
                        : pending ? <button className="btn btn-quiet" onClick={() => onCancel(p.name)}>Cancel challenge</button>
                        : <button className="btn" onClick={() => onChallenge(p.name)}>Challenge</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <MeritList />
        <Departments onDept={onDept} />
      </section>

      <section className="play-now">
        <h2 className="h2">Play now</h2>
        <button className={`btn btn-primary btn-big ${queued ? 'is-waiting' : ''}`} onClick={() => onQueue(!queued)}>
          {queued ? 'Waiting for an opponent… tap to stop' : 'Quick match'}
        </button>
        <p className="hint">Matches you with the next student who taps it.</p>
        <div className="private">
          {hosting ? (
            <div className="code-wait" role="status">
              <span>Room code</span><b>{hosting}</b>
              <small>Tell your friend to enter this code. Waiting…</small>
              <button className="btn btn-quiet" onClick={() => onRoom('cancel')}>Close room</button>
            </div>
          ) : (
            <>
              <button className="btn" onClick={() => onRoom('create')}>Private room</button>
              <form className="join" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) onRoom('join', code) }}>
                <label htmlFor="code" className="sr">Room code</label>
                <input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} placeholder="CODE" autoComplete="off" spellCheck={false} />
                <button className="btn" disabled={code.length !== 4}>Join</button>
              </form>
            </>
          )}
        </div>
        <div className="practice">
          <button className="btn" onClick={() => onPractice(level)}>Practise against a bot</button>
          <div className="seg" role="radiogroup" aria-label="Bot difficulty">
            {[[0.2, 'Easy'], [0.5, 'Normal'], [0.9, 'Hard']].map(([v, l]) => (
              <button key={l} role="radio" aria-checked={level === v} className={level === v ? 'on' : ''} onClick={() => setLevel(v)}>{l}</button>
            ))}
          </div>
        </div>
        <label className="stage-pick">Stage for offline fights
          <select value={stage} onChange={(e) => { setStage(e.target.value); localStorage.setItem('pw.stage', e.target.value) }}>
            <option value="random">Random</option>
            {STAGE_ORDER.map((id) => <option key={id} value={id}>{STAGES[id].name}{STAGES[id].twist ? ' (hazards)' : ''}</option>)}
          </select>
        </label>
        {stage !== 'random' && STAGES[stage]?.blurb && <p className="hint">{STAGES[stage].blurb}</p>}
        <button className="btn btn-quiet lectures-btn" onClick={onLectures}>New here? Attend the lectures (tutorial)</button>
        <button className="btn btn-quiet" onClick={() => setOpts(true)}>Options: keys, colours, effects</button>
        {opts && <Options onClose={() => setOpts(false)} />}
        <Today prof={prof} onLook={onLook} />
        <h3 className="modes-h">More modes</h3>
        <div className="modes">
          <button className="btn" onClick={() => onMode('semester')}>Semester Mode<small>8 fights to the Director</small></button>
          <button className="btn" onClick={() => onMode('tug', { level })}>Tug of War<small>Run to your department</small></button>
          <button className="btn" onClick={() => onMode('training')}>Training room<small>Dummy, hitboxes, frame data</small></button>
          <div className="local-vs">
            <button className="btn" onClick={() => onMode('local', { p2, players: ffaCount })}>{ffaCount > 2 ? `Free-for-all (${ffaCount})` : 'Local versus'}<small>{ffaCount > 2 ? 'Last one standing; pads 3–4 or bots' : '2 players, one keyboard or pads'}</small></button>
            <label>Players
              <select value={ffaCount} onChange={(e) => setFfaCount(+e.target.value)}>
                {[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label>Player 2 plays
              <select value={p2} onChange={(e) => setP2(e.target.value)}>
                {PROFS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </div>
        </div>
      </section>

      <section className="board" aria-label="Notice board">
        <h2 className="h2">Notice board</h2>
        <div className="chits">
          {chat.length === 0 && <p className="muted">No notices yet. Trash talk goes here.</p>}
          {chat.map((c, i) => (
            <p key={c.ts + c.from + i} className="chit"><b>{c.from}</b> {c.text}</p>
          ))}
          <span ref={chatEnd} />
        </div>
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) { onChat(msg); setMsg('') } }}>
          <label className="sr" htmlFor="chat">Post a notice</label>
          <input id="chat" value={msg} maxLength={140} onChange={(e) => setMsg(e.target.value)} placeholder="Post a notice" />
          <button className="btn" disabled={!msg.trim()}>Post</button>
        </form>
      </section>
    </main>
  )
}

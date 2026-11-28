import { useState } from 'react'
import { PROFS } from '../profs.js'
import Silhouette from './Silhouette.jsx'

function Portrait({ id }) {
  const [ok, setOk] = useState(true)
  if (!ok) return null
  return <img className="portrait" src={`${import.meta.env.BASE_URL}sprites/portraits/${id}.png`} alt="" onError={() => setOk(false)} />
}

export default function Select({ prof, onPick, onDone }) {
  const current = PROFS.find((p) => p.id === prof)
  return (
    <main className="page select">
      <header className="page-head">
        <h1 className="h1">Pick your prof</h1>
        <p className="sub">Everyone has a punch, a kick and two specials. Taller profs hit harder but move slower.</p>
      </header>
      <div className="roster" role="radiogroup" aria-label="Professors">
        {PROFS.map((p) => {
          const on = p.id === prof
          return (
            <button
              key={p.id} role="radio" aria-checked={on} className={`id-card ${on ? 'is-on' : ''}`}
              style={{ '--accent': p.css }} onClick={() => onPick(p.id)}
            >
              <div className="id-photo">
                <Silhouette prof={p} animate={on} size={110} />
                <Portrait id={p.id} />
              </div>
              <div className="id-body">
                <span className="id-name">{p.name}</span>
                <span className="id-meta">{p.ft}, {p.build}</span>
                <ul className="id-moves">
                  {p.specials.map((s) => <li key={s.key}>{s.name}</li>)}
                </ul>
              </div>
              {on && <svg className="red-circle" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true"><path d="M18 64 C 14 18, 186 8, 188 58 C 190 104, 30 116, 12 70 C 6 52, 40 26, 96 20" /></svg>}
            </button>
          )
        })}
      </div>
      <aside className="dossier" style={{ '--accent': current.css }}>
        <h2 className="dossier-name">{current.name}</h2>
        <dl className="stats">
          <Stat label="Power" v={current.power} />
          <Stat label="Speed" v={current.speed} />
          <Stat label="Reach" v={current.reach} />
        </dl>
        {current.specials.map((s, i) => (
          <p key={s.key} className="move"><b>{s.name}</b> <kbd>{i ? 'I' : 'U'}</kbd><br />{s.blurb}</p>
        ))}
        <button className="btn btn-primary" onClick={onDone}>Go to the lobby</button>
      </aside>
    </main>
  )
}

function Stat({ label, v }) {
  const n = Math.round(((v - 0.8) / 0.45) * 5)
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd aria-label={`${n} of 5`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < n ? 'tick on' : 'tick'} />)}</dd>
    </div>
  )
}

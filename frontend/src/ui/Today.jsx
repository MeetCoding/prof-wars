import { useEffect, useState } from 'react'
import { dailyState, todayEvent, merit, MERIT_PER } from '../game/events.js'
import { PALETTES, TITLES, buy, cosmetics, equip, owns } from '../cosmetics.js'
import { QUOTES } from '../profs.js'

// the lobby's daily panel: today's event, three challenges, merit points and the locker
export default function Today({ prof, onLook }) {
  const ev = todayEvent()
  const [list, setList] = useState(dailyState)
  const [pts, setPts] = useState(merit)
  const [locker, setLocker] = useState(false)
  useEffect(() => { const t = setInterval(() => { setList(dailyState()); setPts(merit()) }, 5000); return () => clearInterval(t) }, [])
  return (
    <section className="today" aria-label="Today">
      <h3 className="modes-h">Today</h3>
      <p className="event"><b>{ev.name}{ev.seasonal ? ' (season)' : ''}</b> {ev.desc} <small>Offline fights only.</small></p>
      <ul className="challenges">
        {list.map((c) => (
          <li key={c.id} className={c.done ? 'done' : ''}>
            <span>{c.text}</span>
            <i style={{ '--p': `${(c.have / c.need) * 100}%` }} />
            <small>{c.done ? `+${MERIT_PER}` : `${c.have}/${c.need}`}</small>
          </li>
        ))}
      </ul>
      <div className="merit-row">
        <span><b>{pts}</b> merit points</span>
        <button className="btn btn-quiet" onClick={() => setLocker(true)}>Locker: outfits and titles</button>
      </div>
      {locker && <Locker prof={prof} onClose={() => { setLocker(false); setPts(merit()); onLook?.() }} />}
    </section>
  )
}

function Locker({ prof, onClose }) {
  const [v, setV] = useState(cosmetics)
  const [msg, setMsg] = useState('')
  const refresh = () => setV(cosmetics())
  const pick = (kind, item) => {
    if (!owns(item.id)) {
      if (item.unlock) { setMsg('Clear Semester Mode to unlock this.'); return }
      if (!buy(item.id)) { setMsg(`Needs ${item.cost} merit points. Finish today's challenges to earn more.`); return }
    }
    equip(kind, item.id, prof.id)
    setMsg('')
    refresh()
  }
  useEffect(() => {
    const k = (e) => { if (e.code === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  })
  const cur = v.palette[prof.id] || 'default'
  const quotes = QUOTES[prof.id] || []
  return (
    <div className="manual options locker" role="dialog" aria-modal="true" aria-labelledby="locker-title">
      <h2 id="locker-title">Locker · {prof.name}</h2>
      <p className="hint">{merit()} merit points. Outfits are per prof; your title and outfit show online too.</p>
      <h3>Outfit</h3>
      <div className="swatches">
        {PALETTES.map((p) => (
          <button key={p.id} className={`swatch sw-${p.id} ${cur === p.id ? 'on' : ''}`} onClick={() => pick('palette', p)}>
            <img src={`${import.meta.env.BASE_URL}sprites/portraits/${prof.id}.png`} alt="" />
            <span>{p.name}</span><small>{owns(p.id) ? (cur === p.id ? 'Wearing' : 'Owned') : `${p.cost} pts`}</small>
          </button>
        ))}
      </div>
      <h3>Title</h3>
      <div className="title-list">
        {TITLES.map((t) => (
          <button key={t.id || 'none'} className={`btn btn-quiet ${v.title === t.id ? 'on' : ''}`} onClick={() => pick('title', t)}>
            {t.name} <small>{owns(t.id) || !t.cost ? (t.unlock && !owns(t.id) ? 'Semester' : '') : `${t.cost} pts`}</small>
          </button>
        ))}
      </div>
      <h3>Victory quote</h3>
      <div className="quote-list">
        {[null, ...quotes.map((_, i) => i)].map((i) => (
          <label key={i ?? 'r'} className="opt-row">
            <input type="radio" name="quote" checked={(v.quote[prof.id] ?? null) === i} onChange={() => { equip('quote', i, prof.id); refresh() }} />
            {i == null ? 'Random each time' : `“${quotes[i]}”`}
          </label>
        ))}
      </div>
      {msg && <p className="error" role="alert">{msg}</p>}
      <div className="manual-foot"><button className="btn btn-primary" onClick={onClose} autoFocus>Done</button></div>
    </div>
  )
}

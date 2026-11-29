import { useEffect, useRef, useState } from 'react'
import { Game } from '../game/Game.js'

const isTouch = typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && !window.matchMedia?.('(pointer: fine)').matches))
const face = (id) => `${import.meta.env.BASE_URL}sprites/portraits/${id}.png`

export default function Fight({ match, net, onEnd, onQuit }) {
  const host = useRef(null)
  const game = useRef(null)
  const [hud, setHud] = useState(null)
  const [confirm, setConfirm] = useState(false)
  // PC players get the controls card before the first round
  const [manual, setManual] = useState(() => !isTouch && localStorage.getItem('pw.skipManual') !== '1')
  const started = useRef(false)

  const begin = () => {
    if (started.current) return
    started.current = true
    game.current?.begin()
  }

  useEffect(() => {
    const g = new Game({
      el: host.current, mode: match.mode, side: match.side, you: match.you, opp: match.opp, net, botLevel: match.level, touch: isTouch,
      onEnd: (r) => onEnd(r),
    })
    game.current = g
    if (import.meta.env.DEV) window.__pw = g
    g.init()
    if (!manual) begin()
    let raf, ver = -1
    const poll = () => {
      if (g.hudVersion !== ver) { ver = g.hudVersion; setHud({ ...g.hud, energy: [...g.hud.energy] }) }
      raf = requestAnimationFrame(poll)
    }
    poll()
    return () => { cancelAnimationFrame(raf); g.destroy() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // the server starts the round anyway after 15 s: close the card if that happens
  useEffect(() => {
    if (hud?.round >= 1 && manual && !started.current) { setManual(false); begin() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud?.round])

  useEffect(() => {
    if (isTouch) return
    const onKey = (e) => {
      if (e.code === 'KeyH') setManual((m) => !m)
      else if (manual && (e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); closeManual() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const closeManual = () => { setManual(false); begin() }

  const quit = () => {
    game.current?.leave()
    onQuit()
  }

  const side = match.side
  const profs = side === 0 ? [match.you.prof, match.opp.prof] : [match.opp.prof, match.you.prof]
  return (
    <main className="fight">
      <div className="fight-canvas" ref={host} />
      {(!hud || hud.loading) && <div className="loading">Setting up the stage…</div>}
      {hud && !hud.loading && (
        <div className="hud">
          <Bar i={0} hud={hud} prof={profs[0]} mine={side === 0} />
          <div className="clock" aria-label={`${hud.time} seconds left`}>
            <span>{hud.time}</span>
            <small>Round {hud.round || 1}</small>
          </div>
          <Bar i={1} hud={hud} prof={profs[1]} mine={side === 1} />
        </div>
      )}
      {hud?.banner && <div key={hud.bannerKey} className="banner">{hud.banner}</div>}
      {hud?.toast && <div key={hud.toast.key} className="fight-toast">{hud.toast.text}</div>}
      <button className="leave" onClick={() => setConfirm(true)}>Leave</button>
      {!isTouch && <button className="help-btn" onClick={() => setManual(true)}>Controls (H)</button>}
      {manual && <Manual prof={match.you.prof} online={match.mode === 'online'} first={!started.current} onClose={closeManual} />}
      {confirm && (
        <div className="confirm" role="dialog" aria-modal="true" aria-label="Leave the fight">
          <p>{match.mode === 'online' ? 'Leaving counts as a loss.' : 'Leave this practice fight?'}</p>
          <button className="btn btn-primary" onClick={quit}>Leave the fight</button>
          <button className="btn btn-quiet" onClick={() => setConfirm(false)}>Keep fighting</button>
        </div>
      )}
      {isTouch && <TouchPad game={game} prof={match.you.prof} energy={hud?.energy?.[side] ?? 0} />}
      <div className="rotate">Turn your phone sideways to fight.</div>
    </main>
  )
}

function Manual({ prof, online, first, onClose }) {
  const [skip, setSkip] = useState(localStorage.getItem('pw.skipManual') === '1')
  const toggle = (v) => { setSkip(v); localStorage.setItem('pw.skipManual', v ? '1' : '0') }
  const btn = useRef(null)
  useEffect(() => { btn.current?.focus() }, [])
  const [s1, s2] = prof.specials
  return (
    <div className="manual" role="dialog" aria-modal="true" aria-labelledby="manual-title">
      <h2 id="manual-title">How to fight</h2>
      <table>
        <tbody>
          <tr><td><kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd></td><td>Move</td></tr>
          <tr><td><kbd>Space</kbd></td><td>Jump. Tap for a short hop, hold for full height</td></tr>
          <tr><td>Hold <kbd>W</kbd></td><td>Climb anything with green rails. <kbd>Space</kbd> jumps off</td></tr>
          <tr><td><kbd>S</kbd></td><td>Crouch. On a ledge, drop down</td></tr>
          <tr><td><kbd>J</kbd></td><td>Punch</td></tr>
          <tr><td><kbd>K</kbd></td><td>Kick</td></tr>
          <tr><td>Hold <kbd>L</kbd> or <kbd>Shift</kbd></td><td>Block</td></tr>
          <tr><td><kbd>U</kbd></td><td>{s1.name}: {s1.blurb}</td></tr>
          <tr><td><kbd>I</kbd></td><td>{s2.name}: {s2.blurb}</td></tr>
          <tr><td><kbd>H</kbd> / <kbd>M</kbd></td><td>Show these controls / hide the stage markers</td></tr>
        </tbody>
      </table>
      <ul className="tips">
        <li><span className="key-ledge">Yellow edges</span> are ledges you can land on. <span className="key-climb">Green rails</span> can be climbed.</li>
        <li>Crouching dodges punches. Kicks hit crouchers. Tap attacks in a rhythm to chain them.</li>
        <li>Specials cost half the yellow energy bar. It fills over time and when you hit or get hit.</li>
        <li>Best of three rounds, 60 seconds each.</li>
      </ul>
      <div className="manual-foot">
        <button ref={btn} className="btn btn-primary" onClick={onClose}>{first ? (online ? 'I’m ready' : 'Start the fight') : 'Back to the fight'}</button>
        <label><input type="checkbox" checked={skip} onChange={(e) => toggle(e.target.checked)} /> Don’t show before every fight</label>
        {first && online && <span className="wait">The fight starts when you’re both ready, or after 15 seconds.</span>}
      </div>
    </div>
  )
}

function Bar({ i, hud, prof, mine }) {
  const hp = hud.hp[i]
  const en = hud.energy[i]
  return (
    <div className={`bar bar-${i} ${mine ? 'mine' : ''}`} style={{ '--accent': prof.css }}>
      <div className="bar-name">
        <img className="bar-face" src={face(prof.id)} alt="" />
        <b>{hud.names[i]}</b> <span>{prof.name}</span>
        <span className="pips">{[0, 1].map((k) => <i key={k} className={k < hud.score[i] ? 'won' : ''} />)}</span>
      </div>
      <div className="hp" role="meter" aria-valuenow={Math.round(hp)} aria-valuemin={0} aria-valuemax={100} aria-label="Health">
        <div className="hp-lag" style={{ width: `${hp}%` }} />
        <div className="hp-fill" style={{ width: `${hp}%` }} />
      </div>
      <div className="en" aria-label={`Energy ${en}`}>
        <div className="en-fill" style={{ width: `${en}%` }} />
        <span className="en-mark" />
      </div>
    </div>
  )
}

function TouchPad({ game, prof, energy }) {
  const inp = () => game.current?.input
  const hold = (k) => ({
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); inp()?.down(k) },
    onPointerUp: () => inp()?.up(k),
    onPointerCancel: () => inp()?.up(k),
    onPointerLeave: () => inp()?.up(k),
  })
  const ready = energy >= 50
  return (
    <div className="touch" onContextMenu={(e) => e.preventDefault()}>
      <div className="pad">
        <button className="t t-up" {...hold('up')} aria-label="Climb">▲</button>
        <button className="t t-left" {...hold('left')} aria-label="Left">◀</button>
        <button className="t t-right" {...hold('right')} aria-label="Right">▶</button>
        <button className="t t-down" {...hold('down')} aria-label="Crouch or drop down">▼</button>
      </div>
      <div className="acts">
        <button className={`t t-s ${ready ? 'ready' : ''}`} style={{ '--accent': prof.css }} {...hold('s1')}>{prof.specials[0].name}</button>
        <button className={`t t-s ${ready ? 'ready' : ''}`} style={{ '--accent': prof.css }} {...hold('s2')}>{prof.specials[1].name}</button>
        <button className="t t-block" {...hold('block')}>Block</button>
        <button className="t t-jump" {...hold('jump')}>Jump</button>
        <button className="t t-kick" {...hold('kick')}>Kick</button>
        <button className="t t-punch" {...hold('punch')}>Punch</button>
      </div>
    </div>
  )
}

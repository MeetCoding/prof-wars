import { useEffect, useRef, useState } from 'react'
import { Game } from '../game/Game.js'

const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)

export default function Fight({ match, net, onEnd, onQuit }) {
  const host = useRef(null)
  const game = useRef(null)
  const [hud, setHud] = useState(null)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    const g = new Game({
      el: host.current, mode: match.mode, side: match.side, you: match.you, opp: match.opp, net, botLevel: match.level,
      onEnd: (r) => onEnd(r),
    })
    game.current = g
    if (import.meta.env.DEV) window.__pw = g
    g.init()
    let raf, ver = -1
    const poll = () => {
      if (g.hudVersion !== ver) { ver = g.hudVersion; setHud({ ...g.hud, energy: [...g.hud.energy] }) }
      raf = requestAnimationFrame(poll)
    }
    poll()
    return () => { cancelAnimationFrame(raf); g.destroy() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const quit = () => {
    game.current?.leave()
    onQuit()
  }

  const side = match.side
  const profs = side === 0 ? [match.you.prof, match.opp.prof] : [match.opp.prof, match.you.prof]
  return (
    <main className="fight">
      <div className="fight-canvas" ref={host} />
      {hud && (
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
      {confirm && (
        <div className="confirm" role="dialog" aria-modal="true" aria-label="Leave the fight">
          <p>{match.mode === 'online' ? 'Leaving counts as a loss.' : 'Leave this practice fight?'}</p>
          <button className="btn btn-primary" onClick={quit}>Leave the fight</button>
          <button className="btn btn-quiet" onClick={() => setConfirm(false)}>Keep fighting</button>
        </div>
      )}
      {isTouch ? <TouchPad game={game} prof={match.you.prof} energy={hud?.energy?.[side] ?? 0} /> : <KeyHint prof={match.you.prof} />}
      <div className="rotate">Turn your phone sideways to fight.</div>
    </main>
  )
}

function Bar({ i, hud, prof, mine }) {
  const hp = hud.hp[i]
  const en = hud.energy[i]
  return (
    <div className={`bar bar-${i} ${mine ? 'mine' : ''}`} style={{ '--accent': prof.css }}>
      <div className="bar-name">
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

function KeyHint({ prof }) {
  return (
    <p className="keys">
      <kbd>A</kbd><kbd>D</kbd> move <kbd>W</kbd> jump <kbd>S</kbd> crouch <kbd>J</kbd> punch <kbd>K</kbd> kick <kbd>L</kbd> block
      <kbd>U</kbd> {prof.specials[0].name} <kbd>I</kbd> {prof.specials[1].name}
    </p>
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
        <button className="t t-up" {...hold('up')} aria-label="Jump">▲</button>
        <button className="t t-left" {...hold('left')} aria-label="Left">◀</button>
        <button className="t t-right" {...hold('right')} aria-label="Right">▶</button>
        <button className="t t-down" {...hold('down')} aria-label="Crouch">▼</button>
      </div>
      <div className="acts">
        <button className={`t t-s ${ready ? 'ready' : ''}`} style={{ '--accent': prof.css }} {...hold('s1')}>{prof.specials[0].name}</button>
        <button className={`t t-s ${ready ? 'ready' : ''}`} style={{ '--accent': prof.css }} {...hold('s2')}>{prof.specials[1].name}</button>
        <button className="t t-block" {...hold('block')}>Block</button>
        <button className="t t-kick" {...hold('kick')}>Kick</button>
        <button className="t t-punch" {...hold('punch')}>Punch</button>
      </div>
    </div>
  )
}

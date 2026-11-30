import { useEffect, useRef, useState } from 'react'
import { Game } from '../game/Game.js'
import { volumes, setVolume } from '../game/audio.js'
import { MOVES, SUPERS } from '../game/moves.js'
import { DUMMY_MODES } from '../game/training.js'
import Options, { useSettings } from './Options.jsx'
import { CB_COLOURS } from '../settings.js'
import { loadout, titleName } from '../cosmetics.js'
import ProfSprite from './ProfSprite.jsx'
import { fullscreenForFight } from '../fullscreen.js'

const isTouch = typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && !window.matchMedia?.('(pointer: fine)').matches))
const face = (id) => `${import.meta.env.BASE_URL}sprites/portraits/${id}.png`

export default function Fight({ match, net, onEnd, onQuit }) {
  const host = useRef(null)
  const game = useRef(null)
  const [hud, setHud] = useState(null)
  const [paused, setPaused] = useState(false) // the pause menu (Esc); online fights keep running
  const [confirm, setConfirm] = useState(false)
  const [moves, setMoves] = useState(false)
  const [opts, setOpts] = useState(false)
  // the title badge on each player card
  const titleOf = (i) => {
    const who = i === match.side ? match.you : match.opp
    const look = who.look ?? (match.mode !== 'spectate' && who === match.you && match.mode !== 'local' ? loadout(who.prof.id) : null)
    return titleName(look?.title)
  }
  // fights run fullscreen (and back to a window when the fight ends)
  useEffect(() => fullscreenForFight(), [])
  // PC players get the controls card before the first round
  const [manual, setManual] = useState(() => !isTouch && match.mode !== 'spectate' && localStorage.getItem('pw.skipManual') !== '1')
  const started = useRef(false)

  const begin = () => {
    if (started.current) return
    started.current = true
    game.current?.begin()
  }

  useEffect(() => {
    // your equipped outfit, title and quote (online opponents bring theirs from the server)
    const you = match.mode === 'spectate' || match.you.look ? match.you : { ...match.you, look: loadout(match.you.prof.id) }
    const g = new Game({
      el: host.current, mode: match.mode, side: match.side, you, opp: match.opp, net, botLevel: match.level, touch: isTouch, tutorial: !!match.tutorial, training: !!match.training, tug: !!match.tug, stage: match.stage, extra: match.extra,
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
      else if (e.code === 'Escape') { e.preventDefault(); if (confirm) setConfirm(false); else setPaused((p) => !p) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const closeManual = () => { setManual(false); begin() }

  // practice fights really pause; online fights can't (the other player keeps going)
  useEffect(() => { if (match.mode !== 'online' && game.current) game.current.paused = paused || confirm }, [paused, confirm, match.mode])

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
        <div className={`hud ${isTouch ? 'hud-touch' : ''}`}>
          <Card i={0} hud={hud} prof={profs[0]} mine={side === 0 && match.mode !== 'local'} title={titleOf(0)} />
          {match.tutorial || match.training ? <div className="clock-gap" /> : (
            <div className="clock" aria-label={`${hud.time} seconds left`}>
              <span>{hud.time}</span>
              <small>Round {hud.round || 1}</small>
            </div>
          )}
          <Card i={1} hud={hud} prof={profs[1]} mine={side === 1 && match.mode !== 'local'} title={titleOf(1)} />
        </div>
      )}
      {hud && match.extra?.length > 0 && (
        <div className="hud-extra">
          {match.extra.map((e, k) => <Card key={k} i={2 + k} hud={hud} prof={e.prof} />)}
        </div>
      )}
      {hud?.banner && <div key={hud.bannerKey} className={`banner ${hud.bannerStyle || ''}`}>{hud.banner}</div>}
      {hud?.quote && (
        <div className="quote" style={{ '--c': hud.quote.css }}>
          <b>{hud.quote.name}</b>
          <span>“{hud.quote.text}”</span>
        </div>
      )}
      {hud?.cutin && (
        <div key={hud.cutin.key} className={`cutin cutin-${hud.cutin.side}`} aria-live="polite">
          <img src={face(hud.cutin.prof)} alt="" />
          <div><small>Final Exam</small><b>{hud.cutin.name}</b></div>
        </div>
      )}
      {hud?.silence && (
        <div className="silence" aria-label="Silence meter">
          {[0, 1].map((i) => <i key={i} className={hud.silence[i] >= 100 ? 'full' : ''} style={{ '--p': `${hud.silence[i]}%` }} />)}
          <span>Silence meter: a special on a full meter costs a fine</span>
        </div>
      )}
      {hud?.tug && (
        <div className="tug" aria-label="Tug of War progress">
          <i className="tug-l" style={{ width: `${hud.tug[1] * 50}%`, '--c': profs[1].css }} />
          <i className="tug-r" style={{ width: `${hud.tug[0] * 50}%`, '--c': profs[0].css }} />
          <span>◀ {profs[1].name.replace('Prof. ', '')}'s end · {profs[0].name.replace('Prof. ', '')}'s end ▶</span>
        </div>
      )}
      {hud?.training && <TrainingPanel t={hud.training} game={game} />}
      {hud?.lesson && (
        <div className={`lesson ${hud.lesson.done ? 'passed' : ''}`} aria-live="polite">
          <small>{hud.lesson.n} / {hud.lesson.of}</small>
          <b>{hud.lesson.title}</b>
          <span className="goal">{hud.lesson.goal}{hud.lesson.need > 1 && ` (${hud.lesson.have}/${hud.lesson.need})`}</span>
          {hud.lesson.how && <span className="how">{hud.lesson.how}</span>}
          {hud.lesson.finished && <button className="btn btn-primary" onClick={quit}>Back to the lobby</button>}
        </div>
      )}
      {hud?.toast && <div key={hud.toast.key} className="fight-toast">{hud.toast.text}</div>}
      <button className="pause-btn" onClick={() => setPaused(true)} aria-label="Pause menu"><span /><span /></button>
      {!isTouch && !paused && !manual && <p className="esc-hint"><kbd>Esc</kbd> menu</p>}
      {manual && <Manual local={match.mode === 'local'} prof={match.you.prof} online={match.mode === 'online'} first={!started.current} onClose={closeManual} />}
      {moves && <MoveList prof={match.you.prof} onClose={() => setMoves(false)} />}
      {opts && <Options onClose={() => setOpts(false)} />}
      {paused && !confirm && !moves && !opts && (
        <div className="confirm" role="dialog" aria-modal="true" aria-label="Pause menu">
          <div className="confirm-box">
            <h2>Paused</h2>
            {match.mode === 'online' && <p className="hint">The fight keeps going while this menu is open.</p>}
            <button className="btn btn-primary" autoFocus onClick={() => setPaused(false)}>Resume</button>
            <button className="btn" onClick={() => { setPaused(false); setManual(true) }}>Controls</button>
            <button className="btn" onClick={() => setMoves(true)}>Move list</button>
            <button className="btn" onClick={() => setOpts(true)}>Options</button>
            <Volumes />
            <button className="btn" onClick={() => setConfirm(true)}>Leave the fight</button>
          </div>
        </div>
      )}
      {confirm && (
        <div className="confirm" role="dialog" aria-modal="true" aria-label="Leave the fight">
          <div className="confirm-box">
            <h2>{match.mode === 'online' ? 'Leaving counts as a loss.' : 'Leave this practice fight?'}</h2>
            <button className="btn btn-primary" autoFocus onClick={quit}>Leave the fight</button>
            <button className="btn btn-quiet" onClick={() => { setConfirm(false); setPaused(false) }}>Keep fighting</button>
          </div>
        </div>
      )}
      {match.mode === 'spectate' && <p className="watching-tag">Watching</p>}
      {hud?.event && !hud.lesson && !hud.training && <p className="event-tag" title={hud.event.desc}><b>{hud.event.name}</b> {hud.event.desc}</p>}
      {hud?.spectators > 0 && match.mode === 'online' && <p className="watching-tag">{hud.spectators} watching</p>}
      {isTouch && match.mode !== 'spectate' && <TouchPad game={game} prof={match.you.prof} energy={hud?.energy?.[side] ?? 0} />}
      <div className="rotate">Turn your phone sideways to fight.</div>
    </main>
  )
}

// pause-menu move list with frame data: startup / on block (+ is safe, - is punishable)
const INPUTS = { punch: 'Tap J', kick: 'Tap K', hpunch: 'Hold J', hkick: 'Hold K', airkick: 'K in the air', throw: 'J + K' }
function MoveList({ prof, onClose }) {
  const btn = useRef(null)
  useEffect(() => { btn.current?.focus() }, [])
  useEffect(() => {
    const k = (e) => { if (e.code === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [onClose])
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`)
  return (
    <div className="manual movelist" role="dialog" aria-modal="true" aria-labelledby="ml-title">
      <h2 id="ml-title">Move list · {prof.name}</h2>
      <table>
        <thead><tr><th><span className="sr">Preview</span></th><th>Move</th><th>Input</th><th className="num">Dmg</th><th className="num">Startup</th><th className="num">On block</th></tr></thead>
        <tbody>
          {Object.entries(MOVES).map(([id, m]) => (
            <tr key={id}>
              <td className="pv"><ProfSprite prof={prof} anim={id === "airkick" ? "kick" : id} size={56} loop /></td>
              <td>{m.name}</td><td><kbd>{INPUTS[id]}</kbd></td>
              <td className="num">{Math.round(m.dmg * prof.power)}</td><td className="num">{m.startup}f</td>
              <td className={`num ${m.unblockable ? '' : m.onBlock < 0 ? 'minus' : 'plus'}`}>{m.unblockable ? '—' : sign(m.onBlock)}</td>
            </tr>
          ))}
          {prof.specials.map((sp, i) => (
            <tr key={sp.key}>
              <td className="pv" />
              <td>{sp.name}</td><td><kbd>{i ? 'I' : 'U'}</kbd> <small>hold: EX</small></td>
              <td className="num">{sp.dmg ?? '—'}</td><td className="num">{Math.round((sp.fireT || 0) * 60)}f</td><td className="num">—</td>
            </tr>
          ))}
          <tr><td className="pv" /><td>{SUPERS[prof.id] || 'Final Exam'}</td><td><kbd>U + I</kbd> <small>3 bars</small></td><td className="num">30</td><td className="num">—</td><td className="num">—</td></tr>
        </tbody>
      </table>
      <div className="manual-foot"><button ref={btn} className="btn btn-primary" onClick={onClose}>Back</button></div>
    </div>
  )
}

function TrainingPanel({ t, game }) {
  const T = game.current?.trainer
  if (!T) return null
  return (
    <div className="training" aria-label="Training room">
      <div className="tr-row">
        <span>Dummy</span>
        {DUMMY_MODES.map(([id, label]) => (
          <button key={id} className={t.mode === id ? 'on' : ''} disabled={id === 'playback' && !t.tape} onClick={() => T.setMode(id)}>{label}</button>
        ))}
      </div>
      <div className="tr-row">
        <button className={t.rec ? 'rec on' : 'rec'} onClick={() => T.toggleRecord()}>{t.rec ? '■ Stop recording' : '● Record dummy (6 s)'}</button>
        <button className={t.boxes ? 'on' : ''} onClick={() => T.toggleBoxes()}>Hitboxes</button>
      </div>
      {t.rec && <p className="tr-note">Recording: you are controlling the dummy.</p>}
      {t.fdata && (
        <p className="tr-data">
          <b>{t.fdata.name}</b> {t.fdata.blocked ? 'blocked' : 'hit'} for {t.fdata.dmg}
          {t.fdata.startup != null && <> · startup {t.fdata.startup}f</>}
          {t.fdata.adv != null && <> · <em className={t.fdata.adv < 0 ? 'minus' : 'plus'}>{t.fdata.adv > 0 ? '+' : ''}{t.fdata.adv}</em> on {t.fdata.blocked ? 'block' : 'hit'}</>}
          {t.fdata.combo > 1 && <> · combo {t.fdata.combo}</>}
        </p>
      )}
      <p className="tr-inputs" aria-label="Recent inputs">{t.inputs.map((x, i) => <kbd key={i}>{x}</kbd>)}</p>
    </div>
  )
}

function Manual({ prof, online, first, onClose, local }) {
  const [skip, setSkip] = useState(localStorage.getItem('pw.skipManual') === '1')
  const toggle = (v) => { setSkip(v); localStorage.setItem('pw.skipManual', v ? '1' : '0') }
  const btn = useRef(null)
  useEffect(() => { btn.current?.focus() }, [])
  const [s1, s2] = prof.specials
  return (
    <div className="manual" role="dialog" aria-modal="true" aria-labelledby="manual-title">
      <h2 id="manual-title">How to fight</h2>
      {local && (
        <p className="hint local-keys">
          <b>Player 1:</b> <kbd>A</kbd><kbd>D</kbd> move, <kbd>W</kbd> jump, <kbd>S</kbd> crouch, <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>U</kbd> <kbd>I</kbd> as below.<br />
          <b>Player 2:</b> arrows to move and jump; <kbd>Num1</kbd> punch, <kbd>Num2</kbd> kick, <kbd>Num3</kbd> block, <kbd>Num4</kbd> <kbd>Num5</kbd> specials
          (no numpad: <kbd>,</kbd> <kbd>.</kbd> <kbd>/</kbd> <kbd>;</kbd> <kbd>'</kbd>). Gamepads work too: X punch, Y kick, B block, A jump, LB / LT specials.
        </p>
      )}
      <table>
        <tbody>
          <tr><td><kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd></td><td>Move</td></tr>
          <tr><td><kbd>W</kbd> or <kbd>Space</kbd></td><td>Jump. Hold for full height to land on a roof; tap for a short hop</td></tr>
          <tr><td><kbd>S</kbd></td><td>Crouch. On a ledge, drop down</td></tr>
          <tr><td>Tap <kbd>J</kbd> / hold <kbd>J</kbd></td><td>Light punch / heavy punch</td></tr>
          <tr><td>Tap <kbd>K</kbd> / hold <kbd>K</kbd></td><td>Light kick / heavy kick (launches: juggle them)</td></tr>
          <tr><td><kbd>J</kbd> + <kbd>K</kbd></td><td>Throw (Viva): beats block. Throw back at the same time to tech</td></tr>
          <tr><td>Hold <kbd>L</kbd> or <kbd>Shift</kbd></td><td>Block. Tap it just before a hit to parry</td></tr>
          <tr><td><kbd>S</kbd> + <kbd>L</kbd></td><td>Roll through them</td></tr>
          <tr><td>Double-tap <kbd>A</kbd> / <kbd>D</kbd></td><td>Dash forward or backdash</td></tr>
          <tr><td><kbd>U</kbd> (hold: EX)</td><td>{s1.name}: {s1.blurb}</td></tr>
          <tr><td><kbd>I</kbd> (hold: EX)</td><td>{s2.name}: {s2.blurb}</td></tr>
          <tr><td><kbd>U</kbd> + <kbd>I</kbd></td><td>Final Exam super (3 full bars)</td></tr>
          <tr><td><kbd>Esc</kbd></td><td>Pause menu</td></tr>
          <tr><td><kbd>H</kbd></td><td>Show these controls again</td></tr>
        </tbody>
      </table>
      <ul className="tips">
        <li>Every roof is one full jump up. The ECE tower has steps on alternate sides all the way to the top.</li>
        <li>Light, light, heavy chains into a combo. Heavies are slow: if they block one, you get punished.</li>
        <li>Specials recharge on their own. The 3-bar meter fills when you attack, block, parry or walk forward: 1 bar = EX special, 3 bars = Final Exam.</li>
        <li>Under 25% health you get one Supplementary: +10% damage and half a bar.</li>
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

// player card along the bottom: framed portrait, name, chunky HP bar with a damage trail,
// energy in two segments of 50 (one special each) and round pips
function Card({ i, hud, prof, mine, title }) {
  const { cb } = useSettings()
  const hp = Math.max(0, Math.round(hud.hp[i]))
  const en = hud.energy[i]
  const seg = (k) => Math.max(0, Math.min(1, (en - k * 50) / 50)) // 3 bars of 50: EX costs 1, the super 3
  return (
    <div className={`card card-${i} ${mine ? 'mine' : ''} ${hp <= 25 ? 'low' : ''}`} style={{ '--accent': cb ? CB_COLOURS[i] : prof.css }}>
      {cb && <span className="pnum">P{i + 1}</span>}
      <div className="card-face"><img src={face(prof.id)} alt="" /></div>
      <div className="card-body">
        <div className="card-name">
          <b>{hud.names[i]}</b>{mine && <em>you</em>}{title && <em className="title-badge">{title}</em>}
          <span className="pips" aria-label={`${hud.score[i]} rounds won`}>{[0, 1].map((k) => <i key={k} className={k < hud.score[i] ? 'won' : ''} />)}</span>
        </div>
        <div className="card-prof">{prof.name}</div>
        <div className="hp" role="meter" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={100} aria-label="Health">
          <div className="hp-lag" style={{ width: `${hp}%` }} />
          <div className="hp-fill" style={{ width: `${hp}%` }} />
        </div>
        <div className="en" aria-label={`Energy ${en}`}>
          {[0, 1, 2].map((k) => (
            <div key={k} className={`en-seg ${seg(k) >= 1 ? 'full' : ''} ${en >= 150 ? 'super' : ''}`}><div style={{ width: `${seg(k) * 100}%` }} /></div>
          ))}
        </div>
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
  const ready = energy >= 50 // EX ready (specials themselves recharge on a cooldown)
  return (
    <div className="touch" onContextMenu={(e) => e.preventDefault()}>
      <div className="pad">
        <button className="t t-up" {...hold('jump')} aria-label="Jump">▲</button>
        <button className="t t-left" {...hold('left')} aria-label="Left">◀</button>
        <button className="t t-right" {...hold('right')} aria-label="Right">▶</button>
        <button className="t t-down" {...hold('down')} aria-label="Crouch or drop down">▼</button>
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

function Volumes() {
  const [v, setV] = useState({ ...volumes })
  const row = (k, label) => (
    <label className="vol">
      <span>{label}</span>
      <input type="range" min="0" max="1" step="0.05" value={v[k]} onChange={(e) => { const n = Number(e.target.value); setVolume(k, n); setV({ ...v, [k]: n }) }} />
    </label>
  )
  return <div className="vols">{row('master', 'Volume')}{row('music', 'Music')}{row('sfx', 'Effects')}</div>
}

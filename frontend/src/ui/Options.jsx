import { useEffect, useState, useSyncExternalStore } from 'react'
import { ACTIONS, keyName, onSettings, setSetting, settings } from '../settings.js'

export function useSettings() {
  return useSyncExternalStore(onSettings, settings)
}

// Options: key remapping, colour-blind colours, screen shake and effects intensity
export default function Options({ onClose }) {
  const s = useSettings()
  const [listen, setListen] = useState(null) // action waiting for a key
  const bound = (a, def) => s.keys[a] || def

  useEffect(() => {
    const k = (e) => {
      if (listen) {
        e.preventDefault(); e.stopPropagation()
        if (e.code !== 'Escape') {
          const keys = { ...s.keys }
          // a key can only do one thing: take it off any other action
          for (const [a, , def] of ACTIONS) if (a !== listen && bound(a, def) === e.code) keys[a] = def === e.code ? '' : def
          keys[listen] = e.code
          setSetting('keys', keys)
        }
        setListen(null)
      } else if (e.code === 'Escape') { e.stopPropagation(); onClose() }
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  })

  const pct = (v) => `${Math.round(v * 100)}%`
  return (
    <div className="manual options" role="dialog" aria-modal="true" aria-labelledby="opt-title">
      <h2 id="opt-title">Options</h2>
      <h3>Keys</h3>
      <div className="keys-grid">
        {ACTIONS.map(([a, label, def]) => (
          <div key={a} className="key-row">
            <span>{label}</span>
            <button className={`btn key-btn ${listen === a ? "listening" : ""}`} onClick={() => setListen(a)} aria-label={`${label}: ${keyName(bound(a, def))}. Press to change`}>
              {listen === a ? 'Press a key…' : keyName(bound(a, def))}
            </button>
          </div>
        ))}
      </div>
      <p className="hint">Arrow keys and Space keep working. Two-player keys and gamepads aren't remappable yet.</p>
      <button className="btn btn-quiet" onClick={() => setSetting('keys', {})}>Reset keys</button>

      <h3>Display</h3>
      <label className="opt-row">
        <input type="checkbox" checked={s.cb} onChange={(e) => setSetting('cb', e.target.checked)} />
        Colour-blind-safe player colours (blue vs orange health bars)
      </label>
      <label className="opt-row slider">
        <span>Screen shake</span>
        <input type="range" min="0" max="1" step="0.25" value={s.shake} onChange={(e) => setSetting('shake', +e.target.value)} />
        <output>{pct(s.shake)}</output>
      </label>
      <label className="opt-row slider">
        <span>Effects (particles, flashes)</span>
        <input type="range" min="0" max="1" step="0.25" value={s.fx} onChange={(e) => setSetting('fx', +e.target.value)} />
        <output>{pct(s.fx)}</output>
      </label>
      <div className="manual-foot"><button className="btn btn-primary" onClick={onClose} autoFocus>Done</button></div>
    </div>
  )
}

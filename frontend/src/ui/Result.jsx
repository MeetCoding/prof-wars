import { useEffect, useState } from 'react'
import ProfSprite from './ProfSprite.jsx'
import { clipName } from '../game/clip.js'

// the K.O. clip: share it (phones) or download it
function ClipButton({ clip }) {
  const [blob, setBlob] = useState(null)
  const [url, setUrl] = useState(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    let live = true, u = null
    Promise.resolve(clip).then((b) => { if (live && b && b.size > 20000) { u = URL.createObjectURL(b); setBlob(b); setUrl(u) } })
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [clip])
  if (!blob) return null
  const name = clipName(blob.type)
  const file = new File([blob], name, { type: blob.type })
  const share = async () => {
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Prof Wars K.O.' }); return }
    } catch (e) { if (e.name === 'AbortError') return }
    const a = document.createElement('a')
    a.href = url; a.download = name; a.click()
    setMsg(blob.type.includes('mp4') ? 'Saved. Post it anywhere.' : 'Saved as WebM. WhatsApp needs MP4, so convert it or use Chrome on a phone.')
  }
  return (
    <div className="clip">
      <video src={url} muted autoPlay loop playsInline aria-label="Replay of the final K.O." />
      <button className="btn" onClick={share}>Share the K.O. clip</button>
      {msg && <small>{msg}</small>}
    </div>
  )
}

// one coaching tip from the fight's numbers: the first rule that matches
function tipFor(me, them, won) {
  if (!me) return null
  if (me.hits === 0) return 'Walk in and tap J: the light punch comes out in 4 frames, faster than anything they have.'
  if (them.combo >= 3 && me.parries === 0) return 'They strung combos on you. Tap block just before a heavy lands to parry it and punish.'
  if (them.blocked >= 6 && me.throws === 0) return 'They blocked a lot. J + K throws straight through a block.'
  if (me.combo < 3) return 'Chain light, light, heavy (tap J, tap J, hold K) to turn one hit into three.'
  if (me.specials === 0) return 'Your specials never landed. Fire them from mid-range, or right after a blocked light.'
  if (me.supers === 0) return 'Your 3-bar meter fills as you fight. U + I unleashes the Final Exam.'
  if (!won) return 'Heavies are slow and punishable on block. Mix in lights and throws.'
  return 'Clean work. Try the next difficulty up.'
}

export default function Result({ result, onLobby, onRematch }) {
  const { won, score, side, reason, match } = result
  const mine = score[side], theirs = score[1 - side]
  const grade = won ? (theirs === 0 ? 'A+' : 'A') : mine === 1 ? 'C' : 'F'
  const st = result.stats?.[side], ot = result.stats?.[1 - side]
  const tip = tipFor(st, ot, won)
  const line = result.mode === 'local' ? `${won ? 'Player 1' : 'Player 2'} passes. ${won ? 'Player 2' : 'Player 1'} sits the supplementary.` : won
    ? reason === 'forfeit' ? `${match.opp.name} walked out of the exam hall. You pass.` : `You beat ${match.opp.name}. Distinction.`
    : `${match.opp.name} wins this one. See you in the supplementary.`
  return (
    <main className="page result">
      <div className="report">
        <h1 className="h1">Report card</h1>
        <div className={`grade ${won ? 'pass' : 'fail'}`} aria-label={`Grade ${grade}`}>{grade}</div>
        <p className="verdict">{line}</p>
        <table className="marks">
          <tbody>
            <tr><th scope="row">{match.you.name}</th><td>{match.you.prof.name}</td><td className="num">{mine}</td></tr>
            <tr><th scope="row">{match.opp.name}</th><td>{match.opp.prof.name}</td><td className="num">{theirs}</td></tr>
          </tbody>
        </table>
        {st && (
          <dl className="stats">
            <div><dt>Damage</dt><dd>{Math.round(st.dmg)}</dd></div>
            <div><dt>Hits</dt><dd>{st.hits}</dd></div>
            <div><dt>Best combo</dt><dd>{st.combo}</dd></div>
            <div><dt>Blocked</dt><dd>{st.blocked}</dd></div>
            <div><dt>Parries</dt><dd>{st.parries}</dd></div>
            <div><dt>Throws</dt><dd>{st.throws}</dd></div>
            <div><dt>Specials</dt><dd>{st.specials}</dd></div>
            <div><dt>Supers</dt><dd>{st.supers}</dd></div>
          </dl>
        )}
        {result.fresh?.length > 0 && (
          <p className="tip fresh"><b>Challenge complete:</b> {result.fresh.map((c) => c.text).join(', ')} (+{result.fresh.length * 10} merit points)</p>
        )}
        {tip && <p className="tip"><b>Remark:</b> {tip}</p>}
        {result.clip && <ClipButton clip={result.clip} />}
        <div className="result-actions">
          {onRematch && <button className="btn btn-primary" onClick={onRematch}>Fight another bot</button>}
          <button className={`btn ${onRematch ? '' : 'btn-primary'}`} onClick={onLobby}>Back to the lobby</button>
        </div>
      </div>
      <div className="result-art" aria-hidden="true">
        <ProfSprite prof={match.you.prof} animate anim={won ? 'victory' : 'ko'} size={200} />
      </div>
    </main>
  )
}

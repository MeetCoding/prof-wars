import Silhouette from './Silhouette.jsx'

export default function Result({ result, onLobby, onRematch }) {
  const { won, score, side, reason, match } = result
  const mine = score[side], theirs = score[1 - side]
  const grade = won ? (theirs === 0 ? 'A+' : 'A') : mine === 1 ? 'C' : 'F'
  const line = won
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
        <div className="result-actions">
          {onRematch && <button className="btn btn-primary" onClick={onRematch}>Fight another bot</button>}
          <button className={`btn ${onRematch ? '' : 'btn-primary'}`} onClick={onLobby}>Back to the lobby</button>
        </div>
      </div>
      <div className="result-art" aria-hidden="true">
        <Silhouette prof={match.you.prof} animate anim={won ? 'victory' : 'stun'} size={200} />
      </div>
    </main>
  )
}

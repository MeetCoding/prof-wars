// Semester Mode panels (TASKS.md 8.1): a chalkboard comic panel before each of the 8 fights, after a
// failed one, and on clearing the semester.
const face = (id) => `${import.meta.env.BASE_URL}sprites/portraits/${id}.png`

export const SEMESTER_LEN = 8
// what the board says before each week's fight
const BOARD = [
  'Orientation week. Someone has to test the new student.',
  'Attendance is compulsory. So is losing, apparently.',
  'Mid-sem syllabus: everything, including you.',
  'Surprise quiz. The quiz is a fistfight.',
  'Lab week. Safety goggles optional, dignity required.',
  'Assignment deadline: tonight. Extension: denied.',
  'Pre-final viva. Answer with your fists.',
  'The Director has heard about you. Final exam, Hall 1.',
]

export function semesterLevel(i) { return Math.min(1, 0.25 + i * 0.1) }

export default function Semester({ sem, you, onFight, onQuit }) {
  const { i, order, state } = sem
  const opp = order[Math.min(i, order.length - 1)]
  const boss = i === SEMESTER_LEN - 1
  if (state === 'cleared') {
    return (
      <main className="page semester">
        <div className="chalkboard">
          <small>Semester complete</small>
          <h1>Dean's List</h1>
          <p>You beat the whole faculty and the Director. Your name goes on the Dean's List, and your lobby card gets a gold badge.</p>
          <div className="chalkboard-faces">{order.map((p) => <img key={p.id} src={face(p.id)} alt={p.name} />)}</div>
          <div className="result-actions"><button className="btn btn-primary" autoFocus onClick={onQuit}>Back to the lobby</button></div>
        </div>
      </main>
    )
  }
  return (
    <main className="page semester">
      <div className={`chalkboard ${boss ? 'boss' : ''}`}>
        <small>Week {i + 1} of {SEMESTER_LEN}</small>
        <div className="chalkboard-vs">
          <figure><img src={face(you.prof.id)} alt="" /><figcaption>{you.prof.name}</figcaption></figure>
          <b>vs</b>
          <figure><img src={face(opp.id)} alt="" /><figcaption>{boss ? `Director ${opp.name.replace('Prof. ', '')}` : opp.name}</figcaption></figure>
        </div>
        <p className="chalk">{state === 'failed' ? 'Failed. The supplementary exam is tomorrow. Same opponent.' : BOARD[i]}</p>
        <div className="pips">{Array.from({ length: SEMESTER_LEN }, (_, k) => <i key={k} className={k < i ? 'won' : k === i ? 'now' : ''} />)}</div>
        <div className="result-actions">
          <button className="btn btn-primary" autoFocus onClick={onFight}>{state === 'failed' ? 'Retake the exam' : boss ? 'Face the Director' : 'Start the fight'}</button>
          <button className="btn btn-quiet" onClick={onQuit}>Drop out (back to the lobby)</button>
        </div>
      </div>
    </main>
  )
}

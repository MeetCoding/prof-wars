import { useCallback, useEffect, useRef, useState } from 'react'
import { Net, login, wakeServer } from './net.js'

wakeServer() // start waking the backend the moment the page loads
import { PROF, PROFS } from './profs.js'
import Login from './ui/Login.jsx'
import Select from './ui/Select.jsx'
import Lobby from './ui/Lobby.jsx'
import Fight from './ui/Fight.jsx'
import Result from './ui/Result.jsx'
import Backdrop from './ui/Backdrop.jsx'
import Semester, { SEMESTER_LEN, semesterLevel } from './ui/Semester.jsx'
import { startAudio } from './game/audio.js'
import { startMusic } from './game/music.js'
import { loadout } from './cosmetics.js'
import { recordFight } from './game/events.js'
import { STAGE_ORDER } from './game/constants.js'

// the lobby's stage choice ('random' picks one per fight)
const pickStage = () => { const s = localStorage.getItem('pw.stage') || 'random'; return s === 'random' || !STAGE_ORDER.includes(s) ? STAGE_ORDER[Math.floor(Math.random() * STAGE_ORDER.length)] : s }

export default function App() {
  const [screen, setScreen] = useState('login')
  const [me, setMe] = useState(null) // { name, token }
  const [prof, setProf] = useState(() => localStorage.getItem('pw.prof') || 'akhilesh')
  const [players, setPlayers] = useState([])
  const [invites, setInvites] = useState([])
  const [sent, setSent] = useState(new Set())
  const [chat, setChat] = useState([])
  const [notice, setNotice] = useState(null)
  const [conn, setConn] = useState('connecting')
  const [match, setMatch] = useState(null)
  const [result, setResult] = useState(null)
  const [sem, setSem] = useState(null) // Semester Mode: { i, order, state }
  const [hosting, setHosting] = useState(null) // private room code while waiting for a friend
  const net = useRef(null)
  const screenRef = useRef(screen)
  screenRef.current = screen

  const flash = useCallback((text) => setNotice({ text, key: Math.random() }), [])

  const onLogin = async (name, pin) => {
    const data = await login(name, pin)
    setMe({ name: data.name, token: data.token, profile: data.profile || {} })
    const n = new Net(data.token)
    net.current = n
    n.on((m) => {
      switch (m.t) {
        case '_status': setConn(m.status); break
        case 'welcome': {
          setConn('open'); setChat(m.chat || [])
          const p = localStorage.getItem('pw.prof') || 'akhilesh'
          n.send({ t: 'prof', prof: p })
          n.send({ t: 'look', ...loadout(p) })
          const d = JSON.parse(localStorage.getItem('pw.dept') || '{}')
          if (d.dept) n.send({ t: 'dept', dept: d.dept, batch: d.batch ? +d.batch : null })
          break
        }
        case 'lobby': setPlayers(m.players); break
        case 'rating': {
          // a ranked online result: CGPA moves by about 0.16 per even match
          setMe((v) => ({ ...v, profile: m.profile }))
          const d = (m.change / 100).toFixed(2)
          flash(`CGPA ${Number(m.profile?.cgpa).toFixed(2)} (${m.change >= 0 ? '+' : ''}${d})`)
          break
        }
        case 'invite': setInvites((v) => [...v.filter((i) => i.from !== m.from), { from: m.from, prof: m.prof }]); break
        case 'invite_cancel': setInvites((v) => v.filter((i) => i.from !== m.from)); break
        case 'declined': setSent((s) => { const c = new Set(s); c.delete(m.by.toLowerCase()); return c }); flash(`${m.by} declined your challenge.`); break
        case 'chat': setChat((c) => [...c.slice(-59), m]); break
        case 'error':
          if (m.code === 'auth' || m.code === 'replaced') { flash(m.msg); setScreen('login'); n.close() }
          else flash(m.msg)
          break
        case 'match':
          setInvites([]); setSent(new Set()); setHosting(null)
          // a reconnect mid-fight: the running game resyncs from the 'sync' that follows
          if (m.rejoin && screenRef.current === 'fight') break
          setMatch({ mode: 'online', stage: m.stage, side: m.side, room: m.room, you: { name: m.you.name, prof: PROF[m.you.prof] }, opp: { name: m.opp.name, prof: PROF[m.opp.prof], look: m.opp.look } })
          setScreen('fight')
          break
        case 'room_code': setHosting(m.code); break
        case 'spectate':
          setMatch({ mode: 'spectate', stage: m.stage, side: 0, room: m.room, you: { name: m.a.name, prof: PROF[m.a.prof], look: m.a.look }, opp: { name: m.b.name, prof: PROF[m.b.prof], look: m.b.look } })
          setScreen('fight')
          break
      }
    })
    setScreen(localStorage.getItem('pw.prof') ? 'lobby' : 'select')
  }

  useEffect(() => () => net.current?.close(), [])
  // menu music on every screen but the fight (it has its own theme); waits for the first click or key
  useEffect(() => {
    if (screen === 'fight') return
    startAudio()
    let done = false
    const go = () => { if (!done) { done = true; startMusic('menu') } }
    window.addEventListener('pointerdown', go, { once: true })
    window.addEventListener('keydown', go, { once: true })
    if (screen !== 'login') go()
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go) }
  }, [screen])

  const pickProf = (id) => {
    setProf(id)
    localStorage.setItem('pw.prof', id)
    net.current?.send({ t: 'prof', prof: id })
    net.current?.send({ t: 'look', ...loadout(id) })
  }
  const sendLook = () => net.current?.send({ t: 'look', ...loadout(prof) })

  const practice = (level) => {
    const others = PROFS.filter((p) => p.id !== prof)
    const want = import.meta.env.DEV && new URLSearchParams(location.search).get('opp') // dev: pick the bot's prof
    const opp = others.find((p) => p.id === want) || others[Math.floor(Math.random() * others.length)]
    net.current?.send({ t: 'status', status: 'practice' })
    setMatch({ stage: pickStage(), mode: 'bot', side: 0, level, you: { name: me.name, prof: PROF[prof] }, opp: { name: `Bot (${level < 0.35 ? 'easy' : level > 0.7 ? 'hard' : 'normal'})`, prof: opp } })
    setScreen('fight')
  }

  // other modes from the lobby: local versus, training, Tug of War, Semester
  const startMode = (kind, opt = {}) => {
    const others = PROFS.filter((p) => p.id !== prof)
    const you = { name: me.name, prof: PROF[prof] }
    const rnd = others[Math.floor(Math.random() * others.length)]
    if (kind !== 'local') net.current?.send({ t: 'status', status: 'practice' })
    if (kind === 'local') {
      // free-for-all: players 3 and 4 get random profs (gamepads 3 and 4 if connected, otherwise bots)
      const pool = PROFS.filter((p) => p.id !== prof && p.id !== opt.p2).sort(() => Math.random() - 0.5)
      const extra = Array.from({ length: Math.max(0, (opt.players || 2) - 2) }, (_, k) => ({ name: `Player ${k + 3}`, prof: pool[k] }))
      setMatch({ stage: pickStage(), mode: 'local', side: 0, extra, you: { name: 'Player 1', prof: PROF[prof] }, opp: { name: 'Player 2', prof: PROF[opt.p2] || rnd } })
    }
    else if (kind === 'training') setMatch({ stage: pickStage(), mode: 'bot', side: 0, level: 0.5, training: true, you, opp: { name: 'Training dummy', prof: rnd } })
    else if (kind === 'tug') setMatch({ stage: pickStage(), mode: 'bot', side: 0, level: opt.level ?? 0.5, tug: true, you, opp: { name: 'Bot', prof: rnd } })
    else if (kind === 'semester') {
      const order = [...others].sort(() => Math.random() - 0.5)
      setSem({ i: 0, order, state: 'next' })
      setScreen('semester')
      return
    }
    setScreen('fight')
  }
  const semesterFight = () => {
    const opp = sem.order[sem.i]
    const boss = sem.i === SEMESTER_LEN - 1
    const oppProf = boss ? { ...opp, power: opp.power * 1.2, speed: opp.speed * 1.05 } : opp
    setMatch({
      stage: STAGE_ORDER[sem.i % STAGE_ORDER.length], mode: 'bot', side: 0, level: semesterLevel(sem.i), semester: true,
      you: { name: me.name, prof: PROF[prof] }, opp: { name: boss ? 'The Director' : opp.name, prof: oppProf },
    })
    setScreen('fight')
  }

  // Lectures: the guided tutorial against a scripted bot
  const lectures = () => {
    const others = PROFS.filter((p) => p.id !== prof)
    net.current?.send({ t: 'status', status: 'practice' })
    setMatch({ stage: pickStage(), mode: 'bot', side: 0, level: 0.2, tutorial: true, you: { name: me.name, prof: PROF[prof] }, opp: { name: 'Teaching assistant', prof: others[0] } })
    setScreen('fight')
  }

  const challenge = (name) => {
    net.current.send({ t: 'challenge', to: name })
    setSent((s) => new Set(s).add(name.toLowerCase()))
  }
  const cancelChallenge = (name) => {
    net.current.send({ t: 'challenge_cancel', to: name })
    setSent((s) => { const c = new Set(s); c.delete(name.toLowerCase()); return c })
  }
  const answer = (from, ok) => {
    net.current.send({ t: ok ? 'accept' : 'decline', from })
    setInvites((v) => v.filter((i) => i.from !== from))
  }

  const endFight = (r) => {
    // daily challenges count every real fight (not lectures, training or watching)
    if (match.mode !== 'spectate' && !match.tutorial && !match.training) r = { ...r, fresh: recordFight(r) }
    if (match.mode === 'spectate') {
      flash(`${r.names?.[r.won ? 0 : 1] || 'Someone'} won ${r.score?.join('–') || ''}.`)
      toLobby()
      return
    }
    if (match.semester) {
      const i = r.won ? sem.i + 1 : sem.i
      if (i >= SEMESTER_LEN) { localStorage.setItem('pw.deansList', '1'); setSem({ ...sem, i, state: 'cleared' }) }
      else setSem({ ...sem, i, state: r.won ? 'next' : 'failed' })
      setScreen('semester')
      return
    }
    setResult({ ...r, mode: match.mode, match })
    if (match.mode === 'bot') net.current?.send({ t: 'status', status: 'idle' })
    setScreen('result')
  }

  const toLobby = () => {
    net.current?.send({ t: 'status', status: 'idle' })
    setMatch(null)
    setScreen('lobby')
  }

  return (
    <div className={`app screen-${screen}`}>
      {screen !== 'fight' && <Backdrop />}
      {screen === 'login' && <Login onLogin={onLogin} notice={notice} />}
      {screen === 'semester' && sem && <Semester sem={sem} you={{ name: me?.name, prof: PROF[prof] }} onFight={semesterFight} onQuit={() => { setSem(null); toLobby() }} />}
      {screen === 'select' && <Select prof={prof} onPick={pickProf} onDone={() => setScreen('lobby')} />}
      {screen === 'lobby' && (
        <Lobby
          me={me} prof={PROF[prof]} players={players} invites={invites} sent={sent} chat={chat} conn={conn}
          onChallenge={challenge} onCancel={cancelChallenge} onAnswer={answer}
          onQueue={(on) => net.current.send({ t: on ? 'queue' : 'unqueue' })}
          hosting={hosting}
          onRoom={(kind, code) => net.current.send(kind === 'create' ? { t: 'room_create' } : kind === 'cancel' ? { t: 'room_cancel' } : { t: 'room_join', code })}
          onWatch={(room) => net.current.send({ t: 'spectate', room })}
          onLook={sendLook}
          onDept={(dept, batch) => net.current?.send({ t: 'dept', dept, batch })}
          onPractice={practice} onLectures={lectures} onMode={startMode} onChangeProf={() => setScreen('select')}
          onChat={(text) => net.current.send({ t: 'chat', text })}
        />
      )}
      {screen === 'fight' && match && <Fight match={match} net={net.current} onEnd={endFight} onQuit={toLobby} />}
      {screen === 'result' && result && (
        <Result result={result} onLobby={toLobby} onRematch={result.mode === 'bot' ? () => practice(result.match.level) : null} />
      )}
      {notice && screen !== 'login' && <Toast key={notice.key} text={notice.text} />}
    </div>
  )
}

function Toast({ text }) {
  const [show, setShow] = useState(true)
  useEffect(() => { const t = setTimeout(() => setShow(false), 3800); return () => clearTimeout(t) }, [])
  if (!show) return null
  return <div className="toast" role="status">{text}</div>
}

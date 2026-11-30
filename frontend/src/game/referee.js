import { activeMods } from './events.js'
// Referees own HP, rounds and the timer. LocalReferee mirrors the server's rules for practice
// fights; NetReferee forwards everything to the FastAPI server.
const TO_WIN = 2, MAX_HIT = 40
let ROUND_TIME = 60

export class LocalReferee {
  constructor(emit, opts = {}) {
    this.emit = emit
    this.endless = !!opts.endless // tutorial: no clock, HP refills, no K.O.
    this.tug = opts.tug || null // Tug of War: { progress() -> [p0, p1] }; a K.O. respawns instead of ending the round
    this.n = opts.players || 2 // free-for-all: 3 or 4 fighters, last one standing takes the round
    this.hp = Array(this.n).fill(100)
    this.score = Array(this.n).fill(0)
    this.round = 0
    this.active = false
    this.over = false
    this.timers = []
    this.block = Array(this.n).fill(false)
    this.shield = Array(this.n).fill(false)
    this.parry = Array(this.n).fill(false)
    this.clock = 0
  }
  later(sec, fn) { this.timers.push({ at: this.clock + sec, fn }) }
  start() { if (this.tug) ROUND_TIME = 99; else ROUND_TIME = 60; this.later(0.3, () => this.nextRound()) }
  nextRound() {
    if (this.over) return
    this.round++
    this.hp = Array(this.n).fill(100)
    this.time = ROUND_TIME
    this.emit({ t: 'round_start', round: this.round, hp: this.hp, score: this.score, time: ROUND_TIME, countdown: 3 })
    this.later(3, () => { this.active = true; this.tickAt = this.clock + 1 })
  }
  update(dt, fighters) {
    this.clock += dt
    fighters.forEach((f, i) => { this.block[i] = f.block; this.shield[i] = f.shieldT > 0; this.parry[i] = f.parryT > 0 })
    const due = this.timers.filter((t) => t.at <= this.clock)
    this.timers = this.timers.filter((t) => t.at > this.clock)
    due.forEach((t) => t.fn())
    if (this.active && !this.endless && this.clock >= this.tickAt) {
      this.tickAt += 1
      this.time--
      this.emit({ t: 'tick', time: this.time })
      if (this.time <= 0) {
        const v = this.tug ? this.tug.progress() : this.hp
        const best = Math.max(...v)
        const top = v.map((x, i) => (Math.abs(x - best) < 1e-6 ? i : -1)).filter((i) => i >= 0)
        this.endRound(top.length > 1 ? -1 : top[0], 'time')
      }
    }
  }
  hit({ from, target, dmg, move, special, fx, proj }) {
    if (!this.active) return
    // today's offline event (Exam Week double damage, Viva Voce throws, ...)
    dmg *= activeMods.dmg * (move === 'throw' ? activeMods.throwDmg : 1)
    dmg = Math.max(0, Math.min(dmg, MAX_HIT * activeMods.dmg))
    let blocked = false, parried = false
    const unblockable = !!fx.unblockable
    if (this.shield[target] && !unblockable) { dmg = 0; blocked = true }
    else if (this.parry[target] && target !== from && !unblockable) { dmg = 0; blocked = true; parried = true; fx = {} }
    else if (this.block[target] && target !== from && !unblockable) {
      dmg *= special ? 0.5 : 0.2
      blocked = true
      fx = fx.kb ? { kb: fx.kb * 0.3 } : {}
    }
    this.applyDmg(target, dmg, from, move, fx, proj, blocked, parried)
    if (!blocked && fx.drain > 0) {
      const per = Math.min(fx.drain, 15) / 6
      const round = this.round
      for (let k = 1; k <= 6; k++) this.later(k * 0.5, () => { if (this.active && this.round === round) this.applyDmg(target, per, from, 'drain', {}, null, false) })
    }
  }
  applyDmg(target, dmg, from, move, fx, proj, blocked, parried = false) {
    if (!this.active) return
    this.hp[target] = Math.max(0, Math.round((this.hp[target] - dmg) * 10) / 10)
    if (this.endless && this.hp[target] < 30) this.hp[target] = 100
    this.emit({ t: 'dmg', target, from, hp: [...this.hp], amount: dmg, blocked, parried, move, fx, proj })
    if (this.hp[target] <= 0) {
      if (this.tug) {
        this.hp[target] = 100
        this.emit({ t: 'respawn', target, hp: [...this.hp] })
      } else if (this.n === 2) this.endRound(1 - target, 'ko')
      else {
        // free-for-all: the round ends when one fighter is left standing
        const alive = this.hp.map((h, i) => (h > 0 ? i : -1)).filter((i) => i >= 0)
        if (alive.length <= 1) this.endRound(alive[0] ?? from, 'ko')
      }
    }
  }
  goal(winner) { this.endRound(winner, 'goal') }
  endRound(winner, reason) {
    if (!this.active) return
    this.active = false
    if (winner >= 0) this.score[winner]++
    this.emit({ t: 'round_end', winner, score: [...this.score], reason, hp: [...this.hp] })
    if (Math.max(...this.score) >= TO_WIN) {
      this.later(2.5, () => {
        this.over = true
        this.emit({ t: 'match_end', winner: this.score.indexOf(Math.max(...this.score)), score: this.score, reason: 'ko' })
      })
    } else this.later(3, () => this.nextRound())
  }
  leave() { this.over = true; this.active = false; this.timers = [] }
  sendState() {}
  relay() {}
}

export class NetReferee {
  constructor(net, emit, spectating = false) {
    this.net = net
    this.emit = emit
    this.spectating = spectating
    this.off = net.on((m) => {
      if (['round_start', 'tick', 'dmg', 'round_end', 'match_end', 'opp_st', 'opp_fx', 'opp_left', 'opp_drop', 'opp_back',
        'sync', 'spec_st', 'spec_fx', 'spectators'].includes(m.t)) emit(m)
    })
  }
  start() { if (!this.spectating) this.net.send({ t: 'ready' }) }
  update() {}
  hit({ target, dmg, move, special, fx, proj, mySide }) {
    this.net.send({ t: 'hit', self: target === mySide, dmg: Math.round(dmg * 10) / 10, move, special, fx, proj })
  }
  sendState(snap) { this.net.send(snap) }
  relay(msg) { this.net.send({ t: 'fx', ...msg }) }
  leave() { this.net.send({ t: this.spectating ? 'unspectate' : 'leave' }); this.off() }
  dispose() { this.off() }
}

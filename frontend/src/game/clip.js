// K.O. clips (TASKS.md 8.4). Two MediaRecorders on the game canvas restart every 8 s, offset by 4 s, so at
// any moment one of them holds the last 4 to 8 seconds. grab() stops that one and returns the clip: an
// MP4 where the browser can record it (WhatsApp / Instagram friendly), WebM otherwise. No frame buffers
// are kept in memory.
const SEG = 8000

function pickType() {
  if (typeof MediaRecorder === 'undefined') return null
  for (const t of ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    if (MediaRecorder.isTypeSupported(t)) return t
  }
  return null
}

export class ClipRecorder {
  constructor(canvas) {
    this.type = pickType()
    this.ok = !!(this.type && canvas?.captureStream)
    if (!this.ok) return
    this.stream = canvas.captureStream(30)
    this.slots = [null, null]
    this.timers = []
  }

  startSlot(i) {
    if (!this.ok || this.done) return
    const old = this.slots[i]
    if (old && old.rec.state !== 'inactive') old.rec.stop()
    const rec = new MediaRecorder(this.stream, { mimeType: this.type, videoBitsPerSecond: 2_500_000 })
    const slot = { rec, chunks: [], at: performance.now() }
    rec.ondataavailable = (e) => { if (e.data.size) slot.chunks.push(e.data) }
    rec.start(500)
    this.slots[i] = slot
  }

  start() {
    if (!this.ok) return
    this.startSlot(0)
    this.timers.push(setTimeout(() => this.startSlot(1), SEG / 2))
    this.timers.push(setInterval(() => this.startSlot(0), SEG))
    this.timers.push(setTimeout(() => this.timers.push(setInterval(() => this.startSlot(1), SEG)), SEG / 2))
  }

  // the longest running slot (4 to 8 s of footage) ending now
  grab() {
    if (!this.ok) return Promise.resolve(null)
    const slot = this.slots.filter(Boolean).sort((a, b) => a.at - b.at)[0]
    this.stop(slot)
    if (!slot) return Promise.resolve(null)
    return new Promise((res) => {
      const finish = () => res(slot.chunks.length ? new Blob(slot.chunks, { type: this.type.split(';')[0] }) : null)
      if (slot.rec.state === 'inactive') finish()
      else { slot.rec.onstop = finish; slot.rec.stop() }
      setTimeout(finish, 1500)
    })
  }

  stop(keep = null) {
    this.done = true
    this.timers.forEach((t) => { clearTimeout(t); clearInterval(t) })
    this.timers = []
    for (const s of this.slots) if (s && s !== keep && s.rec.state !== 'inactive') s.rec.stop()
  }
}

export function clipName(type) { return `prof-wars-ko.${type?.includes('mp4') ? 'mp4' : 'webm'}` }

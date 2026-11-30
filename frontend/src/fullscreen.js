// Fights run fullscreen. Browsers only allow fullscreen shortly after a click or key press, so a fight
// started from a button goes fullscreen straight away; one started by the server (quick match, a friend
// joining your room) goes fullscreen on your first click or key press in the fight.
const doc = typeof document !== 'undefined' ? document : null

export const isFullscreen = () => !!(doc?.fullscreenElement || doc?.webkitFullscreenElement)

export async function enterFullscreen() {
  if (!doc || isFullscreen()) return true
  const el = doc.documentElement
  const req = el.requestFullscreen || el.webkitRequestFullscreen
  if (!req) return false // iPhone Safari: no fullscreen API for pages
  try {
    await req.call(el, { navigationUI: 'hide' })
    // phones: hold landscape while fighting, where the browser allows it
    try { await screen.orientation?.lock?.('landscape') } catch { /* not supported */ }
    return true
  } catch {
    return false
  }
}

export function exitFullscreen() {
  if (!doc || !isFullscreen()) return
  try { screen.orientation?.unlock?.() } catch { /* not supported */ }
  const exit = doc.exitFullscreen || doc.webkitExitFullscreen
  try { exit?.call(doc)?.catch?.(() => {}) } catch { /* already out */ }
}

// go fullscreen now, or on the next click / key press if the browser says no; returns a cleanup
export function fullscreenForFight() {
  let armed = false, done = false
  const el = doc?.documentElement
  if (!el || !(el.requestFullscreen || el.webkitRequestFullscreen)) return () => {}
  const retry = () => { disarm(); enterFullscreen() }
  const disarm = () => {
    if (!armed) return
    armed = false
    window.removeEventListener('pointerdown', retry, true)
    window.removeEventListener('keydown', retry, true)
  }
  enterFullscreen().then((ok) => {
    if (done || ok || isFullscreen()) return
    armed = true
    window.addEventListener('pointerdown', retry, true)
    window.addEventListener('keydown', retry, true)
  })
  return () => { done = true; disarm(); exitFullscreen() }
}

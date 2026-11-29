// Pings the Render backend every 10 minutes so the free plan never puts it to sleep
// (it sleeps after 15 idle minutes and then takes ~30-60 s to boot).
export default async () => {
  const url = process.env.API_URL || 'https://prof-wars-api.onrender.com'
  try {
    const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(25000) })
    console.log('keep-awake', r.status)
  } catch (e) {
    console.log('keep-awake failed', e.message)
  }
  return new Response('ok')
}

export const config = { schedule: '*/10 * * * *' }

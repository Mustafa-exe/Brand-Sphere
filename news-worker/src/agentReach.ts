export interface ReachEnv {
  REACH_SERVICE_URL?: string
  REACH_SERVICE_TOKEN?: string
}

export async function agentReach(request: Request, env: ReachEnv): Promise<{ status: number; body: unknown }> {
  const configured = !!(env.REACH_SERVICE_URL && env.REACH_SERVICE_TOKEN)
  if (request.method === 'GET') return { status: 200, body: { configured } }
  if (!configured) return { status: 503, body: { error: 'Public research setup is pending.', code: 'NOT_CONFIGURED' } }
  if (request.method !== 'POST') return { status: 405, body: { error: 'Use POST.' } }
  let url: URL
  try {
    const raw = await request.text()
    if (raw.length > 4096) throw new Error('Too large')
    const body = JSON.parse(raw) as { url?: unknown }
    if (typeof body?.url !== 'string' || body.url.length > 2048) throw new Error('Invalid URL')
    url = new URL(body.url)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash ||
      !['instagram.com', 'www.instagram.com', 'facebook.com', 'www.facebook.com', 'reddit.com', 'www.reddit.com'].includes(url.hostname)) throw new Error('Unsupported URL')
  } catch { return { status: 400, body: { error: 'Provide a public Instagram, Facebook or Reddit URL without query parameters.' } } }
  try {
    const endpoint = new URL('/read', env.REACH_SERVICE_URL)
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) throw new Error('Invalid service configuration')
    const upstream = await fetch(endpoint, {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.REACH_SERVICE_TOKEN}` },
      body: JSON.stringify({ url: url.href }), signal: AbortSignal.timeout(55000),
    })
    const payload = await upstream.json() as { ok?: boolean; items?: unknown[]; error?: { code?: string } }
    if (!upstream.ok || payload.ok !== true) {
      const messages: Record<string, string> = {
        NEED_SETUP: 'This source needs additional setup.', NEED_LOGIN: 'This source requires a platform login.',
        RATE_LIMITED: 'This source is rate limited. No automatic retry was attempted.',
        PLATFORM_BLOCKED: 'This source requires verification. Collection was stopped.',
        BUSY: 'Public research is busy. Try again later.', TIMEOUT: 'Public research timed out.',
        NOT_FOUND: 'This public page was not found.',
      }
      const code = payload.error?.code || 'UPSTREAM_BROKEN'
      return { status: 502, body: { error: messages[code] || 'Public research could not retrieve this source.', code } }
    }
    if (!Array.isArray(payload.items) || payload.items.length > 5) throw new Error('Invalid response')
    return { status: 200, body: { items: payload.items, source: 'Agent Reach public content', fetchedAt: new Date().toISOString() } }
  } catch { return { status: 502, body: { error: 'Public research service could not be reached. Existing results have been kept.' } } }
}

import { createRemoteJWKSet, jwtVerify } from 'jose'
import { discoverBusiness } from './businessDiscovery'
import { agentReach } from './agentReach'

interface Env {
  REACH_SERVICE_URL?: string
  REACH_SERVICE_TOKEN?: string
  FIREBASE_PROJECT_ID: string
  ALLOWED_ORIGINS: string
  META_ACCESS_TOKEN?: string
  META_IG_USER_ID?: string
  META_GRAPH_API_VERSION?: string
  AI_DAILY_LIMIT?: string
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> }
  VISION_LIMITS?: { get: (key: string) => Promise<string | null>; put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void> }
}

interface GdeltArticle {
  title?: string
  url?: string
  domain?: string
  seendate?: string
  language?: string
  sourcecountry?: string
}

interface HackerNewsHit {
  title?: string
  url?: string
  created_at?: string
  created_at_i?: number
  objectID?: string
}

interface MetaMedia {
  id?: string
  caption?: string
  permalink?: string
  timestamp?: string
  like_count?: number
  comments_count?: number
  view_count?: number
  media_url?: string
}

interface MetaPagePost {
  id?: string
  message?: string
  created_time?: string
  permalink_url?: string
  reactions?: { summary?: { total_count?: number } }
  comments?: { summary?: { total_count?: number } }
  full_picture?: string
}

interface MetaGraphResponse {
  error?: { message?: string }
  id?: string
  name?: string
  username?: string
  business_discovery?: {
    name?: string
    username?: string
    media?: { data?: MetaMedia[] }
  }
  data?: MetaPagePost[]
}

interface PublicArticle {
  title: string
  url: string
  domain: string
  publishedAt: string
  language: string
  sourceCountry: string
}

interface PublicSocialPost {
  postId: string
  text: string
  url: string
  publishedAt: string
  likes?: number
  reactions?: number
  comments?: number
  views?: number
}

interface PublicSocialResult {
  platform: 'instagram' | 'facebook'
  source: string
  fetchedAt: string
  accountName?: string
  posts: PublicSocialPost[]
}

interface PublicNewsResult {
  source: string
  fetchedAt: string
  articles: PublicArticle[]
}

const firebaseKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)
const apiUrl = 'https://api.gdeltproject.org/api/v2/doc/doc'
const metaGraphUrl = 'https://graph.facebook.com'
let visionWindow = ''
let visionCalls = 0

async function analyzeVision(request: Request, env: Env, origin: string): Promise<Response> {
  if (!env.AI) return jsonResponse({ error: 'Vision AI is not enabled for this Worker.' }, 503, origin)
  const today = new Date().toISOString().slice(0, 10)
  const limit = Math.max(1, Math.min(10, Number(env.AI_DAILY_LIMIT || 10)))
  const counterKey = `vision:${today}`
  const storedCalls = env.VISION_LIMITS ? Number(await env.VISION_LIMITS.get(counterKey) || 0) : visionCalls
  if (storedCalls >= limit) return jsonResponse({ error: 'Daily vision-analysis limit reached. Try again tomorrow.' }, 429, origin, { 'Retry-After': '86400' })
  let body: { imageUrl?: string; context?: string }
  try { body = await request.json() as { imageUrl?: string; context?: string } } catch { return jsonResponse({ error: 'Send a JSON body with imageUrl.' }, 400, origin) }
  const imageUrl = validHttpsUrl(body.imageUrl)
  if (!imageUrl) return jsonResponse({ error: 'imageUrl must be a valid HTTPS image URL.' }, 400, origin)
  const image = await fetch(imageUrl)
  const type = image.headers.get('content-type') || ''
  const length = Number(image.headers.get('content-length') || 0)
  if (!image.ok || !type.startsWith('image/') || (length && length > 2_000_000)) return jsonResponse({ error: 'Image could not be safely fetched or is larger than 2 MB.' }, 400, origin)
  const bytes = new Uint8Array(await image.arrayBuffer())
  if (bytes.byteLength > 2_000_000) return jsonResponse({ error: 'Image is larger than 2 MB.' }, 400, origin)
  if (env.VISION_LIMITS) await env.VISION_LIMITS.put(counterKey, String(storedCalls + 1), { expirationTtl: 172800 })
  else { if (visionWindow !== today) { visionWindow = today; visionCalls = 0 }; visionCalls += 1 }
  const result = await env.AI.run('@cf/llava-hf/llava-1.5-7b-hf', {
    image: Array.from(bytes),
    prompt: `Analyze this public competitor creative for Brand Sphere. Return concise JSON with: visual_summary, detected_text, composition, palette, hook, CTA, strengths, risks, and original_recommendation. Do not identify private people or infer sensitive traits. ${body.context || ''}`,
  })
  return jsonResponse({ model: '@cf/llava-hf/llava-1.5-7b-hf', analyzedAt: new Date().toISOString(), result }, 200, origin)
}

async function analyzePosts(request: Request, env: Env, origin: string): Promise<Response> {
  if (!env.AI) return jsonResponse({ error: 'Text AI is not enabled for this Worker.' }, 503, origin)
  const today = new Date().toISOString().slice(0, 10)
  const limit = Math.max(1, Math.min(10, Number(env.AI_DAILY_LIMIT || 10)))
  const counterKey = `text:${today}`
  const storedCalls = env.VISION_LIMITS ? Number(await env.VISION_LIMITS.get(counterKey) || 0) : 0
  if (storedCalls >= limit) return jsonResponse({ error: 'Daily AI-analysis limit reached. Try again tomorrow.' }, 429, origin, { 'Retry-After': '86400' })
  let body: { posts?: Array<{ text?: string; platform?: string; likes?: number; reactions?: number; comments?: number; views?: number; url?: string }>; voice?: string }
  try { body = await request.json() as typeof body } catch { return jsonResponse({ error: 'Send a JSON body with posts.' }, 400, origin) }
  const posts = Array.isArray(body.posts) ? body.posts.filter((post) => typeof post.text === 'string' && post.text.trim()).slice(0, 20) : []
  if (!posts.length) return jsonResponse({ error: 'No stored competitor posts are available. Refresh a permitted social profile first.' }, 400, origin)
  const prompt = `You are Brand Sphere's content intelligence analyst. Analyze these public competitor posts. Return JSON with keys summary, winningPatterns, weakPatterns, performanceRanking, recommendedBrief, originalDraft. Do not copy phrases, invent reach/impressions, or infer sensitive traits. Use only visible metrics. Brand voice: ${body.voice || 'evidence-led'}.\nPOSTS:\n${posts.map((post, index) => `${index + 1}. [${post.platform || 'social'}] ${post.text} | likes:${post.likes || post.reactions || 0} comments:${post.comments || 0} views:${post.views || 0} | ${post.url || ''}`).join('\n')}`
  if (env.VISION_LIMITS) await env.VISION_LIMITS.put(counterKey, String(storedCalls + 1), { expirationTtl: 172800 })
  const result = await env.AI.run('@cf/meta/llama-3.2-3b-instruct', { prompt, max_tokens: 1200 })
  return jsonResponse({ analyzedAt: new Date().toISOString(), sampleSize: posts.length, result }, 200, origin)
}

async function generateImagePost(request: Request, env: Env, origin: string): Promise<Response> {
  if (!env.AI) return jsonResponse({ error: 'Image generation is not enabled for this Worker.' }, 503, origin)
  const today = new Date().toISOString().slice(0, 10)
  const limit = Math.max(1, Math.min(10, Number(env.AI_DAILY_LIMIT || 10)))
  const counterKey = `image:${today}`
  const storedCalls = env.VISION_LIMITS ? Number(await env.VISION_LIMITS.get(counterKey) || 0) : 0
  if (storedCalls >= limit) return jsonResponse({ error: 'Daily image-generation limit reached. Try again tomorrow.' }, 429, origin, { 'Retry-After': '86400' })
  let body: { brief?: string; voice?: string }
  try { body = await request.json() as typeof body } catch { return jsonResponse({ error: 'Send a JSON body with a brief.' }, 400, origin) }
  const brief = (body.brief || '').trim().slice(0, 1800)
  if (!brief) return jsonResponse({ error: 'Analyze competitor posts or provide a brief first.' }, 400, origin)
  if (env.VISION_LIMITS) await env.VISION_LIMITS.put(counterKey, String(storedCalls + 1), { expirationTtl: 172800 })
  try {
    const result = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
      prompt: `Create an original square B2B social-media creative for Brand Sphere. Use these evidence-based content patterns as inspiration, but do not copy competitor wording, logos, layouts, or assets. Brand voice: ${body.voice || 'evidence-led'}. Brief: ${brief}. No people, no competitor names, no watermark, no fake metrics, clean navy and cobalt palette, strong visual hierarchy, premium SaaS editorial style.`,
      steps: 4,
    })
    let body: BodyInit | null = null
    const candidate = result && typeof result === 'object' && 'image' in result
      ? (result as { image?: unknown }).image
      : result
    if (candidate instanceof ReadableStream || (candidate && typeof candidate === 'object' && typeof (candidate as { getReader?: unknown }).getReader === 'function') || candidate instanceof Response || candidate instanceof ArrayBuffer || candidate instanceof Blob || ArrayBuffer.isView(candidate)) {
      body = candidate as BodyInit
    } else if (typeof candidate === 'string' && candidate) {
      const encoded = candidate.includes(',') ? candidate.slice(candidate.indexOf(',') + 1) : candidate
      body = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))
    }
    if (!body) throw new Error('Provider returned no image')
    return new Response(body, { status: 200, headers: { 'Content-Type': contentType, 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Workers AI image generation failed', error)
    const safeBrief = brief.replace(/[<>&"']/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[character] || character)).slice(0, 160)
    const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#071f44"/><circle cx="540" cy="450" r="260" fill="none" stroke="#f5a623" stroke-width="6"/><circle cx="540" cy="190" r="22" fill="#11b5d6"/><circle cx="800" cy="450" r="22" fill="#11b5d6"/><circle cx="540" cy="710" r="22" fill="#11b5d6"/><circle cx="280" cy="450" r="22" fill="#f5a623"/><text x="540" y="430" fill="#ffffff" font-family="Arial, sans-serif" font-size="58" font-weight="700" text-anchor="middle">Brand Sphere</text><text x="540" y="505" fill="#b9d7ff" font-family="Arial, sans-serif" font-size="28" text-anchor="middle">Evidence-led market intelligence</text><foreignObject x="120" y="800" width="840" height="150"><div xmlns="http://www.w3.org/1999/xhtml" style="color:#ffffff;font:24px Arial,sans-serif;text-align:center">${safeBrief}</div></foreignObject></svg>`
    return new Response(fallbackSvg, { status: 200, headers: { 'Content-Type': 'image/svg+xml', 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store', 'X-Brand-Sphere-Image-Fallback': 'true' } })
  }
}

function validHttpsUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return null
    return url.toString()
  } catch {
    return null
  }
}

function socialProfileIdentity(profile: string, platform: 'instagram' | 'facebook'): string | null {
  try {
    const url = new URL(profile)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    const hostname = url.hostname.toLowerCase()
    const segments = url.pathname.split('/').filter(Boolean)

    if (platform === 'instagram') {
      if (!['instagram.com', 'www.instagram.com'].includes(hostname) || segments.length !== 1) return null
      return /^[A-Za-z0-9._]{1,30}$/.test(segments[0]) ? segments[0] : null
    }

    if (!['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com'].includes(hostname)) return null
    if (segments[0]?.toLowerCase() === 'profile.php') {
      const id = url.searchParams.get('id')
      return id && /^\d+$/.test(id) ? id : null
    }
    if (segments[0]?.toLowerCase() === 'pages' && segments.length >= 3 && /^\d+$/.test(segments[2])) {
      return segments[2]
    }
    if (!segments[0] || ['groups', 'watch', 'events', 'marketplace'].includes(segments[0].toLowerCase())) return null
    return /^[A-Za-z0-9._-]{1,100}$/.test(segments[0]) ? segments[0] : null
  } catch {
    return null
  }
}

async function fetchMetaJson(url: URL, accessToken: string): Promise<MetaGraphResponse> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20000),
  })
  let payload: MetaGraphResponse
  try {
    payload = await response.json() as MetaGraphResponse
  } catch {
    throw new Error(`Meta returned an unreadable response (${response.status}).`)
  }
  if (!response.ok || payload.error) {
    const message = payload.error?.message?.slice(0, 300)
    throw new Error(message || `Meta Graph API returned ${response.status}.`)
  }
  return payload
}

async function searchInstagram(profile: string, env: Env): Promise<PublicSocialResult> {
  const username = socialProfileIdentity(profile, 'instagram')
  if (!username) throw new Error('Enter a valid Instagram profile URL.')
  if (!env.META_ACCESS_TOKEN || !env.META_IG_USER_ID) {
    throw new Error('Instagram monitoring needs META_ACCESS_TOKEN and META_IG_USER_ID configured on the Worker.')
  }

  const version = env.META_GRAPH_API_VERSION || 'v27.0'
  const url = new URL(`${version}/${encodeURIComponent(env.META_IG_USER_ID)}`, metaGraphUrl)
  url.searchParams.set(
    'fields',
    `business_discovery.username(${username}){name,username,media.limit(25){id,caption,permalink,media_url,timestamp,like_count,comments_count,view_count}}`,
  )
  const payload = await fetchMetaJson(url, env.META_ACCESS_TOKEN)
  const account = payload.business_discovery
  if (!account) throw new Error('Meta did not return this Instagram profile. It may be private or not a Business/Creator account.')

  const posts = (account.media?.data || []).flatMap((media) => {
    const url = validHttpsUrl(media.permalink)
    const publishedAt = media.timestamp ? new Date(media.timestamp) : null
    if (!media.id || !url || !publishedAt || Number.isNaN(publishedAt.getTime())) return []
    return [{
      postId: media.id,
      text: media.caption || '',
      url,
      ...(validHttpsUrl(media.media_url) ? { mediaUrl: validHttpsUrl(media.media_url) } : {}),
      publishedAt: publishedAt.toISOString(),
      ...(Number.isFinite(media.like_count) ? { likes: media.like_count } : {}),
      ...(Number.isFinite(media.comments_count) ? { comments: media.comments_count } : {}),
      ...(Number.isFinite(media.view_count) ? { views: media.view_count } : {}),
    }]
  })

  return {
    platform: 'instagram',
    source: 'Instagram Graph API',
    fetchedAt: new Date().toISOString(),
    accountName: account.name || account.username || username,
    posts,
  }
}

async function searchFacebook(profile: string, env: Env): Promise<PublicSocialResult> {
  const page = socialProfileIdentity(profile, 'facebook')
  if (!page) throw new Error('Enter a valid Facebook Page URL.')
  if (!env.META_ACCESS_TOKEN) {
    throw new Error('Facebook monitoring needs META_ACCESS_TOKEN configured on the Worker.')
  }

  const version = env.META_GRAPH_API_VERSION || 'v27.0'
  const accountUrl = new URL(`${version}/${encodeURIComponent(page)}`, metaGraphUrl)
  accountUrl.searchParams.set('fields', 'id,name')
  const account = await fetchMetaJson(accountUrl, env.META_ACCESS_TOKEN)
  if (!account.id) throw new Error('Meta did not return this Facebook Page.')

  const postsUrl = new URL(`${version}/${encodeURIComponent(account.id)}/feed`, metaGraphUrl)
  postsUrl.searchParams.set('limit', '25')
  postsUrl.searchParams.set('fields', 'id,message,created_time,permalink_url,full_picture,reactions.limit(0).summary(true),comments.limit(0).summary(true)')
  const payload = await fetchMetaJson(postsUrl, env.META_ACCESS_TOKEN)
  const posts = (payload.data || []).flatMap((post) => {
    const url = validHttpsUrl(post.permalink_url)
    const publishedAt = post.created_time ? new Date(post.created_time) : null
    if (!post.id || !url || !publishedAt || Number.isNaN(publishedAt.getTime())) return []
    return [{
      postId: post.id,
      text: post.message || '',
      url,
      ...(validHttpsUrl(post.full_picture) ? { mediaUrl: validHttpsUrl(post.full_picture) } : {}),
      publishedAt: publishedAt.toISOString(),
      ...(Number.isFinite(post.reactions?.summary?.total_count)
        ? { reactions: post.reactions?.summary?.total_count }
        : {}),
      ...(Number.isFinite(post.comments?.summary?.total_count)
        ? { comments: post.comments?.summary?.total_count }
        : {}),
    }]
  })

  return {
    platform: 'facebook',
    source: 'Facebook Graph API',
    fetchedAt: new Date().toISOString(),
    accountName: account.name || page,
    posts,
  }
}

async function fetchPublicSocial(
  request: Request,
  env: Env,
  origin: string,
): Promise<Response> {
  const url = new URL(request.url)
  const platform = url.searchParams.get('platform')
  const profile = url.searchParams.get('profile') || ''
  if (platform !== 'instagram' && platform !== 'facebook') {
    return jsonResponse({ error: 'Choose Instagram or Facebook for API-based social monitoring.' }, 400, origin)
  }
  if (!profile || profile.length > 500) {
    return jsonResponse({ error: 'Provide a valid public social profile URL.' }, 400, origin)
  }

  const cacheKey = new Request(
    `${url.origin}/cache/social?platform=${platform}&profile=${encodeURIComponent(profile)}`,
  )
  const cached = await caches.default.match(cacheKey)
  if (cached) return jsonResponse(await cached.json(), cached.status, origin)

  try {
    const result = platform === 'instagram'
      ? await searchInstagram(profile, env)
      : await searchFacebook(profile, env)
    await caches.default.put(cacheKey, new Response(JSON.stringify(result), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
    }))
    return jsonResponse(result, 200, origin)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The social provider could not be reached.'
    console.error(`Public ${platform} monitoring failed`, message)
    if (platform === 'facebook' && /Page Public (?:Content|Metadata) Access|pages_read_engagement/i.test(message)) {
      return jsonResponse({
        error: 'Meta denied access to this Facebook Page. Reading posts from competitor Pages requires Meta approval for Page Public Content Access.',
      }, 403, origin)
    }
    const status = /needs META_/.test(message) ? 503 : 502
    return jsonResponse({ error: message }, status, origin)
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Access-Control-Expose-Headers': 'Retry-After',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

async function unavailableResponse(cacheKey: Request, origin: string): Promise<Response> {
  const body = { error: 'GDELT is temporarily unavailable and the Hacker News fallback could not be reached. Wait at least 60 seconds before retrying.' }
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=60',
    'Retry-After': '60',
  }
  await caches.default.put(cacheKey, new Response(JSON.stringify(body), { status: 503, headers }))
  return jsonResponse(body, 503, origin, { 'Retry-After': '60' })
}

function preflightResponse(origin: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    },
  })
}

function normalizePublishedAt(value: string | undefined): string | null {
  const match = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/)
  if (!match) return null
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`
}

async function searchHackerNews(query: string, timespan: string): Promise<PublicNewsResult> {
  const fallbackQuery = query
    .replace(/["()]/g, ' ')
    .replace(/\b(?:AND|OR|NOT)\b/gi, ' ')
    .replace(/\b(?:site|domain):[^\s]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const days = Number.parseInt(timespan, 10)
  const earliest = Math.floor(Date.now() / 1000) - days * 24 * 60 * 60
  const search = async (term: string, attribute: 'title' | 'url'): Promise<HackerNewsHit[]> => {
    const url = new URL('https://hn.algolia.com/api/v1/search_by_date')
    url.search = new URLSearchParams({
      query: term,
      tags: 'story',
      hitsPerPage: '100',
      numericFilters: `created_at_i>${earliest}`,
      restrictSearchableAttributes: attribute,
    }).toString()
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
    if (!response.ok) throw new Error(`Hacker News Search returned ${response.status}.`)
    const payload = await response.json() as { hits?: HackerNewsHit[] }
    return payload.hits || []
  }

  const competitorQuery = query.match(/^"([^"]+)"\s+OR\s+domain:([a-z0-9.-]+)$/i)
  let hits: HackerNewsHit[]
  let isCompetitorQuery = false
  let companyName = ''
  let competitorDomain = ''
  if (competitorQuery) {
    isCompetitorQuery = true
    companyName = competitorQuery[1].trim()
    competitorDomain = competitorQuery[2].toLowerCase()
    const [nameHits, domainHits] = await Promise.all([
      companyName.length > 4 ? search(companyName, 'title') : Promise.resolve([]),
      search(competitorDomain, 'url'),
    ])
    hits = [...nameHits, ...domainHits]
  } else {
    const domainQuery = query.match(/^\s*(?:site|domain):([a-z0-9.-]+)\s*$/i)
    if (domainQuery) {
      competitorDomain = domainQuery[1].toLowerCase()
      hits = await search(competitorDomain, 'url')
    } else {
      if (!fallbackQuery) throw new Error('The query has no searchable terms for Hacker News.')
      hits = await search(fallbackQuery, 'title')
    }
  }

  const uniqueHits = new Map<string, HackerNewsHit>()
  for (const hit of hits) {
    const id = hit.objectID || hit.url
    if (id) uniqueHits.set(id, hit)
  }

  const containsExactPhrase = (text: string, phrase: string) => {
    const normalizedText = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
    const normalizedPhrase = phrase.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    return Boolean(normalizedPhrase) && normalizedText.includes(` ${normalizedPhrase} `)
  }
  const articles = Array.from(uniqueHits.values()).flatMap((hit) => {
    const title = hit.title?.trim()
    const storyUrl = hit.url || (hit.objectID ? `https://news.ycombinator.com/item?id=${hit.objectID}` : '')
    if (!title || !storyUrl) return []

    let parsedUrl: URL
    try {
      parsedUrl = new URL(storyUrl)
    } catch {
      return []
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return []
    const exactDomain = competitorDomain &&
      (parsedUrl.hostname.toLowerCase() === competitorDomain ||
        parsedUrl.hostname.toLowerCase().endsWith(`.${competitorDomain}`))
    if (isCompetitorQuery) {
      const exactName = companyName.length > 4 && containsExactPhrase(title, companyName)
      if (!exactDomain && !exactName) return []
    } else if (fallbackQuery && !competitorDomain) {
      const terms = fallbackQuery.toLowerCase().split(/\s+/).filter(Boolean)
      if (!terms.every((term) => containsExactPhrase(title, term))) return []
    } else if (competitorDomain && !exactDomain) {
      return []
    }

    const date = hit.created_at ? new Date(hit.created_at) :
      hit.created_at_i ? new Date(hit.created_at_i * 1000) : null
    if (!date || Number.isNaN(date.getTime())) return []

    return [{
      title,
      url: storyUrl,
      domain: parsedUrl.hostname,
      publishedAt: date.toISOString(),
      language: '',
      sourceCountry: '',
    }]
  })

  return { source: 'Hacker News (Algolia)', fetchedAt: new Date().toISOString(), articles }
}

async function searchGoogleNews(query: string, timespan: string): Promise<PublicNewsResult> {
  const localQuery = query.replace(/\s+OR\s+domain:[^\s]+/i, '').replace(/["()]/g, ' ').replace(/\s+/g, ' ').trim()
  const url = new URL('https://news.google.com/rss/search')
  url.search = new URLSearchParams({ q: localQuery || query, hl: 'en-PK', gl: 'PK', ceid: 'PK:en' }).toString()
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error(`Google News RSS returned ${response.status}.`)
  const xml = await response.text()
  const decode = (value: string) => value.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim()
  const days = Number.parseInt(timespan, 10)
  const earliest = Date.now() - days * 24 * 60 * 60 * 1000
  const allArticles = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g)).flatMap((match) => {
    const item = match[1]
    const title = item.match(/<title>([\s\S]*?)<\/title>/)?.[1]
    const link = item.match(/<link>([\s\S]*?)<\/link>/)?.[1]
    const pubDate = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]
    if (!title || !link || !pubDate) return []
    const published = new Date(decode(pubDate))
    if (Number.isNaN(published.getTime())) return []
    const cleanUrl = decode(link)
    try {
      const parsed = new URL(cleanUrl)
      return [{ title: decode(title), url: cleanUrl, domain: parsed.hostname, publishedAt: published.toISOString(), language: 'en', sourceCountry: 'PK', inWindow: published.getTime() >= earliest }]
    } catch { return [] }
  })
  const inWindow = allArticles.filter((article) => article.inWindow)
  const articles = (inWindow.length ? inWindow : allArticles).map(({ inWindow: _inWindow, ...article }) => article).slice(0, 100)
  return { source: inWindow.length ? 'Google News RSS (Pakistan)' : 'Google News RSS (Pakistan; wider archive)', fetchedAt: new Date().toISOString(), articles }
}

async function fallbackResponse(
  cacheKey: Request,
  origin: string,
  query: string,
  timespan: string,
  primaryError: unknown,
): Promise<Response> {
  try {
    const localNews = await searchGoogleNews(query, timespan)
    const result = localNews.articles.length ? localNews : await searchHackerNews(query, timespan)
    await caches.default.put(cacheKey, new Response(JSON.stringify(result), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=900' },
    }))
    return jsonResponse(result, 200, origin)
  } catch (fallbackError) {
    console.error('Both public news providers failed', { primaryError, fallbackError })
    const result = {
      source: 'Public news providers temporarily unavailable',
      fetchedAt: new Date().toISOString(),
      articles: [],
    }
    await caches.default.put(cacheKey, new Response(JSON.stringify(result), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
    }))
    return jsonResponse(result, 200, origin)
  }
}

async function authenticate(request: Request, projectId: string): Promise<boolean> {
  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer (.+)$/i)?.[1]
  if (!token) return false

  try {
    await jwtVerify(token, firebaseKeys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    })
    return true
  } catch (error) {
    console.warn('Rejected invalid Firebase ID token', error)
    return false
  }
}

function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin')
  if (!origin || !env.ALLOWED_ORIGINS.split(',').map((item) => item.trim()).includes(origin)) {
    return null
  }
  return origin
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestUrl = new URL(request.url)
    if (request.method === 'GET' && requestUrl.pathname === '/' && !request.headers.has('Origin')) {
      return new Response(
        'Brand Sphere public-news relay is running. Open the Brand Sphere app and refresh a tracked query. The /api/news endpoint requires an allowed app origin and Firebase sign-in.',
        { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } },
      )
    }

    const origin = allowedOrigin(request, env)
    if (!origin) return new Response('Origin not allowed', { status: 403 })
    if (request.method === 'OPTIONS') return preflightResponse(origin)
    if (request.method !== 'GET' && request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin)
    if (!await authenticate(request, env.FIREBASE_PROJECT_ID)) {
      return jsonResponse({ error: 'Sign in to use public monitoring.' }, 401, origin)
    }

    if (requestUrl.pathname === '/api/discover-business') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Use GET for business discovery.' }, 405, origin)
      try {
        const business = await discoverBusiness((requestUrl.searchParams.get('domain') || '').toLowerCase())
        const competitors = []
        if (env.AI) {
          if (!env.VISION_LIMITS) return jsonResponse({ error: 'Discovery usage limits are unavailable.' }, 503, origin)
          const key = `discovery:${new Date().toISOString().slice(0, 10)}`
          const used = Number(await env.VISION_LIMITS.get(key) || 0)
          if (used >= 5) return jsonResponse({ error: 'Daily discovery limit reached.' }, 429, origin)
          await env.VISION_LIMITS.put(key, String(used + 1), { expirationTtl: 172800 })
          const suggestion = await env.AI.run('@cf/meta/llama-3.2-3b-instruct', {
            prompt: `Suggest up to 5 competing business website domains for this business. Return ONLY a JSON array of domain strings. Prefer matching geography and services. Return [] if uncertain. Business evidence: ${JSON.stringify(business)}`,
            max_tokens: 200,
          }) as { response?: string }
          const match = suggestion.response?.match(/\[[\s\S]*?\]/)
          const candidates: unknown = match ? JSON.parse(match[0]) : []
          if (Array.isArray(candidates)) {
            for (const domain of [...new Set(candidates)].slice(0, 5)) {
              if (typeof domain !== 'string' || domain === business.domain) continue
              try { competitors.push(await discoverBusiness(domain)) } catch { /* Unreachable suggestions are excluded. */ }
            }
          }
        }
        return jsonResponse({ ...business, competitors }, 200, origin)
      } catch (error) {
        return jsonResponse({ error: error instanceof Error ? error.message : 'Business discovery failed.' }, 502, origin)
      }
    }
    if (requestUrl.pathname === '/api/agent-reach') {
      const result = await agentReach(request, env)
      return jsonResponse(result.body, result.status, origin)
    }
    if (requestUrl.pathname === '/api/social') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405, origin)
      return fetchPublicSocial(request, env, origin)
    }
    if (requestUrl.pathname === '/api/vision') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Use POST for vision analysis.' }, 405, origin)
      return analyzeVision(request, env, origin)
    }
    if (requestUrl.pathname === '/api/analyze-posts') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Use POST for post analysis.' }, 405, origin)
      return analyzePosts(request, env, origin)
    }
    if (requestUrl.pathname === '/api/generate-image') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Use POST for image generation.' }, 405, origin)
      return generateImagePost(request, env, origin)
    }
    if (requestUrl.pathname !== '/api/news') {
      return jsonResponse({ error: 'Endpoint not found.' }, 404, origin)
    }

    const query = requestUrl.searchParams.get('query')?.trim() || ''
    const timespan = requestUrl.searchParams.get('timespan') || '30d'
    if (!query || query.length > 200 || /[\u0000-\u001f]/.test(query)) {
      return jsonResponse({ error: 'Enter a search query of 1–200 characters.' }, 400, origin)
    }
    if (!['7d', '30d', '90d'].includes(timespan)) {
      return jsonResponse({ error: 'Choose a supported news time range.' }, 400, origin)
    }

    const cacheKey = new Request(
        `${new URL(request.url).origin}/cache/news-v5?query=${encodeURIComponent(query)}&timespan=${timespan}`,
    )
    const forceRefresh = requestUrl.searchParams.get('refresh') === '1'
    const cached = forceRefresh ? undefined : await caches.default.match(cacheKey)
    if (cached) {
      const retryAfter = cached.headers.get('Retry-After')
      return jsonResponse(
        await cached.json(),
        cached.status,
        origin,
        retryAfter ? { 'Retry-After': retryAfter } : {},
      )
    }

    const upstreamUrl = new URL(apiUrl)
    upstreamUrl.search = new URLSearchParams({
      query,
      mode: 'ArtList',
      format: 'json',
      maxrecords: '100',
      timespan,
      sort: 'DateDesc',
    }).toString()

    let upstream: Response
    try {
      upstream = await fetch(upstreamUrl, { signal: AbortSignal.timeout(20000) })
    } catch (error) {
      return fallbackResponse(cacheKey, origin, query, timespan, error)
    }
    if (upstream.status === 429 || upstream.status >= 500) {
      return fallbackResponse(cacheKey, origin, query, timespan, `GDELT returned ${upstream.status}.`)
    }
    if (!upstream.ok) {
      console.error('Public news source returned an error', upstream.status)
      return jsonResponse({ error: 'The public news source returned an error. Try again later.' }, 502, origin)
    }

    let responseText: string
    try {
      responseText = await upstream.text()
    } catch (error) {
      return fallbackResponse(cacheKey, origin, query, timespan, error)
    }

    let payload: { articles?: GdeltArticle[] }
    try {
      payload = JSON.parse(responseText) as { articles?: GdeltArticle[] }
    } catch (error) {
      return fallbackResponse(cacheKey, origin, query, timespan, error)
    }
    if (!Array.isArray(payload.articles)) {
      return fallbackResponse(cacheKey, origin, query, timespan, 'GDELT returned an unexpected response shape.')
    }

    const fetchedAt = new Date().toISOString()
    const articles = (payload.articles || []).flatMap((article) => {
      const title = article.title?.trim()
      const url = article.url?.trim()
      const publishedAt = normalizePublishedAt(article.seendate)
      if (!title || !url || !publishedAt) return []
      let parsedUrl: URL
      try {
        parsedUrl = new URL(url)
      } catch {
        return []
      }
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return []
      return [{
        title,
        url,
        domain: article.domain || parsedUrl.hostname,
        publishedAt,
        language: article.language || '',
        sourceCountry: article.sourcecountry || '',
      }]
    })
    let result = { source: 'GDELT DOC 2.0', fetchedAt, articles }
    if (articles.length < 5) {
      try {
        const localNews = await searchGoogleNews(query, timespan)
        const seen = new Set(articles.map((article) => article.url))
        const merged = [...articles, ...localNews.articles.filter((article) => !seen.has(article.url))].slice(0, 100)
        if (merged.length > articles.length) result = { source: articles.length ? 'GDELT DOC 2.0 + Google News RSS (Pakistan)' : localNews.source, fetchedAt, articles: merged }
      } catch (error) { console.warn('Google News RSS enrichment failed', error) }
    }
    await caches.default.put(cacheKey, new Response(JSON.stringify(result), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=900' },
    }))
    return jsonResponse(result, 200, origin)
  },
}

import { arrayRemove, arrayUnion, collection, doc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import type { NewsArticle } from '@/lib/workspaceData'

interface PublicNewsResponse {
  source: string
  fetchedAt: string
  articles: Omit<NewsArticle, 'id' | 'trackedBy'>[]
}

export class PublicNewsError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'PublicNewsError'
  }
}

const workerUrl = import.meta.env.VITE_NEWS_WORKER_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8787' : '')
const workerFallbackUrl = 'https://brand-sphere-news.brand-sphere-news-worker.workers.dev'

export async function searchPublicNews(query: string, timespan = '30d', forceRefresh = false): Promise<PublicNewsResponse> {
  const user = auth.currentUser
  if (!user) throw new Error('Sign in before refreshing public news.')
  if (!workerUrl) {
    throw new Error('Public news refresh is not configured for this deployment.')
  }

  const urls = [workerUrl, workerUrl === workerFallbackUrl ? '' : workerFallbackUrl].filter(Boolean)
  let response: Response | undefined
  let lastError: unknown
  for (const baseUrl of urls) {
    const endpoint = new URL('/api/news', baseUrl)
    endpoint.searchParams.set('query', query)
    endpoint.searchParams.set('timespan', timespan)
    if (forceRefresh) endpoint.searchParams.set('refresh', '1')
    try {
      response = await fetch(endpoint, { headers: { Authorization: `Bearer ${await user.getIdToken()}` } })
      break
    } catch (error) { lastError = error }
  }
  if (!response) throw lastError instanceof Error ? lastError : new Error('The public news relay could not be reached.')
  let result: PublicNewsResponse | { error?: string }
  try {
    result = await response.json() as PublicNewsResponse | { error?: string }
  } catch (error) {
    console.error('Public news relay returned invalid JSON', error)
    throw new PublicNewsError('The public news relay returned an unreadable response.', response.status)
  }
  const retryAfter = Number(response.headers.get('Retry-After'))
  const retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined
  if (!response.ok) {
    throw new PublicNewsError(
      'error' in result && result.error ? result.error : 'Public news could not be refreshed.',
      response.status,
      retryAfterSeconds,
    )
  }
  if (!('articles' in result) || !Array.isArray(result.articles) || !result.fetchedAt) {
    throw new Error('The public news service returned an invalid response.')
  }
  return result
}

async function articleId(url: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function savePublicNews(
  workspaceId: string,
  trackerKey: string,
  source: string,
  articles: PublicNewsResponse['articles'],
): Promise<void> {
  if (!workspaceId) throw new Error('A workspace is required to save news coverage.')
  // Do not erase a previously valid snapshot when every upstream provider is
  // temporarily unavailable. The UI can show the provider error and retry.
  if (!articles.length && /unavailable/i.test(source)) return

  const batchSize = 400
  const ids = await Promise.all(articles.map((article) => articleId(article.url)))
  const currentIds = new Set(ids)
  for (let start = 0; start < articles.length; start += batchSize) {
    const batchArticles = articles.slice(start, start + batchSize)
    const batchIds = ids.slice(start, start + batchSize)
    const batch = writeBatch(db)
    batchArticles.forEach((article, index) => {
      batch.set(doc(collection(db, 'workspaces', workspaceId, 'newsArticles'), batchIds[index]), {
        ...article,
        source,
        trackedBy: arrayUnion(trackerKey),
        lastSeenAt: serverTimestamp(),
      }, { merge: true })
    })
    await batch.commit()
  }

  const newsCollection = collection(db, 'workspaces', workspaceId, 'newsArticles')
  const trackedArticles = await getDocs(query(newsCollection, where('trackedBy', 'array-contains', trackerKey)))
  // A refresh represents the current provider snapshot. Remove records that
  // disappeared from that snapshot, while preserving records shared with
  // another tracker. This prevents old provider results from looking static.
  const staleFallbackArticles = trackedArticles.docs.filter((record) => !currentIds.has(record.id))
  for (let start = 0; start < staleFallbackArticles.length; start += batchSize) {
    const batch = writeBatch(db)
    staleFallbackArticles.slice(start, start + batchSize).forEach((record) => {
      const trackedBy = record.data().trackedBy
      if (Array.isArray(trackedBy) && trackedBy.length === 1) batch.delete(record.ref)
      else batch.update(record.ref, { trackedBy: arrayRemove(trackerKey) })
    })
    await batch.commit()
  }
}

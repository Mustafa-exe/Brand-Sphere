import { collection, doc, getDocs, query, where, writeBatch } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { normalizeSocialProfile, type SocialPlatform } from '@/lib/socialProfiles'
import type { SocialPost } from '@/lib/workspaceData'

interface PublicSocialResponse {
  platform: Exclude<SocialPlatform, 'linkedin'>
  source: string
  fetchedAt: string
  accountName?: string
  posts: Array<Pick<SocialPost, 'postId' | 'text' | 'url' | 'publishedAt' | 'likes' | 'reactions' | 'comments' | 'views' | 'mediaUrl'>>
}

export class PublicSocialError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'PublicSocialError'
  }
}

const workerUrl = import.meta.env.VITE_NEWS_WORKER_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8787' : '')
const workerFallbackUrl = 'https://brand-sphere-news.brand-sphere-news-worker.workers.dev'

async function socialPostId(competitorId: string, platform: string, profileUrl: string, postId: string): Promise<string> {
  const value = `${competitorId}:${platform}:${profileUrl}:${postId}`
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function refreshSocialProfile(
  workspaceId: string,
  competitorId: string,
  platform: Exclude<SocialPlatform, 'linkedin'>,
  profileUrl: string,
): Promise<{ source: string; fetchedAt: string; count: number; accountName?: string }> {
  const user = auth.currentUser
  if (!user) throw new Error('Sign in before refreshing social posts.')
  if (!workspaceId || !competitorId) throw new Error('A workspace and competitor are required.')
  if (!workerUrl) throw new Error('Social monitoring is not configured for this deployment.')

  const normalizedProfile = normalizeSocialProfile(profileUrl, platform)
  if (!normalizedProfile) throw new Error(`Enter a valid ${platform} profile URL.`)

  const urls = [workerUrl, workerUrl === workerFallbackUrl ? '' : workerFallbackUrl].filter(Boolean)
  let response: Response | undefined
  let lastError: unknown
  for (const baseUrl of urls) {
    const endpoint = new URL('/api/social', baseUrl)
    endpoint.searchParams.set('platform', platform)
    endpoint.searchParams.set('profile', normalizedProfile)
    try {
      response = await fetch(endpoint, { headers: { Authorization: `Bearer ${await user.getIdToken()}` } })
      break
    } catch (error) { lastError = error }
  }
  if (!response) throw lastError instanceof Error ? lastError : new Error('The social relay could not be reached.')

  let result: PublicSocialResponse | { error?: string }
  try {
    result = await response.json() as PublicSocialResponse | { error?: string }
  } catch (error) {
    console.error('Social relay returned invalid JSON', error)
    throw new PublicSocialError('The social provider returned an unreadable response.', response.status)
  }
  if (!response.ok) {
    throw new PublicSocialError(
      'error' in result && result.error ? result.error : 'Social posts could not be refreshed.',
      response.status,
    )
  }
  if (
    !('posts' in result) ||
    !Array.isArray(result.posts) ||
    !result.fetchedAt ||
    result.platform !== platform ||
    !result.source
  ) {
    throw new Error('The social service returned an invalid response.')
  }

  const socialCollection = collection(db, 'workspaces', workspaceId, 'socialPosts')
  const existing = await getDocs(query(socialCollection, where('competitorId', '==', competitorId)))
  const priorByPost = new Map(
    existing.docs.map((record) => {
      const post = record.data() as SocialPost
      return [`${post.platform}:${post.profileUrl}:${post.postId}`, post]
    }),
  )

  const batch = writeBatch(db)
  const ids = await Promise.all(result.posts.map((post) =>
    socialPostId(competitorId, platform, normalizedProfile, post.postId)))
  result.posts.forEach((post, index) => {
    const prior = priorByPost.get(`${platform}:${normalizedProfile}:${post.postId}`)
    batch.set(doc(socialCollection, ids[index]), {
      ...post,
      competitorId,
      platform,
      profileUrl: normalizedProfile,
      source: result.source,
      previousLikes: prior?.likes ?? null,
      previousReactions: prior?.reactions ?? null,
      previousComments: prior?.comments ?? null,
      previousViews: prior?.views ?? null,
      previousObservedAt: prior?.observedAt ?? null,
      observedAt: result.fetchedAt,
    })
  })
  if (result.posts.length) await batch.commit()

  return {
    source: result.source,
    fetchedAt: result.fetchedAt,
    count: result.posts.length,
    accountName: result.accountName,
  }
}

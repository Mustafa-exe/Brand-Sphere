import type { SocialProfiles, SocialPlatform } from '@/lib/socialProfiles'

export interface TrackedCompetitor {
  id: string
  name: string
  domain: string
  socialProfiles?: SocialProfiles
  createdAt?: unknown
  lastRefreshedAt?: string
  articleCount?: number
}

export interface SocialPost {
  id: string
  competitorId: string
  platform: Exclude<SocialPlatform, 'linkedin'>
  profileUrl: string
  postId: string
  text: string
  url: string
  mediaUrl?: string
  publishedAt: string
  source: string
  likes?: number | null
  reactions?: number | null
  comments?: number | null
  views?: number | null
  previousLikes?: number | null
  previousReactions?: number | null
  previousComments?: number | null
  previousViews?: number | null
  observedAt: string
  previousObservedAt?: string | null
}

export interface TrackedTrend {
  id: string
  title: string
  query: string
  createdAt?: unknown
  lastRefreshedAt?: string
  articleCount?: number
}

export interface NewsArticle {
  id: string
  title: string
  url: string
  domain: string
  publishedAt: string
  source?: string
  language?: string
  sourceCountry?: string
  trackedBy?: string[]
}

export interface Recommendation {
  id: string
  title: string
  evidence: string
  status: 'Suggested' | 'In progress' | 'Completed' | 'Dismissed'
  createdAt?: unknown
}

export interface Report {
  id: string
  title: string
  category: 'Market' | 'Competitor' | 'Briefing'
  status: 'Draft' | 'Published' | 'Scheduled'
  updatedAt?: string
  summary: string
  bodyMd?: string
}

export interface WorkspaceAlert {
  id: string
  kind: 'Trend' | 'Competitor' | 'Report' | 'System'
  title: string
  body: string
  createdAt?: string
  read: boolean
}

export interface SavedResearch {
  id: string
  title: string
  type: string
  detail: string
  pinned: boolean
  tags: string[]
}

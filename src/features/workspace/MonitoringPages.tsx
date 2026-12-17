import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { Badge, Button, Card, EmptyState, Input, Modal } from '@/components/ui'
import { toast } from '@/components/ui/Toast'
import { useWorkspaceCollection } from '@/hooks/useWorkspaceCollection'
import { db } from '@/lib/firebase'
import { normalizeDomain } from '@/lib/domain'
import { PublicNewsError, savePublicNews, searchPublicNews } from '@/lib/publicNews'
import { refreshSocialProfile } from '@/lib/publicSocial'
import CompetitorResearch from '@/components/layout/CompetitorResearch'
import { saveResearchItem } from '@/lib/research'
import { normalizeSocialProfile, type SocialPlatform, type SocialProfiles } from '@/lib/socialProfiles'
import type { NewsArticle, SavedResearch, SocialPost, TrackedCompetitor, TrackedTrend } from '@/lib/workspaceData'

function Icon({ children, className = '' }: { children: string; className?: string }) {
  return <span className={`material-symbols-outlined ${className}`}>{children}</span>
}

function PageHeading({ eyebrow, title, description, actions }: {
  eyebrow: string
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        <div className="mb-2 flex items-center gap-2 font-mono text-label-sm uppercase tracking-widest text-slate">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" /> {eyebrow}
        </div>
        <h1 className="font-newsreader text-headline-lg tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-body-md leading-relaxed text-slate">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

function CoverageChart({ articles, id }: { articles: NewsArticle[]; id: string }) {
  const points = useMemo(() => {
    const counts = new Map<string, number>()
    for (let offset = 29; offset >= 0; offset -= 1) {
      const date = new Date()
      date.setUTCHours(0, 0, 0, 0)
      date.setUTCDate(date.getUTCDate() - offset)
      counts.set(date.toISOString().slice(0, 10), 0)
    }
    for (const article of articles) {
      const date = article.publishedAt.slice(0, 10)
      if (counts.has(date)) counts.set(date, (counts.get(date) || 0) + 1)
    }
    return Array.from(counts, ([date, count]) => ({ date, count }))
  }, [articles])

  return (
    <div className="h-20 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points}>
          <defs>
            <linearGradient id={`coverage-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#2563EB" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 9 }} tickFormatter={(value: string) => value.slice(5)} />
          <YAxis allowDecimals={false} width={24} tick={{ fontSize: 9 }} />
          <Tooltip />
          <Area type="monotone" dataKey="count" stroke="#2563EB" fill={`url(#coverage-${id})`} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function trackerArticles(articles: NewsArticle[], key: string): NewsArticle[] {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
  return articles
    .filter((article) => article.trackedBy?.includes(key) && new Date(article.publishedAt).getTime() >= cutoff)
    .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt))
}

function formatRefreshTime(value?: string): string {
  if (!value) return 'Not refreshed yet'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Refresh time unavailable' : `Checked ${date.toLocaleString()}`
}

function useNewsCooldown() {
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null)
  const [secondsRemaining, setSecondsRemaining] = useState(0)

  useEffect(() => {
    if (!cooldownUntil) return
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000))
      setSecondsRemaining(remaining)
      if (!remaining) setCooldownUntil(null)
    }
    updateRemaining()
    const timer = window.setInterval(updateRemaining, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownUntil])

  const start = (seconds: number) => {
    const delay = Math.min(Math.max(Math.ceil(seconds), 1), 300)
    setSecondsRemaining(delay)
    setCooldownUntil(Date.now() + delay * 1000)
  }

  return { secondsRemaining, start }
}

async function refreshTracker(
  workspaceId: string,
  trackerKey: string,
  query: string,
): Promise<{ fetchedAt: string; count: number; source: string }> {
  const result = await searchPublicNews(query, '30d', true)
  await savePublicNews(workspaceId, trackerKey, result.source, result.articles)
  return { fetchedAt: result.fetchedAt, count: result.articles.length, source: result.source }
}

async function saveToLibrary(workspaceId: string | undefined, sourceId: string, item: Omit<SavedResearch, 'id' | 'pinned'>) {
  if (!workspaceId) {
    toast.error('Your workspace is not ready yet.')
    return
  }
  try {
    const saved = await saveResearchItem(workspaceId, sourceId, item)
    if (saved) toast.success('Saved to your workspace library.')
    else toast.info('This item is already saved.')
  } catch (error) {
    console.error('Unable to save workspace research', error)
    toast.error('This item could not be saved.')
  }
}

export function TrendsPage() {
  const { items: trends, loading, error, workspaceId } = useWorkspaceCollection<TrackedTrend>('trends')
  const { items: allArticles } = useWorkspaceCollection<NewsArticle>('newsArticles')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [refreshingId, setRefreshingId] = useState<string | null>(null)
  const cooldown = useNewsCooldown()
  const refreshInFlight = useRef(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  const filtered = trends.filter((trend) =>
    `${trend.title} ${trend.query}`.toLowerCase().includes(search.toLowerCase()),
  )
  const withArticles = filtered.map((trend) => ({
    trend,
    articles: trackerArticles(allArticles, `trend:${trend.id}`),
  }))
  const selected = withArticles.filter(({ trend }) => selectedIds.includes(trend.id))
  const matchedArticles = withArticles.reduce((total, item) => total + item.articles.length, 0)

  const createTrend = async (event: FormEvent) => {
    event.preventDefault()
    if (!workspaceId) {
      toast.error('Your workspace is not ready yet.')
      return
    }
    if (!title.trim() || !query.trim()) {
      toast.error('Enter a topic name and a public-news search query.')
      return
    }
    try {
      await addDoc(collection(db, 'workspaces', workspaceId, 'trends'), {
        title: title.trim(),
        query: query.trim(),
        createdAt: serverTimestamp(),
      })
      setTitle('')
      setQuery('')
      setModalOpen(false)
      toast.success('Topic added to your workspace.')
    } catch (saveError) {
      console.error('Unable to add tracked topic', saveError)
      toast.error('The topic could not be saved.')
    }
  }

  const refresh = async (trend: TrackedTrend) => {
    if (!workspaceId || refreshInFlight.current || cooldown.secondsRemaining > 0) return
    refreshInFlight.current = true
    setRefreshingId(trend.id)
    try {
      const result = await refreshTracker(workspaceId, `trend:${trend.id}`, trend.query)
      await updateDoc(doc(db, 'workspaces', workspaceId, 'trends', trend.id), {
        articleCount: result.count,
        lastRefreshedAt: result.fetchedAt,
      })
      try {
        await addDoc(collection(db, 'workspaces', workspaceId, 'alerts'), {
          kind: 'Trend',
          title: `News coverage refreshed for ${trend.title}`,
          body: `${result.count} matching articles were retrieved from ${result.source} for query: ${trend.query}`,
          createdAt: result.fetchedAt,
          read: false,
        })
      } catch (activityError) {
        console.error('Unable to record topic refresh activity', activityError)
        toast.error('Coverage refreshed, but the activity alert could not be saved.')
      }
      toast.success(`${result.count} matching articles retrieved from ${result.source}.`)
    } catch (refreshError) {
      console.error('Unable to refresh tracked topic', refreshError)
      if (refreshError instanceof PublicNewsError && refreshError.retryAfterSeconds) {
        cooldown.start(refreshError.retryAfterSeconds)
      }
      toast.error(refreshError instanceof Error ? refreshError.message : 'Public news could not be refreshed.')
    } finally {
      refreshInFlight.current = false
      setRefreshingId(null)
    }
  }

  const remove = async (trend: TrackedTrend) => {
    if (!workspaceId) return
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'trends', trend.id))
      setSelectedIds((current) => current.filter((id) => id !== trend.id))
      toast.success('Topic removed from tracking.')
    } catch (removeError) {
      console.error('Unable to remove tracked topic', removeError)
      toast.error('The topic could not be removed.')
    }
  }

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      if (current.length === 2) {
        toast.info('Compare up to two topics at a time.')
        return current
      }
      return [...current, id]
    })
  }

  return (
    <div>
      <PageHeading eyebrow="Public news coverage · GDELT + Hacker News fallback" title="Trend Observatory"
        description="Track the volume and sources of public-news coverage for topics you define. Results are refreshed on demand and linked to their original publications."
        actions={<Button onClick={() => setModalOpen(true)}><Icon className="mr-1 text-[18px]">add</Icon>Add topic</Button>}
      />
      <Card className="mb-5 p-3">
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_auto]">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tracked topics..." aria-label="Search trends" />
          <Button variant="secondary" disabled={selectedIds.length !== 2} onClick={() => setCompareOpen(true)}>
            <Icon className="mr-1 text-[18px]">compare_arrows</Icon>Compare selected
          </Button>
        </div>
        <p className="mt-3 border-t border-border pt-3 text-body-sm text-slate">
          Counts reflect matching articles returned by the listed sources, not audience engagement or total market demand. Refreshes are on demand.
        </p>
      </Card>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Tracked topics</p><p className="mt-2 font-mono text-data-metric">{trends.length}</p></Card>
        <Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Retrieved matches</p><p className="mt-2 font-mono text-data-metric">{matchedArticles}</p></Card>
        <Card className="col-span-2 p-4 lg:col-span-1"><p className="font-mono text-label-sm uppercase text-slate">Sources</p><p className="mt-2 text-body-md">GDELT; Hacker News fallback</p></Card>
      </div>
      {error && <Card className="mb-4 border-alert text-body-sm text-alert">Workspace topics could not be loaded. Check your connection and access.</Card>}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div><h2 className="font-newsreader text-headline-sm">Tracked topics</h2><p className="text-body-sm text-slate">{withArticles.length} topics match your search</p></div>
        </div>
        {loading ? <p className="p-5 text-body-sm text-slate">Loading workspace topics…</p> : withArticles.length ? (
          <div className="divide-y divide-border">
            {withArticles.map(({ trend, articles }) => (
              <article key={trend.id} className="grid gap-4 p-4 lg:grid-cols-[auto_minmax(180px,1fr)_minmax(180px,1fr)_auto] lg:items-center">
                <input aria-label={`Select ${trend.title} for comparison`} type="checkbox" checked={selectedIds.includes(trend.id)} onChange={() => toggleSelected(trend.id)} className="h-4 w-4 accent-primary" />
                <div className="min-w-0">
                  <h3 className="font-title-sm">{trend.title}</h3>
                  <p className="mt-1 break-words text-body-sm text-slate">Query: {trend.query}</p>
                  <p className="mt-1 font-mono text-label-sm text-slate">{formatRefreshTime(trend.lastRefreshedAt)}</p>
                </div>
                <div>
                  <div className="flex items-center justify-between"><span className="font-mono text-label-sm uppercase text-slate">Article matches · 30 days</span><strong>{articles.length}</strong></div>
                  <CoverageChart articles={articles} id={`trend-${trend.id}`} />
                </div>
                <div className="flex flex-wrap gap-2 lg:justify-end">
                  <Button size="sm" disabled={refreshingId === trend.id || cooldown.secondsRemaining > 0} onClick={() => refresh(trend)}>
                    {refreshingId === trend.id ? 'Refreshing…' : cooldown.secondsRemaining ? `Retry in ${cooldown.secondsRemaining}s` : 'Refresh'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => saveToLibrary(workspaceId, trend.id, { title: trend.title, type: 'Trend', detail: `Tracked news query: ${trend.query}`, tags: [] })}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(trend)}>Remove</Button>
                </div>
                {articles.length > 0 && <div className="min-w-0 lg:col-span-4">
                  <p className="mb-2 font-mono text-label-sm uppercase text-slate">Recent matching coverage</p>
                  <ul className="space-y-2">{articles.slice(0, 3).map((article) => (
                    <li key={article.id} className="flex flex-wrap items-baseline justify-between gap-2 text-body-sm">
                      <a href={article.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 text-primary hover:underline">{article.title}</a>
                      <span className="font-mono text-label-sm text-slate">{article.domain} · {article.source || 'Public news'} · {new Date(article.publishedAt).toLocaleDateString()}</span>
                    </li>
                  ))}</ul>
                </div>}
              </article>
            ))}
          </div>
        ) : <EmptyState icon="trending_up" title="No topics tracked yet" description="Add a topic and search query to start collecting sourced public-news coverage." />}
      </Card>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Track a public-news topic">
        <form onSubmit={createTrend} className="space-y-4">
          <label className="block text-body-sm font-semibold">Topic name<Input required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1" /></label>
          <label className="block text-body-sm font-semibold">News search query<Input required maxLength={200} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={'"AI governance" OR "AI policy"'} className="mt-1" /></label>
          <p className="text-body-sm text-slate">Queries are sent to the configured public-news source; do not include private or confidential information.</p>
          <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit">Add topic</Button></div>
        </form>
      </Modal>
      <Modal open={compareOpen} onClose={() => setCompareOpen(false)} title="Compare public-news coverage" size="lg">
        <div className="grid gap-4 md:grid-cols-2">
          {selected.map(({ trend, articles }) => (
            <Card key={trend.id}>
              <h3 className="font-newsreader text-headline-sm">{trend.title}</h3>
              <p className="mt-1 break-words text-body-sm text-slate">{trend.query}</p>
              <p className="mt-4 font-mono text-data-metric">{articles.length} matching articles</p>
              <CoverageChart articles={articles} id={`compare-${trend.id}`} />
              <p className="mt-2 text-body-sm text-slate">{formatRefreshTime(trend.lastRefreshedAt)}</p>
            </Card>
          ))}
        </div>
      </Modal>
    </div>
  )
}

export function CompetitorsPage() {
  const { items: competitors, loading, error, workspaceId } = useWorkspaceCollection<TrackedCompetitor>('competitors')
  const { items: allArticles } = useWorkspaceCollection<NewsArticle>('newsArticles')
  const { items: socialPosts } = useWorkspaceCollection<SocialPost>('socialPosts')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [domainInput, setDomainInput] = useState('')
  const [socialInputs, setSocialInputs] = useState<SocialProfiles>({})
  const [refreshingId, setRefreshingId] = useState<string | null>(null)
  const [socialRefreshingId, setSocialRefreshingId] = useState<string | null>(null)
  const cooldown = useNewsCooldown()
  const refreshInFlight = useRef(false)
  const visible = competitors.filter((competitor) =>
    `${competitor.name} ${competitor.domain}`.toLowerCase().includes(search.toLowerCase()),
  ).map((competitor) => ({
    competitor,
    articles: trackerArticles(allArticles, `competitor:${competitor.id}`),
    socialPosts: socialPosts
      .filter((post) => post.competitorId === competitor.id && post.profileUrl === competitor.socialProfiles?.[post.platform])
      .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt)),
  }))
  const totalArticles = visible.reduce((total, item) => total + item.articles.length, 0)
  const uniqueSources = new Set(visible.flatMap(({ articles }) => articles.map((article) => article.domain))).size

  const openAddCompetitor = () => {
    setEditingId(null)
    setName('')
    setDomainInput('')
    setSocialInputs({})
    setModalOpen(true)
  }

  const editCompetitor = (competitor: TrackedCompetitor) => {
    setEditingId(competitor.id)
    setName(competitor.name)
    setDomainInput(competitor.domain)
    setSocialInputs(competitor.socialProfiles || {})
    setModalOpen(true)
  }

  const saveCompetitor = async (event: FormEvent) => {
    event.preventDefault()
    if (!workspaceId) {
      toast.error('Your workspace is not ready yet.')
      return
    }
    const domain = normalizeDomain(domainInput)
    if (!name.trim() || name.trim().length > 120 || !domain) {
      toast.error('Enter a company name and a valid website domain.')
      return
    }
    if (competitors.some((competitor) => competitor.id !== editingId && competitor.domain === domain)) {
      toast.info('That domain is already in your tracking list.')
      return
    }
    const socialProfiles: SocialProfiles = {}
    for (const platform of ['instagram', 'facebook', 'linkedin'] as const) {
      const value = socialInputs[platform]?.trim()
      if (!value) continue
      const normalized = normalizeSocialProfile(value, platform)
      if (!normalized) {
        toast.error(`Enter a valid ${platform} profile URL.`)
        return
      }
      socialProfiles[platform] = normalized
    }
    try {
      if (editingId) {
        await updateDoc(doc(db, 'workspaces', workspaceId, 'competitors', editingId), {
          name: name.trim(),
          domain,
          socialProfiles,
        })
        toast.success('Competitor profiles updated.')
      } else {
        await addDoc(collection(db, 'workspaces', workspaceId, 'competitors'), {
          name: name.trim(),
          domain,
          ...(Object.keys(socialProfiles).length ? { socialProfiles } : {}),
          createdAt: serverTimestamp(),
        })
        toast.success('Competitor added. Refresh it to retrieve public coverage.')
      }
      setName('')
      setDomainInput('')
      setSocialInputs({})
      setEditingId(null)
      setModalOpen(false)
    } catch (saveError) {
      console.error('Unable to save competitor tracking details', saveError)
      toast.error('The competitor could not be saved.')
    }
  }

  const refresh = async (competitor: TrackedCompetitor) => {
    if (!workspaceId || refreshInFlight.current || cooldown.secondsRemaining > 0) return
    refreshInFlight.current = true
    setRefreshingId(competitor.id)
    try {
      const escapedName = competitor.name.replace(/["\\]/g, ' ')
      const result = await refreshTracker(
        workspaceId,
        `competitor:${competitor.id}`,
        `"${escapedName}" OR domain:${competitor.domain}`,
      )
      await updateDoc(doc(db, 'workspaces', workspaceId, 'competitors', competitor.id), {
        articleCount: result.count,
        lastRefreshedAt: result.fetchedAt,
      })
      try {
        await addDoc(collection(db, 'workspaces', workspaceId, 'alerts'), {
          kind: 'Competitor',
          title: `News coverage refreshed for ${competitor.name}`,
          body: `${result.count} matching articles were retrieved from ${result.source} for ${competitor.domain}.`,
          createdAt: result.fetchedAt,
          read: false,
        })
      } catch (activityError) {
        console.error('Unable to record competitor refresh activity', activityError)
        toast.error('Coverage refreshed, but the activity alert could not be saved.')
      }
      toast.success(`${result.count} matching articles retrieved from ${result.source} for ${competitor.name}.`)
    } catch (refreshError) {
      console.error('Unable to refresh competitor coverage', refreshError)
      if (refreshError instanceof PublicNewsError && refreshError.retryAfterSeconds) {
        cooldown.start(refreshError.retryAfterSeconds)
      }
      toast.error(refreshError instanceof Error ? refreshError.message : 'Public news could not be refreshed.')
    } finally {
      refreshInFlight.current = false
      setRefreshingId(null)
    }
  }

  const refreshSocial = async (competitor: TrackedCompetitor) => {
    if (!workspaceId || socialRefreshingId) return
    const targets = (['instagram', 'facebook'] as const).flatMap((platform) => {
      const profile = competitor.socialProfiles?.[platform]
      return profile ? [{ platform, profile }] : []
    })
    if (!targets.length) {
      toast.info(competitor.socialProfiles?.linkedin
        ? 'LinkedIn profile saved. LinkedIn restricts post access to organizations your account manages.'
        : 'Add an Instagram or Facebook profile URL to refresh public social posts.')
      return
    }

    setSocialRefreshingId(competitor.id)
    const completed: string[] = []
    const failures: string[] = []
    try {
      for (const target of targets) {
        try {
          const result = await refreshSocialProfile(
            workspaceId,
            competitor.id,
            target.platform,
            target.profile,
          )
          completed.push(`${target.platform}: ${result.count} posts via ${result.source}`)
        } catch (refreshError) {
          console.error(`Unable to refresh ${target.platform} posts for ${competitor.name}`, refreshError)
          failures.push(`${target.platform}: ${refreshError instanceof Error ? refreshError.message : 'Refresh failed.'}`)
        }
      }
      if (completed.length) toast.success(completed.join(' · '))
      if (failures.length) toast.error(failures.join(' · '))
    } finally {
      setSocialRefreshingId(null)
    }
  }

  const remove = async (competitor: TrackedCompetitor) => {
    if (!workspaceId) return
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'competitors', competitor.id))
      toast.success('Competitor removed from tracking.')
    } catch (removeError) {
      console.error('Unable to remove tracked competitor', removeError)
      toast.error('The competitor could not be removed.')
    }
  }

  return (
    <div>
      <PageHeading eyebrow="Public competitor monitoring" title="Competitive Landscape"
        description="Track sourced news and, where official platform access allows, public social posts and visible engagement."
        actions={<Button onClick={openAddCompetitor}><Icon className="mr-1 text-[18px]">add</Icon>Track competitor</Button>}
      />
      <Card className="mb-5 p-3">
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tracked companies..." aria-label="Search competitors" />
        <p className="mt-3 border-t border-border pt-3 text-body-sm text-slate">
          These counts are public-news matches, not social posts, reach, engagement, or every mention on the web. Hacker News fallback results must match a story title or the exact competitor domain.
        </p>
      </Card>
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-3">
        <Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Tracked competitors</p><p className="mt-2 font-mono text-data-metric">{competitors.length}</p></Card>
        <Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Retrieved articles</p><p className="mt-2 font-mono text-data-metric">{totalArticles}</p></Card>
        <Card className="col-span-2 p-4 xl:col-span-1"><p className="font-mono text-label-sm uppercase text-slate">Distinct publishers</p><p className="mt-2 font-mono text-data-metric">{uniqueSources}</p></Card>
      </div>
      <CompetitorResearch competitors={competitors} />
      {error && <Card className="mb-4 border-alert text-body-sm text-alert">Workspace competitors could not be loaded. Check your connection and access.</Card>}
      <div className="grid min-w-0 grid-cols-1 gap-5">
        <Card className="overflow-hidden p-0">
          <div className="border-b border-border px-4 py-3"><h2 className="font-newsreader text-headline-sm">Tracked competitors</h2><p className="text-body-sm text-slate">Coverage uses name and domain searches in the last 30 days.</p></div>
          {loading ? <p className="p-5 text-body-sm text-slate">Loading workspace competitors…</p> : visible.length ? (
            <div className="divide-y divide-border">
              {visible.map(({ competitor, articles, socialPosts: competitorPosts }) => (
                <article key={competitor.id} className="grid gap-4 p-4 lg:grid-cols-[minmax(150px,1fr)_minmax(180px,1.3fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <h3 className="font-title-sm">{competitor.name}</h3>
                    <a className="break-all text-body-sm text-primary hover:underline" href={`https://${competitor.domain}`} target="_blank" rel="noreferrer">{competitor.domain}</a>
                    <p className="mt-1 font-mono text-label-sm text-slate">{formatRefreshTime(competitor.lastRefreshedAt)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(['linkedin', 'instagram', 'facebook'] as const).map((platform) => {
                        const profile = competitor.socialProfiles?.[platform]
                        return profile ? <a key={platform} href={profile} target="_blank" rel="noreferrer" className="rounded-full border border-border px-2 py-1 text-label-sm capitalize text-primary hover:bg-[#F0F3FF]">{platform}</a> : null
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between"><span className="font-mono text-label-sm uppercase text-slate">Articles · 30 days</span><strong>{articles.length}</strong></div>
                    <CoverageChart articles={articles} id={`competitor-${competitor.id}`} />
                  </div>
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    <Button size="sm" disabled={refreshingId === competitor.id || cooldown.secondsRemaining > 0} onClick={() => refresh(competitor)}>
                      {refreshingId === competitor.id ? 'Refreshing…' : cooldown.secondsRemaining ? `Retry in ${cooldown.secondsRemaining}s` : 'Refresh news'}
                    </Button>
                    <Button size="sm" variant="secondary" disabled={socialRefreshingId === competitor.id} onClick={() => refreshSocial(competitor)}>
                      {socialRefreshingId === competitor.id ? 'Checking socials…' : 'Refresh social'}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => editCompetitor(competitor)}>Edit profiles</Button>
                    <Button size="sm" variant="secondary" onClick={() => saveToLibrary(workspaceId, competitor.id, { title: competitor.name, type: 'Competitor', detail: `Tracked public-news coverage for ${competitor.domain}.`, tags: [competitor.domain] })}>Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(competitor)}>Remove</Button>
                  </div>
                  {competitorPosts.length > 0 && <div className="min-w-0 lg:col-span-3">
                    <p className="mb-1 font-mono text-label-sm uppercase text-slate">Public social posts · visible counts only</p>
                    <p className="mb-3 text-body-sm text-slate">Counts are snapshots from refresh time, not reach, impressions, or private analytics. LinkedIn posts require access to a page your account manages.</p>
                    <ul className="space-y-3">{competitorPosts.slice(0, 10).map((post) => (
                      <li key={post.id} className="rounded-card border border-border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-label-sm uppercase text-slate">{post.platform} · {post.source}</span>
                          <span className="font-mono text-label-sm text-slate">Observed {new Date(post.observedAt).toLocaleString()}</span>
                        </div>
                        <a href={post.url} target="_blank" rel="noreferrer" className="mt-2 block break-words text-body-sm text-primary hover:underline">
                          {post.text || 'Open public post'}
                        </a>
                        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-label-sm text-slate">
                          {typeof post.likes === 'number' && <span>Likes {post.likes.toLocaleString()}{typeof post.previousLikes === 'number' ? ` (${post.likes - post.previousLikes >= 0 ? '+' : ''}${(post.likes - post.previousLikes).toLocaleString()} since last check)` : ''}</span>}
                          {typeof post.reactions === 'number' && <span>Reactions {post.reactions.toLocaleString()}{typeof post.previousReactions === 'number' ? ` (${post.reactions - post.previousReactions >= 0 ? '+' : ''}${(post.reactions - post.previousReactions).toLocaleString()} since last check)` : ''}</span>}
                          {typeof post.comments === 'number' && <span>Comments {post.comments.toLocaleString()}{typeof post.previousComments === 'number' ? ` (${post.comments - post.previousComments >= 0 ? '+' : ''}${(post.comments - post.previousComments).toLocaleString()} since last check)` : ''}</span>}
                          {typeof post.views === 'number' && <span>Views {post.views.toLocaleString()}{typeof post.previousViews === 'number' ? ` (${post.views - post.previousViews >= 0 ? '+' : ''}${(post.views - post.previousViews).toLocaleString()} since last check)` : ''}</span>}
                        </p>
                      </li>
                    ))}</ul>
                  </div>}
                  {articles.length > 0 && <div className="min-w-0 lg:col-span-3">
                    <p className="mb-2 font-mono text-label-sm uppercase text-slate">Recent coverage</p>
                    <ul className="space-y-2">{articles.slice(0, 5).map((article) => (
                      <li key={article.id} className="flex flex-wrap items-baseline justify-between gap-2 text-body-sm">
                        <a href={article.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 text-primary hover:underline">{article.title}</a>
                        <span className="font-mono text-label-sm text-slate">{article.domain} · {article.source || 'Public news'} · {new Date(article.publishedAt).toLocaleDateString()}</span>
                      </li>
                    ))}</ul>
                  </div>}
                </article>
              ))}
            </div>
          ) : <EmptyState icon="radar" title="No competitors tracked yet" description="Add a company and refresh it to retrieve actual public-news coverage." />}
        </Card>
        <Card>
          <p className="font-mono text-label-sm uppercase text-slate">Coverage share</p>
          <h2 className="mt-1 font-newsreader text-headline-sm">Retrieved articles by competitor</h2>
          <p className="mt-1 text-body-sm text-slate">Share of articles returned for the currently tracked companies; this is not market share.</p>
          <div className="mt-4 space-y-3">
            {visible.map(({ competitor, articles }) => {
              const share = totalArticles ? Math.round((articles.length / totalArticles) * 100) : 0
              return <div key={competitor.id}>
                <div className="mb-1 flex justify-between text-body-sm"><span>{competitor.name}</span><span className="font-mono">{share}% · {articles.length}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F0F3FF]"><div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} /></div>
              </div>
            })}
            {!visible.length && <p className="text-body-sm text-slate">Add and refresh competitors to calculate coverage distribution.</p>}
          </div>
        </Card>
      </div>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit competitor profiles' : 'Track a competitor'}>
        <form className="space-y-4" onSubmit={saveCompetitor}>
          <label className="block text-body-sm font-semibold">Company name<Input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-1" /></label>
          <label className="block text-body-sm font-semibold">Website domain<Input required value={domainInput} onChange={(event) => setDomainInput(event.target.value)} placeholder="example.com or https://example.com" className="mt-1" /></label>
          {(['linkedin', 'instagram', 'facebook'] as const).map((platform: SocialPlatform) => (
            <label key={platform} className="block text-body-sm font-semibold capitalize">{platform} profile URL
              <Input value={socialInputs[platform] || ''} onChange={(event) => setSocialInputs((current) => ({ ...current, [platform]: event.target.value }))} placeholder={`https://${platform}.com/company`} className="mt-1 font-normal" />
            </label>
          ))}
          <p className="text-body-sm text-slate">Instagram and Facebook require approved Meta API access configured on the Worker. LinkedIn competitor post metrics are unavailable unless your account manages that page. Counts never include private reach or impressions.</p>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit">{editingId ? 'Save changes' : 'Add competitor'}</Button></div>
        </form>
      </Modal>
    </div>
  )
}

export function ContentPage() {
  const { items: articles, loading, error, workspaceId } = useWorkspaceCollection<NewsArticle>('newsArticles')
  const { items: competitors } = useWorkspaceCollection<TrackedCompetitor>('competitors')
  const { items: trends } = useWorkspaceCollection<TrackedTrend>('trends')
  const [sourceFilter, setSourceFilter] = useState('All sources')
  const [trackedFilter, setTrackedFilter] = useState('All tracked items')
  const [search, setSearch] = useState('')
  const [visibleArticleLimit, setVisibleArticleLimit] = useState(10)

  const trackedOptions = [
    ...competitors.map((item) => ({ key: `competitor:${item.id}`, label: item.name })),
    ...trends.map((item) => ({ key: `trend:${item.id}`, label: item.title })),
  ]
  const sourceOptions = Array.from(new Set(articles.map((article) => article.domain))).sort()
  const filtered = articles.filter((article) =>
    (sourceFilter === 'All sources' || article.domain === sourceFilter) &&
    (trackedFilter === 'All tracked items' || article.trackedBy?.includes(trackedFilter)) &&
    `${article.title} ${article.domain}`.toLowerCase().includes(search.toLowerCase()),
  ).sort((left, right) => right.publishedAt.localeCompare(left.publishedAt))

  useEffect(() => {
    setVisibleArticleLimit(10)
  }, [sourceFilter, trackedFilter, search])

  const publishers = useMemo(() => {
    const counts = new Map<string, number>()
    for (const article of filtered) counts.set(article.domain, (counts.get(article.domain) || 0) + 1)
    return Array.from(counts, ([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count).slice(0, 8)
  }, [filtered])
  const frequentTerms = useMemo(() => {
    const ignored = new Set(['about', 'after', 'against', 'among', 'because', 'before', 'could', 'first', 'from', 'have', 'into', 'more', 'over', 'said', 'their', 'there', 'these', 'they', 'this', 'through', 'under', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your', 'news', 'report'])
    const counts = new Map<string, number>()
    for (const article of filtered) {
      const words = article.title.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || []
      for (const word of new Set(words)) {
        if (!ignored.has(word)) counts.set(word, (counts.get(word) || 0) + 1)
      }
    }
    return Array.from(counts, ([term, count]) => ({ term, count })).sort((a, b) => b.count - a.count).slice(0, 8)
  }, [filtered])

  return (
    <div>
      <PageHeading eyebrow="Sourced public-news coverage" title="Content Intelligence"
        description="Analyze actual headlines and publishers returned for your tracked companies and topics. This feed does not include social engagement or private analytics."
        actions={<Button variant="secondary" disabled={!filtered.length} onClick={() => {
          const rows = [['Headline', 'Publisher', 'Source', 'Published', 'URL'], ...filtered.map((article) => [article.title, article.domain, article.source || '', article.publishedAt, article.url])]
          const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n')
          const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
          const link = document.createElement('a')
          link.href = url
          link.download = 'public-news-coverage.csv'
          link.click()
          URL.revokeObjectURL(url)
        }}><Icon className="mr-1 text-[18px]">download</Icon>Export articles</Button>}
      />
      <Card className="mb-5 grid gap-3 p-3 md:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_minmax(180px,1fr)]">
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search headlines and publishers..." aria-label="Search content" />
        <select aria-label="Filter publisher" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} className="h-9 min-w-0 rounded-control border border-border-light bg-white px-3 text-body-sm">
          <option>All sources</option>{sourceOptions.map((source) => <option key={source}>{source}</option>)}
        </select>
        <select aria-label="Filter tracked item" value={trackedFilter} onChange={(event) => setTrackedFilter(event.target.value)} className="h-9 min-w-0 rounded-control border border-border-light bg-white px-3 text-body-sm">
          <option>All tracked items</option>{trackedOptions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
      </Card>
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-3">
        <Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Retrieved articles</p><p className="mt-2 font-mono text-data-metric">{filtered.length}</p></Card>
        <Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Publishers</p><p className="mt-2 font-mono text-data-metric">{publishers.length}</p></Card>
        <Card className="col-span-2 p-4 xl:col-span-1"><p className="font-mono text-label-sm uppercase text-slate">Tracked items</p><p className="mt-2 font-mono text-data-metric">{trackedOptions.length}</p></Card>
      </div>
      {error && <Card className="mb-4 border-alert text-body-sm text-alert">Workspace articles could not be loaded. Check your connection and access.</Card>}
      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">
        <Card>
          <p className="font-mono text-label-sm uppercase text-slate">Publisher distribution</p>
          <h2 className="mt-1 font-newsreader text-headline-sm">Sources in retrieved coverage</h2>
          <div className="mt-4 space-y-3">
            {publishers.map(({ domain, count }) => {
              const share = filtered.length ? Math.round((count / filtered.length) * 100) : 0
              return <div key={domain}>
                <div className="mb-1 flex justify-between gap-2 text-body-sm"><span className="truncate">{domain}</span><span className="font-mono">{count} · {share}%</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F0F3FF]"><div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} /></div>
              </div>
            })}
            {!publishers.length && <p className="text-body-sm text-slate">Refresh a tracked topic or competitor to collect sourced articles.</p>}
          </div>
        </Card>
        <Card>
          <p className="font-mono text-label-sm uppercase text-slate">Headline terms</p>
          <h2 className="mt-1 font-newsreader text-headline-sm">Frequently occurring words</h2>
          <p className="mt-1 text-body-sm text-slate">Counts are derived from retrieved headlines; they are not sentiment or engagement scores.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {frequentTerms.map(({ term, count }) => <Badge key={term} variant="primary">{term} · {count}</Badge>)}
            {!frequentTerms.length && <p className="text-body-sm text-slate">No headline terms to analyze yet.</p>}
          </div>
        </Card>
      </div>
      <Card className="mt-5 overflow-hidden p-0">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-newsreader text-headline-sm">Sourced publication stream</h2>
          <p className="text-body-sm text-slate">{loading ? 'Loading workspace articles…' : `${filtered.length} stored articles match these filters`}</p>
        </div>
        {filtered.length ? <>
          <div className="divide-y divide-border">
          {filtered.slice(0, visibleArticleLimit).map((article) => <article key={article.id} className="grid gap-2 p-4 md:grid-cols-[minmax(180px,1fr)_160px_130px_auto] md:items-center">
            <div className="min-w-0"><a href={article.url} target="_blank" rel="noreferrer" className="font-title-sm text-primary hover:underline">{article.title}</a><p className="break-all text-body-sm text-slate">{article.url}</p></div>
            <span className="text-body-sm text-slate">{article.domain}<span className="block text-label-sm text-slate">{article.source || 'Public news'}</span></span>
            <time className="font-mono text-label-sm text-slate" dateTime={article.publishedAt}>{new Date(article.publishedAt).toLocaleString()}</time>
            <Button size="sm" variant="secondary" onClick={() => saveToLibrary(workspaceId, article.id, { title: article.title, type: 'Article', detail: `${article.domain} · ${article.source || 'Public news'} · ${article.publishedAt}\n${article.url}`, tags: [article.domain] })}>Save</Button>
          </article>)}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
            <p className="text-label-sm text-slate">Showing {Math.min(visibleArticleLimit, filtered.length)} of {filtered.length} articles</p>
            <div className="flex gap-2">
              {visibleArticleLimit > 10 && <Button size="sm" variant="secondary" onClick={() => setVisibleArticleLimit(10)}>Collapse</Button>}
              {visibleArticleLimit < filtered.length && <Button size="sm" variant="secondary" onClick={() => setVisibleArticleLimit((current) => Math.min(current + 10, filtered.length))}>Show 10 more</Button>}
            </div>
          </div>
        </> : <EmptyState icon="article" title="No public-news articles yet" description="Add tracked competitors or topics, then refresh them to populate this source-linked analysis." />}
      </Card>
      <p className="mt-3 text-label-sm text-slate">Each result retains its provider, publisher link, and timestamp. Hacker News fallback results are community story submissions, not broad news-index coverage.</p>
    </div>
  )
}

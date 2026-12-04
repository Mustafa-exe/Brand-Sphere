import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, EmptyState } from '@/components/ui'
import { useWorkspaceCollection } from '@/hooks/useWorkspaceCollection'
import { useUIStore } from '@/store/ui'
import type { NewsArticle, TrackedCompetitor, TrackedTrend, WorkspaceAlert } from '@/lib/workspaceData'

export default function OverviewPage() {
  const { dateRange, setDateRange } = useUIStore()
  const { items: trends } = useWorkspaceCollection<TrackedTrend>('trends')
  const { items: competitors } = useWorkspaceCollection<TrackedCompetitor>('competitors')
  const { items: articles } = useWorkspaceCollection<NewsArticle>('newsArticles')
  const { items: alerts } = useWorkspaceCollection<WorkspaceAlert>('alerts')
  const days = Number.parseInt(dateRange, 10)
  const unreadAlerts = alerts.filter((alert) => !alert.read)
  const recentTrends = [...trends].sort((a, b) => (b.articleCount || 0) - (a.articleCount || 0)).slice(0, 3)
  const recentAlerts = [...alerts].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 3)

  const chartData = useMemo(() => {
    const counts = new Map<string, number>()
    for (let offset = days - 1; offset >= 0; offset -= 1) {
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
  }, [articles, days])

  const metrics = [
    ['Tracked topics', trends.length],
    ['Tracked competitors', competitors.length],
    ['Retrieved news articles', articles.length],
    ['Unread workspace alerts', unreadAlerts.length],
  ]

  return (
    <div className="flex w-full flex-col">
      <section className="flex flex-col gap-2 pb-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-label-sm font-semibold uppercase tracking-widest text-primary">Intelligence Dispatch</span>
              <span className="text-outline">·</span>
              <span className="font-mono text-label-sm text-slate">Workspace data</span>
            </div>
            <h1 className="font-newsreader text-headline-lg tracking-tight text-ink">Your market, at a glance.</h1>
          </div>
          <Badge className="self-start" variant="primary">Sourced public coverage</Badge>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-slate">
          <div className="flex items-center gap-3 text-body-sm">
            <span className="font-semibold text-ink">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
            <span className="text-outline">·</span>
            <span className="font-mono text-label-sm">Counts update when tracked queries are refreshed.</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-control border border-border-light bg-white px-3 py-2 text-body-sm">
            <span className="font-mono text-label-sm uppercase text-slate">Window:</span>
            {(['7D', '30D', '90D'] as const).map((range) => (
              <button key={range} onClick={() => setDateRange(range)} className={`rounded px-2 py-1 font-mono text-label-sm ${dateRange === range ? 'bg-primary text-white' : 'text-slate hover:text-primary'}`}>{range}</button>
            ))}
          </div>
        </div>
      </section>

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="font-mono text-label-sm uppercase text-slate">{label}</p>
            <p className="mt-2 font-mono text-data-metric text-ink">{value}</p>
          </Card>
        ))}
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <Card className="p-5">
            <div className="mb-5">
              <h2 className="font-newsreader text-headline-sm text-ink">Retrieved public-news coverage</h2>
              <p className="text-body-sm text-slate">Stored article results by publication date; this is not total market volume.</p>
            </div>
            <div className="h-64 w-full rounded-lg border border-border bg-white p-3">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
                  <defs><linearGradient id="workspaceNewsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563EB" stopOpacity={0.12} /><stop offset="100%" stopColor="#2563EB" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#4B5563' }} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4B5563' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#2563EB" strokeWidth={1.5} fill="url(#workspaceNewsFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {!articles.length && <p className="mt-3 text-body-sm text-slate">No articles stored yet. Refresh a tracked topic or competitor to populate this chart.</p>}
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div><p className="font-mono text-label-sm uppercase text-slate">Saved search definitions</p><h2 className="font-newsreader text-headline-sm text-ink">Tracked topics</h2></div>
              <Link to="/trends" className="text-body-sm font-semibold text-primary">Manage topics</Link>
            </div>
            {recentTrends.length ? <div className="space-y-2">
              {recentTrends.map((topic) => (
                <article key={topic.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="min-w-0"><h3 className="truncate font-title-sm">{topic.title}</h3><p className="break-words text-body-sm text-slate">{topic.query}</p></div>
                  <div className="flex items-center gap-3"><span className="font-mono text-label-sm">{topic.articleCount || 0} matches</span><Link to="/trends" state={{ search: topic.title }} className="text-body-sm font-semibold text-primary">Open</Link></div>
                </article>
              ))}
            </div> : <EmptyState icon="trending_up" title="No topics tracked" description="Add a news query in Trend Observatory to start collecting coverage." />}
          </Card>
        </div>

        <aside className="flex flex-col gap-6 lg:col-span-4">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-2"><h3 className="font-inter text-title-md text-ink">Recent activity</h3><Badge>{unreadAlerts.length} unread</Badge></div>
            {recentAlerts.length ? <div className="space-y-3">
              {recentAlerts.map((alert) => <Link key={alert.id} to="/notifications" className="block rounded p-2 hover:bg-background">
                <p className="text-body-sm font-medium text-ink">{alert.title}</p>
                <p className="mt-1 text-label-sm text-slate">{alert.createdAt ? new Date(alert.createdAt).toLocaleString() : 'Workspace activity'}</p>
              </Link>)}
            </div> : <EmptyState icon="notifications_off" title="No activity yet" description="New public-news refreshes will appear here." />}
            <Link to="/notifications" className="mt-3 flex h-9 w-full items-center justify-center rounded-control text-body-sm font-semibold text-slate hover:bg-background">View all activity</Link>
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 font-inter text-title-md text-ink">Quick actions</h3>
            <div className="space-y-2">
              {[
                { label: 'Track competitor', path: '/competitors', state: { openTrack: true } },
                { label: 'Add trend query', path: '/trends' },
                { label: 'Review article insights', path: '/content' },
              ].map((action) => <Link key={action.label} to={action.path} state={action.state} className="block rounded-lg p-3 text-body-md text-ink hover:bg-background">{action.label}</Link>)}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  )
}

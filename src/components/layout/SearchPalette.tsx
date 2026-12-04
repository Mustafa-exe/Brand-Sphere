import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUIStore } from '@/store/ui'
import { useWorkspaceCollection } from '@/hooks/useWorkspaceCollection'
import type { Report, TrackedCompetitor, TrackedTrend } from '@/lib/workspaceData'

type SearchResult = { title: string; detail: string; path: string; icon: string; state?: Record<string, string> }

const pages: SearchResult[] = [
  { title: 'Overview', detail: 'Workspace dashboard', path: '/', icon: 'dashboard' },
  { title: 'Trend Observatory', detail: 'Explore market signals', path: '/trends', icon: 'trending_up' },
  { title: 'Competitive Landscape', detail: 'Monitor competitor activity', path: '/competitors', icon: 'radar' },
  { title: 'Content Intelligence', detail: 'Analyze content performance', path: '/content', icon: 'article' },
  { title: 'AI Studio', detail: 'Create evidence-led drafts', path: '/studio', icon: 'auto_awesome' },
  { title: 'Growth Opportunities', detail: 'Prioritized recommendations', path: '/recommendations', icon: 'lightbulb' },
  { title: 'Reports & Analysis', detail: 'Build executive reports', path: '/reports', icon: 'summarize' },
  { title: 'Research Library', detail: 'Saved research and collections', path: '/saved', icon: 'bookmark' },
  { title: 'Activity & Alerts', detail: 'Workspace notifications', path: '/notifications', icon: 'notifications' },
  { title: 'Business Profile', detail: 'Company context and voice', path: '/profile', icon: 'domain' },
  { title: 'Settings', detail: 'Workspace preferences', path: '/settings', icon: 'settings' },
]

export default function SearchPalette() {
  const { searchOpen, setSearchOpen } = useUIStore()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { items: trends } = useWorkspaceCollection<TrackedTrend>('trends')
  const { items: competitors } = useWorkspaceCollection<TrackedCompetitor>('competitors')
  const { items: reports } = useWorkspaceCollection<Report>('reports')
  const results = useMemo(() => {
    const records: SearchResult[] = [
      ...pages,
      ...trends.map((trend) => ({ title: trend.title, detail: `Tracked topic · ${trend.query}`, path: '/trends', icon: 'trending_up', state: { search: trend.title } })),
      ...competitors.map((competitor) => ({ title: competitor.name, detail: `Tracked competitor · ${competitor.domain}`, path: '/competitors', icon: 'radar', state: { search: competitor.name } })),
      ...reports.map((report) => ({ title: report.title, detail: `Workspace report · ${report.category}`, path: '/reports', icon: 'summarize', state: { reportId: report.id } })),
    ]
    const term = query.trim().toLowerCase()
    return (term ? records.filter((item) => `${item.title} ${item.detail}`.toLowerCase().includes(term)) : pages).slice(0, 9)
  }, [competitors, query, reports, trends])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      } else if (event.key === 'Escape') {
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setSearchOpen])

  useEffect(() => {
    if (searchOpen) {
      setQuery('')
      setActiveIndex(0)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [searchOpen])

  if (!searchOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/30 px-4 pt-[12vh]" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setSearchOpen(false)
    }}>
      <section role="dialog" aria-modal="true" aria-label="Search workspace" className="w-full max-w-2xl overflow-hidden rounded-card border border-border bg-white shadow-editorial">
        <div className="flex items-center gap-3 border-b border-border px-4">
          <span className="material-symbols-outlined text-slate">search</span>
          <input ref={inputRef} value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0) }} onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActiveIndex((index) => Math.min(index + 1, results.length - 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActiveIndex((index) => Math.max(index - 1, 0))
            } else if (event.key === 'Enter' && results[activeIndex]) {
              setSearchOpen(false)
              navigate(results[activeIndex].path, { state: results[activeIndex].state })
            }
          }} placeholder="Search pages, market signals, competitors, reports..." className="h-14 min-w-0 flex-1 bg-transparent text-body-md outline-none" />
          <kbd className="rounded border border-border bg-background px-1.5 py-1 font-mono text-label-sm text-slate">ESC</kbd>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          <p className="px-3 py-2 font-mono text-label-sm uppercase tracking-wider text-slate">{query ? 'Search results' : 'Go to'}</p>
          {results.map((item, index) => (
            <button key={`${item.path}-${item.title}`} onMouseEnter={() => setActiveIndex(index)} onClick={() => { setSearchOpen(false); navigate(item.path, { state: item.state }) }} className={`flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left ${index === activeIndex ? 'bg-background' : 'hover:bg-background'}`}>
              <span className="material-symbols-outlined text-[19px] text-primary">{item.icon}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-body-sm font-semibold text-ink">{item.title}</span><span className="block truncate text-label-sm text-slate">{item.detail}</span></span>
              <span className="material-symbols-outlined text-[17px] text-slate">arrow_forward</span>
            </button>
          ))}
          {!results.length && <p className="px-3 py-8 text-center text-body-sm text-slate">No matching intelligence found.</p>}
        </div>
        <div className="flex justify-between border-t border-border bg-background px-4 py-2 font-mono text-label-sm text-slate"><span>Navigate workspace</span><span>↑ ↓ &nbsp; Enter to open</span></div>
      </section>
    </div>
  )
}

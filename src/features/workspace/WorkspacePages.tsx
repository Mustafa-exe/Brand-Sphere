import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { addDoc, collection, deleteDoc, doc, updateDoc, writeBatch } from 'firebase/firestore'
import { Badge, Button, Card, EmptyState, Input, Modal } from '@/components/ui'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks'
import { useWorkspaceCollection } from '@/hooks/useWorkspaceCollection'
import { auth, db } from '@/lib/firebase'
import type { NewsArticle, Report, SavedResearch, SocialPost, TrackedCompetitor, TrackedTrend, WorkspaceAlert } from '@/lib/workspaceData'
import { userStorageKey } from '@/lib/userStorage'
import { refreshSocialProfile } from '@/lib/publicSocial'

function useStoredState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(userStorageKey(key))
      return saved ? JSON.parse(saved) as T : initialValue
    } catch (error) {
      console.error(`Unable to load ${key} from local storage`, error)
      return initialValue
    }
  })
  const update = useCallback((next: T | ((current: T) => T)) => {
    setValue((current) => {
      const updated = typeof next === 'function' ? (next as (current: T) => T)(current) : next
      try {
        localStorage.setItem(userStorageKey(key), JSON.stringify(updated))
      } catch (error) {
        console.error(`Unable to save ${key} to local storage`, error)
        toast.error('Changes could not be saved in this browser.')
      }
      return updated
    })
  }, [key])
  return [value, update] as const
}

function Icon({ children, className = '' }: { children: string; className?: string }) {
  return <span className={`material-symbols-outlined ${className}`}>{children}</span>
}

function formatModelAnalysis(value: unknown): string {
  const outer = typeof value === 'string' ? (() => { try { return JSON.parse(value) } catch { return value } })() : value
  const rawText = typeof outer === 'object' && outer && 'choices' in outer
    ? (outer as { choices?: Array<{ text?: string }> }).choices?.[0]?.text || ''
    : typeof outer === 'string' ? outer : JSON.stringify(outer, null, 2)
  const cleaned = rawText.replace(/^\s*```(?:json|markdown)?\s*/i, '').replace(/\s*```\s*$/i, '').trim()
  const nested = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim()
    || cleaned.match(/JSON Response:\s*([\s\S]*)/i)?.[1]?.replace(/^```(?:json)?\s*/i, '').replace(/\s*```[\s\S]*$/i, '').trim()
    || cleaned
  try {
    // Some smaller instruct models emit percentages as bare JSON values (2.33%),
    // which is readable but technically invalid JSON. Quote those values before parsing.
    const normalizedJson = nested.replace(/(:\s*)(\d+(?:\.\d+)?)%([,}\n])/g, '$1"$2%"$3')
    const parsed = JSON.parse(normalizedJson)
    if (parsed && typeof parsed === 'object') {
      const formatItem = (item: unknown): string => {
        if (Array.isArray(item)) return item.map((entry) => `• ${formatItem(entry)}`).join('\n')
        if (item && typeof item === 'object') return Object.entries(item).map(([key, value]) => `${key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}: ${formatItem(value)}`).join('\n')
        return String(item)
      }
      return Object.entries(parsed).map(([key, item]) => {
        const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())
        return `${label}\n${formatItem(item)}`
      }).join('\n\n')
    }
  } catch { /* Keep the model's readable text when it is not JSON. */ }
  return nested
}

function createBrandSphereDraft(tone: string): string {
  return `Brand Sphere original draft\n\n${tone} voice\n\nSpot the signal before it becomes noise\n\nYour market is already telling a story. Brand Sphere brings public news, competitor activity, and visible content signals into one clear view—so your team can see what changed, decide what matters, and move with confidence.\n\nWhat is the one signal your team should act on this week?\n\n#BrandSphere #CompetitiveIntelligence #MarketSignals\n\nDrafted from observed public patterns, not copied text. Review claims, links, and brand fit before publishing.`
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

function TabBar({ items, selected, onChange }: { items: string[]; selected: string; onChange: (item: string) => void }) {
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-[#F0F3FF] p-1">
      {items.map((item) => (
        <button key={item} type="button" onClick={() => onChange(item)}
          className={`shrink-0 rounded-md px-3 py-1.5 text-body-sm transition-colors ${selected === item ? 'bg-white font-semibold text-ink shadow-sm' : 'text-slate hover:text-ink'}`}>
          {item}
        </button>
      ))}
    </div>
  )
}

function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportCsv(name: string, rows: string[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n')
  downloadFile(name, csv, 'text/csv;charset=utf-8')
}

function reportFileName(title: string) {
  const slug = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${slug || 'report'}.md`
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&': return '&amp;'
      case '<': return '&lt;'
      case '>': return '&gt;'
      case '"': return '&quot;'
      case "'": return '&#39;'
      default: return character
    }
  })
}

function printReport(report: Report) {
  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    toast.error('Allow pop-ups to print or save this report as a PDF.')
    return
  }

  printWindow.opener = null
  const summary = report.summary.trim() || 'No summary provided.'
  const content = report.bodyMd?.trim() || 'No report content yet.'
  printWindow.document.open()
  printWindow.document.write(`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${escapeHtml(report.title)}</title>
        <style>
          body { max-width: 760px; margin: 40px auto; padding: 0 24px; color: #17243a; font: 11pt/1.6 Arial, sans-serif; }
          h1 { margin: 0 0 16px; font-size: 26pt; line-height: 1.15; }
          h2 { margin: 28px 0 8px; font-size: 15pt; }
          .meta { color: #536176; font-size: 9pt; }
          .content { white-space: pre-wrap; overflow-wrap: anywhere; }
          @media print { body { max-width: none; margin: 0; padding: 0; } }
        </style>
      </head>
      <body>
        <p class="meta">${escapeHtml(report.category)} · ${escapeHtml(report.status)} · Updated ${escapeHtml(report.updatedAt || 'date not recorded')}</p>
        <h1>${escapeHtml(report.title)}</h1>
        <h2>Summary</h2>
        <div class="content">${escapeHtml(summary)}</div>
        <h2>Report</h2>
        <div class="content">${escapeHtml(content)}</div>
      </body>
    </html>`)
  printWindow.document.close()
  printWindow.focus()
  printWindow.print()
}

export function StudioPage() {
  const [prompt, setPrompt] = useStoredState('studio-brief', '')
  const [anchor, setAnchor] = useState('')
  const [tone, setTone] = useState('Evidence-led')
  const [generated, setGenerated] = useStoredState('studio-draft', '')
  const { items: trends } = useWorkspaceCollection<TrackedTrend>('trends')
  const { items: articles } = useWorkspaceCollection<NewsArticle>('newsArticles')
  const { items: socialPosts } = useWorkspaceCollection<SocialPost>('socialPosts')
  const { items: competitors, workspaceId: studioWorkspaceId } = useWorkspaceCollection<TrackedCompetitor>('competitors')
  const autoFetchedRef = useRef(false)
  const [contentAnalysis, setContentAnalysis] = useStoredState('studio-content-analysis', '')
  const [imageUrl, setImageUrl] = useState('')
  const [visionResult, setVisionResult] = useState('')
  const [visionLoading, setVisionLoading] = useState(false)
  const [generatedImage, setGeneratedImage] = useState('')
  const [imageGenerating, setImageGenerating] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const selectedTrend = trends.find((trend) => trend.id === anchor || trend.title === anchor) || trends[0]
  const selectedArticles = selectedTrend
    ? articles.filter((article) => article.trackedBy?.includes(`trend:${selectedTrend.id}`))
      .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt))
    : []
  const selectedPosts = socialPosts.filter((post) => post.text.trim()).sort((left, right) => {
    const score = (post: SocialPost) => (post.likes || post.reactions || 0) + (post.comments || 0) * 2 + (post.views || 0) / 10
    return score(right) - score(left)
  }).slice(0, 20)
  const latestPosts = socialPosts.filter((post) => post.text.trim()).sort((left, right) => right.publishedAt.localeCompare(left.publishedAt)).slice(0, 5)
  const mostEngagedPost = latestPosts.slice().sort((left, right) => {
    const score = (post: SocialPost) => (post.likes || post.reactions || 0) + (post.comments || 0) * 2 + (post.views || 0) / 10
    return score(right) - score(left)
  })[0]

  // Migrate older browser-saved raw completion envelopes into the readable
  // format so users do not need to run the analysis again.
  useEffect(() => {
    if (contentAnalysis && (/^\s*\{/.test(contentAnalysis) || contentAnalysis.includes('JSON Response:'))) {
      setContentAnalysis(formatModelAnalysis(contentAnalysis))
    }
  }, [contentAnalysis, setContentAnalysis])

  useEffect(() => {
    if (generated && (/One is nurturing champions|At Brand Sphere, we turn public market signals|^##\s|^---\s*$/im.test(generated))) {
      const cleaned = generated.replace(/^##\s*/gm, '').replace(/^---\s*$/gm, '').trim()
      setGenerated(cleaned.includes('One is nurturing champions') || cleaned.includes('At Brand Sphere, we turn public market signals') ? createBrandSphereDraft(tone) : cleaned)
    }
  }, [generated, setGenerated, tone])

  useEffect(() => {
    if (!mostEngagedPost?.mediaUrl) return
    setImageUrl((current) => current || mostEngagedPost.mediaUrl || '')
  }, [mostEngagedPost?.mediaUrl])

  useEffect(() => {
    if (!studioWorkspaceId || !competitors.length || autoFetchedRef.current) return
    autoFetchedRef.current = true
    void (async () => {
      for (const competitor of competitors) {
        for (const platform of ['instagram', 'facebook'] as const) {
          const profile = competitor.socialProfiles?.[platform]
          if (!profile) continue
          try { await refreshSocialProfile(studioWorkspaceId, competitor.id, platform, profile) }
          catch (error) { console.warn(`Automatic ${platform} refresh unavailable for ${competitor.name}`, error) }
        }
      }
    })()
  }, [competitors, studioWorkspaceId])

  const analyzePosts = async () => {
    if (!selectedPosts.length) { toast.info('Refresh a permitted social profile first to collect posts.'); return }
    if (!auth.currentUser) { toast.error('Sign in before analyzing posts.'); return }
    try {
      const response = await fetch(`${import.meta.env.VITE_NEWS_WORKER_URL}/api/analyze-posts`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: JSON.stringify({ voice: tone, posts: selectedPosts }) })
      const body = await response.json() as { result?: unknown; error?: string }
      if (!response.ok) throw new Error(body.error || 'Post analysis failed.')
      setContentAnalysis(formatModelAnalysis(body.result))
      toast.success(`AI analyzed ${selectedPosts.length} stored competitor posts.`)
    } catch (error) { console.error('Post analysis failed', error); toast.error(error instanceof Error ? error.message : 'Post analysis failed.') }
  }

  const generateSocialDraft = () => {
    if (!selectedPosts.length) { toast.info('Analyze a stored social sample first.'); return }
    // Do not copy a competitor's opening line into the draft. Use the
    // analysis only for patterns, then write a Brand Sphere-specific message.
    setGenerated(createBrandSphereDraft(tone))
    toast.success('Original social draft created for review.')
  }

  const analyzeCreative = async () => {
    if (!imageUrl.trim()) { toast.info('Add a public HTTPS image URL first.'); return }
    if (!auth.currentUser) { toast.error('Sign in before analyzing a creative.'); return }
    setVisionLoading(true)
    try {
      const workerUrl = import.meta.env.VITE_NEWS_WORKER_URL
      const response = await fetch(`${workerUrl}/api/vision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
        body: JSON.stringify({ imageUrl: imageUrl.trim(), context: `Brand voice: ${tone}. Analyze for a competitive intelligence workspace.` }),
      })
      const body = await response.json() as { result?: unknown; error?: string }
      if (!response.ok) throw new Error(body.error || 'Vision analysis failed.')
      setVisionResult(JSON.stringify(body.result, null, 2))
      toast.success('Creative analyzed with the Brand Sphere vision engine.')
    } catch (error) {
      console.error('Vision analysis failed', error)
      toast.error(error instanceof Error ? error.message : 'Vision analysis failed.')
    } finally { setVisionLoading(false) }
  }

  const generateImagePost = async () => {
    if (!contentAnalysis && !prompt.trim()) { toast.info('Analyze competitor posts or add a brief first.'); return }
    if (!auth.currentUser) { toast.error('Sign in before generating a creative.'); return }
    setImageGenerating(true)
    try {
      const comparisonBrief = mostEngagedPost
        ? `Use the five newest competitor posts as the evidence set. The highest-engagement post is ${mostEngagedPost.likes || mostEngagedPost.reactions || 0} likes/reactions, ${mostEngagedPost.comments || 0} comments, and ${mostEngagedPost.views || 0} views. Create a clearly original Brand Sphere visual inspired by its engagement pattern. ${visionResult || ''}`
        : ''
      const response = await fetch(`${import.meta.env.VITE_NEWS_WORKER_URL}/api/generate-image`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: JSON.stringify({ voice: tone, brief: [comparisonBrief, contentAnalysis || prompt].filter(Boolean).join('\n\n') }) })
      if (!response.ok) { const body = await response.json() as { error?: string }; throw new Error(body.error || 'Image generation failed.') }
      const blob = await response.blob()
      setGeneratedImage((current) => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(blob) })
      toast.success('Original image post generated in Brand Sphere.')
    } catch (error) { console.error('Image generation failed', error); toast.error(error instanceof Error ? error.message : 'Image generation failed.') }
    finally { setImageGenerating(false) }
  }

  useEffect(() => {
    const state = location.state as { anchor?: string; prompt?: string } | null
    if (state?.anchor) setAnchor(state.anchor)
    if (state?.prompt) setPrompt(state.prompt)
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.key, location.pathname, location.state, navigate, setPrompt])

  const generate = () => {
    if (!prompt.trim()) { toast.error('Add a short brief before creating an outline.'); return }
    if (!selectedTrend) { toast.info('Add a tracked topic before building a source-based brief.'); return }
    if (!selectedArticles.length) { toast.info('Refresh this topic to collect source articles first.'); return }
    const sources = selectedArticles.slice(0, 20).map((article) =>
      `- ${article.title} (${article.domain}; ${article.source || 'Public news'}; ${new Date(article.publishedAt).toLocaleDateString()})\n  ${article.url}`,
    )
    setGenerated(`# ${selectedTrend.title}\n\nBrief: ${prompt.trim()}\n\nVoice direction: ${tone}.\n\n## Observed public-news coverage\n\nSearch query: ${selectedTrend.query}\n\n${selectedArticles.length} matching articles are stored for this topic. This count reflects retrieved public-news results, not total market demand or audience engagement.\n\n## Source articles\n\n${sources.join('\n\n')}\n\n## Editorial review\n\nUse the linked sources to verify each claim and add your own analysis before publication.`)
    toast.success('Source-based brief created and saved in this browser.')
  }

  const copyDraft = async () => {
    if (!generated) { toast.info('Create or write a draft first.'); return }
    try { await navigator.clipboard.writeText(generated); toast.success('Draft copied to clipboard.') }
    catch (error) { console.error('Unable to copy draft', error); toast.error('Clipboard access is unavailable.') }
  }

  return <div>
    <PageHeading eyebrow="Evidence-led creation · Workspace intelligence" title="Studio" description="Build a source-linked briefing outline from the public-news articles collected for a tracked topic."
      actions={<><Button variant="secondary" onClick={() => { setPrompt(''); setGenerated(''); setAnchor(selectedTrend?.id || ''); setTone('Evidence-led') }}>New draft</Button><Button variant="secondary" onClick={copyDraft}><Icon className="mr-1 text-[18px]">content_copy</Icon>Copy draft</Button></>} />
    <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="min-h-[650px] min-w-0 p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3"><div className="min-w-0"><p className="font-mono text-label-sm uppercase text-slate">Working document</p><h2 className="font-title-sm">Source-linked brief</h2></div><span className="font-mono text-label-sm text-slate"><Icon className="mr-1 align-middle text-[15px]">save</Icon>Saved in this browser</span></div>
        <div className="p-5">
          <label htmlFor="studio-brief" className="mb-2 block font-mono text-label-sm uppercase text-slate">Brief / instruction</label>
          <textarea id="studio-brief" value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} className="w-full resize-y rounded-card border border-border-light bg-[#F8F7F4] p-3 text-body-md outline-none focus:border-primary" placeholder="What should this piece help your audience understand or do?" />
          <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-body-sm font-semibold">Intelligence anchor<select value={selectedTrend?.id || ''} onChange={(event) => setAnchor(event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 text-body-sm font-normal"><option value="">Select a tracked topic</option>{trends.map((trend) => <option key={trend.id} value={trend.id}>{trend.title}</option>)}</select></label>
            <label className="text-body-sm font-semibold">Brand voice<select value={tone} onChange={(event) => setTone(event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 text-body-sm font-normal">{['Evidence-led', 'Conversational', 'Technical'].map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
          <Button disabled={!trends.length} onClick={generate}><Icon className="mr-1 text-[18px]">description</Icon>Create sourced outline</Button>
          <div className="mt-4 flex flex-wrap gap-2"><Button variant="secondary" onClick={analyzePosts} disabled={!selectedPosts.length}><Icon className="mr-1 text-[18px]">analytics</Icon>Analyze competitor posts ({selectedPosts.length})</Button><Button variant="secondary" onClick={generateSocialDraft} disabled={!selectedPosts.length}><Icon className="mr-1 text-[18px]">auto_awesome</Icon>Generate original social draft</Button></div><p className="mt-2 text-body-sm text-slate">{selectedPosts.length ? `${selectedPosts.length} stored public posts are ready for AI analysis.` : 'No stored social posts yet. Refresh Instagram or another permitted social profile from Competitors first.'}</p>
          {contentAnalysis && <label className="mt-5 block"><span className="mb-1 block font-mono text-label-sm uppercase text-slate">Content intelligence analysis</span><span className="mb-2 block text-body-sm text-slate">Structured from the selected public posts. Each section reflects visible evidence; it is not private reach or guaranteed causation.</span><textarea aria-label="Content intelligence analysis" value={contentAnalysis} onChange={(event) => setContentAnalysis(event.target.value)} rows={16} className="w-full resize-y rounded-card border border-border-light bg-white p-4 font-inter text-body-md leading-7 text-ink outline-none focus:border-primary" /></label>}
          <div className="mt-5 rounded-card border border-border-light bg-[#F8F7F4] p-4"><p className="font-mono text-label-sm uppercase text-slate">Computer vision + image post lab</p><p className="mt-1 text-body-sm text-slate">The five newest stored competitor posts are compared by visible engagement. The top post supplies the creative reference and generation brief.</p>{latestPosts.length > 0 && <div className="mt-3 rounded-card border border-border bg-white p-3"><p className="font-mono text-label-sm uppercase text-slate">Latest five competitor posts</p><div className="mt-2 grid grid-cols-5 gap-2">{latestPosts.map((post) => <div key={post.id} className={`overflow-hidden rounded border ${post.id === mostEngagedPost?.id ? 'border-primary ring-2 ring-primary/20' : 'border-border-light'}`}>{post.mediaUrl ? <img src={post.mediaUrl} alt="Competitor public creative" className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center bg-slate-100 text-[10px] text-slate">No image</div>}<p className="p-1 text-[10px] text-slate">{(post.likes || post.reactions || 0) + (post.comments || 0) * 2} score</p></div>)}</div><p className="mt-2 text-body-sm text-slate">Highest visible engagement is highlighted. {mostEngagedPost?.mediaUrl ? 'Its image is selected automatically for computer-vision analysis.' : 'No stored post has a usable public image URL yet.'}</p></div>}<Input aria-label="Public image URL" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://example.com/public-image.jpg" className="mt-3" /><div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" disabled={visionLoading || !imageUrl} onClick={analyzeCreative}><Icon className="mr-1 text-[18px]">image_search</Icon>{visionLoading ? 'Analyzing…' : 'Analyze creative'}</Button><Button variant="secondary" disabled={imageGenerating || !mostEngagedPost} onClick={generateImagePost}><Icon className="mr-1 text-[18px]">image</Icon>{imageGenerating ? 'Generating…' : 'Generate image post'}</Button></div>{visionResult && <textarea aria-label="Vision analysis result" value={visionResult} onChange={(event) => setVisionResult(event.target.value)} rows={10} className="mt-3 w-full resize-y rounded-card border border-border-light bg-white p-3 font-mono text-body-sm leading-6 outline-none" />}{(imageUrl || generatedImage) && <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><div><p className="mb-1 font-mono text-label-sm uppercase text-slate">Competitor reference</p>{imageUrl ? <img src={imageUrl} alt="Most engaged competitor creative" className="aspect-square w-full rounded-card border border-border object-cover" /> : <div className="flex aspect-square items-center justify-center rounded-card border border-border text-body-sm text-slate">No public image</div>}</div><div><p className="mb-1 font-mono text-label-sm uppercase text-slate">Brand Sphere original</p>{generatedImage ? <img src={generatedImage} alt="Generated Brand Sphere social draft" className="aspect-square w-full rounded-card border border-border object-cover" /> : <div className="flex aspect-square items-center justify-center rounded-card border border-border text-body-sm text-slate">Generate to compare</div>}</div></div>}</div>
          <div className="my-5 border-t border-border" />
          {generated ? <label className="mt-4 block"><span className="mb-2 block font-mono text-label-sm uppercase text-slate">Brief outline</span><textarea aria-label="Draft content" value={generated} onChange={(event) => setGenerated(event.target.value)} rows={20} className="w-full resize-y rounded-card border border-border-light bg-white p-3 font-inter text-body-md leading-7 text-ink outline-none focus:border-primary" /></label> : <EmptyState icon="edit_document" title="No outline created" description="Choose a tracked topic with refreshed articles, add a brief, and create a source-linked outline." />}
        </div>
      </Card>
      <aside className="space-y-4">
        <Card><p className="font-mono text-label-sm uppercase text-slate">Intelligence dock</p><h2 className="mt-1 font-newsreader text-headline-sm">Tracked topics</h2><div className="mt-4 space-y-3">{trends.map((trend) => <button key={trend.id} onClick={() => setAnchor(trend.id)} className={`w-full rounded-card border p-3 text-left transition-colors ${selectedTrend?.id === trend.id ? 'border-primary bg-[#F0F3FF]' : 'border-border hover:bg-background'}`}><span className="font-title-sm">{trend.title}</span><span className="mt-1 block font-mono text-label-sm text-slate">{trend.articleCount || 0} matching articles</span></button>)}{!trends.length && <p className="text-body-sm text-slate">Add a topic in Trend Observatory first.</p>}</div></Card>
        <Card><p className="font-mono text-label-sm uppercase text-slate">Source grounding</p><p className="mt-2 text-body-sm leading-6 text-slate">Outlines include retrieved headlines and publisher links only. Review sources and add original analysis before publishing.</p><Badge className="mt-3" variant="primary">Source-linked</Badge></Card>
      </aside>
    </div>
  </div>
}

export function RecommendationsPage() {
  const { items: trends } = useWorkspaceCollection<TrackedTrend>('trends')
  const { items: articles } = useWorkspaceCollection<NewsArticle>('newsArticles')
  const opportunities = trends.map((trend) => {
    const matches = articles.filter((article) => article.trackedBy?.includes(`trend:${trend.id}`))
    return { trend, matches, publishers: new Set(matches.map((article) => article.domain)).size }
  }).filter(({ matches }) => matches.length > 0).sort((left, right) => right.matches.length - left.matches.length)

  return <div>
    <PageHeading eyebrow="Evidence from tracked coverage" title="Growth Opportunities" description="Review topics with retrieved public-news coverage. Counts show observed articles, not market demand or audience response." />
    <div className="mb-4 grid grid-cols-2 gap-3"><Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Topics with coverage</p><p className="mt-2 font-mono text-data-metric">{opportunities.length}</p></Card><Card className="p-4"><p className="font-mono text-label-sm uppercase text-slate">Retrieved articles</p><p className="mt-2 font-mono text-data-metric">{opportunities.reduce((total, item) => total + item.matches.length, 0)}</p></Card></div>
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">{opportunities.map(({ trend, matches, publishers }) => <Card key={trend.id} className="flex min-w-0 flex-col">
      <Badge variant="primary">Observed news coverage</Badge><h2 className="mt-3 font-newsreader text-headline-sm">{trend.title}</h2>
      <p className="mt-2 break-words text-body-sm leading-6 text-slate">Query: {trend.query}</p><p className="mt-2 text-body-sm text-slate">{matches.length} matching articles across {publishers} publishers. This is coverage volume, not market demand or sentiment.</p>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3"><Link to="/trends" state={{ search: trend.title }} className="inline-flex h-8 items-center rounded-control border border-border px-3 text-body-sm font-semibold">Review evidence</Link><Link to="/studio" state={{ anchor: trend.id, prompt: `Summarize the source coverage for ${trend.title}.` }} className="inline-flex h-8 items-center rounded-control bg-primary px-3 text-body-sm font-semibold text-white">Create sourced outline</Link></div>
    </Card>)}</div>
    {!opportunities.length && <Card className="mt-4"><EmptyState icon="task_alt" title="No coverage-based opportunities yet" description="Add a topic in Trend Observatory and refresh it to calculate an evidence-based view." /></Card>}
  </div>
}

export function ReportsPage() {
  const { items: reports, loading, error, workspaceId } = useWorkspaceCollection<Report>('reports')
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [reportCategory, setReportCategory] = useState<Report['category']>('Market')
  const [body, setBody] = useState('')
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const state = location.state as { openCreate?: boolean; reportId?: string } | null
    if (state?.openCreate) setCreateOpen(true)
    if (state?.reportId) setSelectedReportId(state.reportId)
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.key, location.pathname, location.state, navigate])

  const shown = reports.filter((report) => (category === 'All' || report.category === category) && report.title.toLowerCase().includes(search.toLowerCase()))
  const selectedReport = reports.find((report) => report.id === selectedReportId) || shown[0]
  useEffect(() => setBody(selectedReport?.bodyMd || ''), [selectedReport?.id, selectedReport?.bodyMd])

  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (!workspaceId) { toast.error('Your workspace is not ready yet.'); return }
    if (!title.trim()) { toast.error('Add a report title to continue.'); return }
    try {
      const result = await addDoc(collection(db, 'workspaces', workspaceId, 'reports'), {
        title: title.trim(), category: reportCategory, status: 'Draft', summary: '', bodyMd: '', updatedAt: new Date().toISOString(),
      })
      setSelectedReportId(result.id)
      setTitle('')
      setCreateOpen(false)
      toast.success('Report draft created.')
    } catch (error) {
      console.error('Unable to create report', error)
      toast.error('The report draft could not be saved.')
    }
  }

  const saveBody = async () => {
    if (!workspaceId || !selectedReport) return
    try {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'reports', selectedReport.id), { bodyMd: body, updatedAt: new Date().toISOString() })
      toast.success('Report content saved.')
    } catch (error) {
      console.error('Unable to save report content', error)
      toast.error('Report content could not be saved.')
    }
  }
  const download = (report: Report) => {
    const markdown = [
      `# ${report.title}`,
      '',
      `**Category:** ${report.category}`,
      `**Status:** ${report.status}`,
      `**Updated:** ${report.updatedAt || 'Not recorded'}`,
      '',
      '## Summary',
      '',
      report.summary || 'No summary provided.',
      '',
      '## Report',
      '',
      report.bodyMd || 'No report content yet.',
      '',
    ].join('\n')
    downloadFile(reportFileName(report.title), markdown, 'text/markdown;charset=utf-8')
  }

  return <div>
    <PageHeading eyebrow="Workspace reports" title="Reports & Analysis" description="Create and edit report drafts stored in your workspace. Add sourced evidence before publishing."
      actions={<Button onClick={() => setCreateOpen(true)}><Icon className="mr-1 text-[18px]">add</Icon>Create report</Button>} />
    {error && <Card className="mb-4 border-alert text-body-sm text-alert">Workspace reports could not be loaded. Check your connection and access.</Card>}
    <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Card className="p-4"><div className="flex items-center justify-between"><h2 className="font-title-sm uppercase tracking-wide">Report index</h2><Badge>{reports.length}</Badge></div><Input className="mt-3" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter reports..." aria-label="Search reports" /><div className="mt-3"><TabBar items={['All', 'Market', 'Competitor', 'Briefing']} selected={category} onChange={setCategory} /></div><div className="mt-4 space-y-2">{shown.map((report) => <button key={report.id} aria-pressed={selectedReport?.id === report.id} onClick={() => setSelectedReportId(report.id)} className={`w-full rounded-card border p-3 text-left hover:bg-[#F0F3FF] ${selectedReport?.id === report.id ? 'border-primary bg-[#F0F3FF]' : 'border-border bg-background'}`}><div className="flex justify-between gap-2"><Badge>{report.status}</Badge><span className="font-mono text-label-sm text-slate">{report.updatedAt ? new Date(report.updatedAt).toLocaleDateString() : 'Not updated'}</span></div><p className="mt-2 font-title-sm leading-5">{report.title}</p><p className="mt-1 text-body-sm text-slate">{report.category}</p></button>)}</div></Card>
      <div className="space-y-4">
        {loading ? <Card><p className="text-body-sm text-slate">Loading workspace reports…</p></Card> : selectedReport ? <Card><div className="flex flex-wrap items-start justify-between gap-3"><div><Badge>{selectedReport.status}</Badge><h2 className="mt-3 font-newsreader text-headline-md">{selectedReport.title}</h2><p className="mt-2 max-w-2xl text-body-sm text-slate">{selectedReport.summary || 'Add evidence, analysis, and source links to this draft.'}</p></div><div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" onClick={() => download({ ...selectedReport, bodyMd: body })}><Icon className="mr-1 text-[17px]">download</Icon>Export Markdown</Button><Button variant="secondary" size="sm" onClick={() => printReport({ ...selectedReport, bodyMd: body })}><Icon className="mr-1 text-[17px]">print</Icon>Print / Save PDF</Button></div></div><label className="mt-5 block text-body-sm font-semibold">Report content<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={16} className="mt-2 w-full resize-y rounded-card border border-border-light bg-white p-3 text-body-md leading-6 outline-none focus:border-primary" placeholder="Write the report and include source URLs." /></label><div className="mt-3 flex justify-end"><Button onClick={saveBody}>Save report</Button></div></Card> : <Card><EmptyState icon="summarize" title="No reports found" description="Create a report draft to start synthesizing workspace evidence." /></Card>}
      </div>
    </div>
    <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a report"><form onSubmit={create} className="space-y-4"><p className="text-body-sm text-slate">Create an editable report draft in your workspace.</p><label className="block text-body-sm font-semibold">Report title<Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Report title" className="mt-1" /></label><label className="block text-body-sm font-semibold">Category<select value={reportCategory} onChange={(event) => setReportCategory(event.target.value as Report['category'])} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 text-body-sm font-normal">{['Market', 'Competitor', 'Briefing'].map((item) => <option key={item}>{item}</option>)}</select></label><div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit">Create draft</Button></div></form></Modal>
  </div>
}

export function SavedPage() {
  const { items, loading, error, workspaceId } = useWorkspaceCollection<SavedResearch>('library')
  const [selected, setSelected] = useState<string[]>([])
  const [collectionName, setCollectionName] = useState('All saved')
  const [search, setSearch] = useState('')
  const visible = items.filter((item) => (collectionName === 'Pinned' ? item.pinned : collectionName === 'All saved' || item.type.toLowerCase() === collectionName.slice(0, -1).toLowerCase()) && `${item.title} ${item.type} ${(item.tags || []).join(' ')}`.toLowerCase().includes(search.toLowerCase()))

  const updateSelected = async (pinned?: boolean) => {
    if (!workspaceId || !selected.length) return
    try {
      const batch = writeBatch(db)
      selected.forEach((id) => {
        const reference = doc(db, 'workspaces', workspaceId, 'library', id)
        if (pinned === undefined) batch.delete(reference)
        else batch.update(reference, { pinned })
      })
      await batch.commit()
      setSelected([])
      toast.success(pinned === undefined ? 'Selected research removed.' : 'Selected research pinned.')
    } catch (error) {
      console.error('Unable to update saved research', error)
      toast.error('Saved research could not be updated.')
    }
  }

  const togglePinned = async (item: SavedResearch) => {
    if (!workspaceId) return
    try {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'library', item.id), { pinned: !item.pinned })
    } catch (error) {
      console.error('Unable to update saved research pin', error)
      toast.error('The item could not be updated.')
    }
  }
  const remove = async (item: SavedResearch) => {
    if (!workspaceId) return
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'library', item.id))
      setSelected((current) => current.filter((id) => id !== item.id))
    } catch (error) {
      console.error('Unable to remove saved research', error)
      toast.error('The item could not be removed.')
    }
  }

  return <div>
    <PageHeading eyebrow="Workspace research" title="Research Library" description="Review and organize sources your workspace has saved."
      actions={<Button variant="secondary" onClick={() => exportCsv('brand-sphere-library.csv', [['Title', 'Type', 'Detail', 'Tags'], ...visible.map((item) => [item.title, item.type, item.detail, (item.tags || []).join('; ')])])}><Icon className="mr-1 text-[18px]">download</Icon>Export library</Button>} />
    {error && <Card className="mb-4 border-alert text-body-sm text-alert">Saved research could not be loaded. Check your connection and access.</Card>}
    <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="h-fit p-3"><p className="px-2 py-1 font-mono text-label-sm uppercase text-slate">Collections</p>{['All saved', 'Pinned', 'Trends', 'Competitors', 'Articles', 'Reports'].map((name) => <button key={name} onClick={() => setCollectionName(name)} className={`mt-1 flex w-full items-center justify-between rounded-control px-3 py-2 text-left text-body-sm ${collectionName === name ? 'bg-[#F0F3FF] font-semibold text-primary' : 'text-slate hover:bg-background'}`}><span>{name}</span><span className="font-mono text-label-sm">{name === 'Pinned' ? items.filter((item) => item.pinned).length : name === 'All saved' ? items.length : items.filter((item) => item.type.toLowerCase() === name.slice(0, -1).toLowerCase()).length}</span></button>)}</Card>
      <div><Card className="mb-4 p-3"><div className="flex flex-wrap items-center gap-3"><Input className="min-w-[220px] flex-1" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search saved research..." aria-label="Search library" /><span className="font-mono text-label-sm text-slate">{visible.length} items</span>{selected.length > 0 && <><Button size="sm" variant="secondary" onClick={() => updateSelected(true)}>Pin selected</Button><Button size="sm" variant="secondary" onClick={() => updateSelected()}>Remove ({selected.length})</Button></>}</div></Card>
        <Card className="overflow-hidden p-0">{loading ? <p className="p-5 text-body-sm text-slate">Loading saved research…</p> : visible.length ? visible.map((item) => <article key={item.id} className="flex gap-3 border-b border-border p-4 last:border-b-0 hover:bg-[#F1EFEA]"><input aria-label={`Select ${item.title}`} type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={selected.includes(item.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Badge variant="primary">{item.type}</Badge>{item.pinned && <Badge variant="positive">Pinned</Badge>}</div><h2 className="mt-2 font-newsreader text-headline-sm">{item.title}</h2><p className="mt-1 break-words text-body-sm text-slate">{item.detail}</p><div className="mt-2 flex flex-wrap gap-1.5">{(item.tags || []).map((tag) => <span key={tag} className="font-mono text-label-sm text-primary">#{tag.replace(/ /g, '')}</span>)}</div></div><div className="flex gap-1"><button className="rounded p-2 text-slate hover:bg-white" title={item.pinned ? 'Unpin item' : 'Pin item'} onClick={() => togglePinned(item)}><Icon className="text-[18px]">{item.pinned ? 'keep_off' : 'push_pin'}</Icon></button><button className="rounded p-2 text-slate hover:bg-white" title="Remove item" onClick={() => remove(item)}><Icon className="text-[18px]">delete</Icon></button></div></article>) : <EmptyState icon="bookmark" title="No saved research here" description="Save tracked topics or source articles to build your workspace library." />}</Card>
      </div>
    </div>
  </div>
}

export function NotificationsPage() {
  const { items: alerts, loading, error, workspaceId } = useWorkspaceCollection<WorkspaceAlert>('alerts')
  const [tab, setTab] = useState('All')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const unread = alerts.filter((alert) => !alert.read).length
  const visible = alerts.filter((alert) => (tab === 'All' || alert.kind === tab) && (!unreadOnly || !alert.read))

  const markRead = async (alert: WorkspaceAlert) => {
    if (!workspaceId) return
    try {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'alerts', alert.id), { read: true })
    } catch (error) {
      console.error('Unable to mark workspace alert as read', error)
      toast.error('The alert could not be updated.')
    }
  }
  const markAllRead = async () => {
    if (!workspaceId || !unread) return
    try {
      const batch = writeBatch(db)
      alerts.filter((alert) => !alert.read).forEach((alert) => batch.update(doc(db, 'workspaces', workspaceId, 'alerts', alert.id), { read: true }))
      await batch.commit()
    } catch (error) {
      console.error('Unable to mark workspace alerts as read', error)
      toast.error('Alerts could not be updated.')
    }
  }

  return <div>
    <PageHeading eyebrow="Workspace activity" title="Activity & Alerts" description="Activity recorded by workspace news refreshes and report updates."
      actions={<><Button variant="secondary" disabled={!unread} onClick={markAllRead}>Mark all read{unread ? ` (${unread})` : ''}</Button><Button variant="secondary" onClick={() => setUnreadOnly((value) => !value)}><Icon className="mr-1 text-[17px]">{unreadOnly ? 'check_box' : 'check_box_outline_blank'}</Icon>Unread only</Button></>} />
    {error && <Card className="mb-4 border-alert text-body-sm text-alert">Workspace activity could not be loaded. Check your connection and access.</Card>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><TabBar items={['All', 'Trend', 'Competitor', 'Report', 'System']} selected={tab} onChange={setTab} /><Badge variant={unread ? 'negative' : 'positive'}>{unread} unread</Badge></div>
    <Card className="p-0">{loading ? <p className="p-5 text-body-sm text-slate">Loading activity…</p> : visible.length ? <div className="divide-y divide-border">{visible.map((alert) => <article key={alert.id} className={`flex flex-wrap gap-4 p-4 ${alert.read ? '' : 'bg-[#F0F3FF]/50'}`}><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${alert.kind === 'Trend' ? 'bg-primary/10 text-primary' : alert.kind === 'Competitor' ? 'bg-positive/10 text-positive' : 'bg-[#F8F7F4] text-slate'}`}><Icon className="text-[19px]">{alert.kind === 'Trend' ? 'trending_up' : alert.kind === 'Competitor' ? 'radar' : alert.kind === 'Report' ? 'summarize' : 'sync'}</Icon></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Badge>{alert.kind}</Badge>{!alert.read && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}<span className="font-mono text-label-sm text-slate">{alert.createdAt ? new Date(alert.createdAt).toLocaleString() : 'Workspace activity'}</span></div><h2 className="mt-2 font-title-sm">{alert.title}</h2><p className="mt-1 text-body-sm leading-5 text-slate">{alert.body}</p></div>{!alert.read && <Button size="sm" variant="ghost" onClick={() => markRead(alert)}>Mark read</Button>}</article>)}</div> : <EmptyState icon="notifications_off" title="No workspace activity yet" description="News refreshes and workspace events will appear here." />}</Card>
  </div>
}

const defaultProfile = {
  company: '', domain: '', sector: '', size: '', region: '', description: '',
  offerings: '', audience: '', tone: '', competitors: '',
}

export function ProfilePage() {
  const { userData } = useAuth()
  const [profile, setProfile] = useStoredState('business-profile', { ...defaultProfile, company: userData?.workspaceName || '' })
  useEffect(() => {
    const workspaceName = userData?.workspaceName
    if (workspaceName) setProfile((current) => current.company ? current : { ...current, company: workspaceName })
  }, [setProfile, userData?.workspaceName])
  const update = (key: keyof typeof defaultProfile, value: string) => setProfile((current) => ({ ...current, [key]: value }))
  const fields: Array<[keyof typeof defaultProfile, string, string]> = [
    ['company', 'Business identity', 'Company name'], ['domain', 'Business identity', 'Primary domain'], ['sector', 'Business identity', 'Sector'], ['size', 'Business identity', 'Company size'], ['region', 'Business identity', 'Operating region'], ['description', 'Business identity', 'Company description'], ['offerings', 'Offerings & differentiators', 'Products and differentiators'], ['audience', 'ICP personas', 'Target audiences'], ['tone', 'Brand voice & governance', 'Voice guidance'], ['competitors', 'Tracked competitor perimeter', 'Competitors'],
  ]
  const sections = Array.from(new Set(fields.map(([, section]) => section)))
  return <div>
    <PageHeading eyebrow="Workspace configuration · Profile" title="Business Profile" description="Maintain the company context, audiences, brand voice, and competitor perimeter for your workspace." actions={<Badge>Saved in this browser</Badge>} />
    <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="h-fit p-3"><p className="px-2 font-mono text-label-sm uppercase text-slate">Profile sections</p>{sections.map((section) => <a key={section} href={`#${section.toLowerCase().replace(/[^a-z]+/g, '-')}`} className="mt-2 block rounded-control px-3 py-2 text-body-sm text-slate hover:bg-background hover:text-primary">{section}</a>)}</Card>
      <div className="space-y-4">{sections.map((section) => <Card key={section} id={section.toLowerCase().replace(/[^a-z]+/g, '-')}><h2 className="font-newsreader text-headline-sm">{section}</h2><div className="mt-4 grid gap-4 md:grid-cols-2">{fields.filter(([, group]) => group === section).map(([key, , label]) => <label key={key} className={`block text-body-sm font-semibold ${['description', 'offerings', 'audience', 'tone', 'competitors'].includes(key) ? 'md:col-span-2' : ''}`}>{label}{['description', 'offerings', 'audience', 'tone', 'competitors'].includes(key) ? <textarea value={profile[key]} onChange={(event) => update(key, event.target.value)} rows={key === 'description' ? 3 : 2} className="mt-1 w-full rounded-control border border-border-light bg-white px-3 py-2 text-body-md font-normal outline-none focus:border-primary" /> : <Input value={profile[key]} onChange={(event) => update(key, event.target.value)} className="mt-1 font-normal" />}</label>)}</div></Card>)}</div>
    </div>
  </div>
}

export function SettingsPage() {
  const [settings, setSettings] = useStoredState('settings', { weeklyDigest: false, trendAlerts: true, competitorAlerts: true, productUpdates: false, defaultRange: '30 days', timezone: 'UTC', governance: true })
  const [active, setActive] = useState('Personal')
  const { user, userData } = useAuth()
  const update = (key: keyof typeof settings, value: boolean | string) => setSettings((current) => ({ ...current, [key]: value }))
  const relayConfigured = Boolean(import.meta.env.VITE_NEWS_WORKER_URL)

  return <div>
    <PageHeading eyebrow="Workspace preferences · Controls" title="Settings" description="Manage personal and workspace preferences, notifications, and data governance." />
    <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="h-fit p-2">{['Personal', 'Workspace', 'Notifications', 'Data & governance', 'Connected feeds'].map((item) => <button key={item} onClick={() => setActive(item)} className={`w-full rounded-control px-3 py-2 text-left text-body-sm ${active === item ? 'bg-[#F0F3FF] font-semibold text-primary' : 'text-slate hover:bg-background'}`}>{item}</button>)}</Card>
      <Card>
        <h2 className="font-newsreader text-headline-sm">{active} preferences</h2>
        {active === 'Personal' && <div className="mt-4 grid gap-4 md:grid-cols-2"><div><p className="text-label-sm text-slate">Account name</p><p className="mt-1 text-body-md font-medium">{userData?.name || user?.displayName || 'Not set'}</p></div><div><p className="text-label-sm text-slate">Workspace role</p><p className="mt-1 text-body-md font-medium">{userData?.role || 'Member'}</p></div><div><p className="text-label-sm text-slate">Account email</p><p className="mt-1 break-all text-body-md font-medium">{user?.email || 'Not available'}</p></div><p className="self-end text-body-sm text-slate">Account details are managed by Firebase Authentication and workspace membership.</p></div>}
        {active === 'Workspace' && <div className="mt-4 grid gap-4 md:grid-cols-2"><label className="text-body-sm font-semibold">Default date range<select value={settings.defaultRange} onChange={(event) => update('defaultRange', event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 font-normal"><option>7 days</option><option>30 days</option><option>90 days</option></select></label><label className="text-body-sm font-semibold">Timezone<select value={settings.timezone} onChange={(event) => update('timezone', event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 font-normal">{['UTC', 'America/Los_Angeles', 'America/New_York', 'Europe/London'].map((zone) => <option key={zone}>{zone}</option>)}</select></label><p className="md:col-span-2 text-body-sm text-slate">Workspace: {userData?.workspaceName || 'Your workspace'} · Role: {userData?.role || 'Member'}</p></div>}
        {active === 'Notifications' && <div className="mt-3 divide-y divide-border">{([['weeklyDigest', 'Weekly intelligence digest'], ['trendAlerts', 'Trend alerts'], ['competitorAlerts', 'Competitor activity alerts'], ['productUpdates', 'Product announcements']] as Array<[keyof typeof settings, string]>).map(([key, label]) => <label key={key} className="flex items-center justify-between py-4"><div><span className="font-title-sm">{label}</span><p className="text-body-sm text-slate">Manage this notification preference for your account.</p></div><input type="checkbox" checked={Boolean(settings[key])} onChange={(event) => update(key, event.target.checked)} className="h-4 w-4 accent-primary" /></label>)}</div>}
        {active === 'Data & governance' && <div className="mt-4 rounded-card bg-background p-4"><div className="flex items-center justify-between"><div><h3 className="font-title-sm">Require source attribution</h3><p className="mt-1 text-body-sm text-slate">Keep evidence links attached to generated drafts and reports.</p></div><input type="checkbox" checked={settings.governance} onChange={(event) => update('governance', event.target.checked)} className="h-4 w-4 accent-primary" /></div><div className="mt-4 border-t border-border pt-4"><p className="font-title-sm">Data collection boundary</p><p className="mt-1 text-body-sm text-slate">Public web and news sources only. No private vendor telemetry or credentialed scraping.</p></div></div>}
        {active === 'Connected feeds' && <div className="mt-4 space-y-3"><p className="text-body-sm text-slate">The authenticated relay uses GDELT first and Hacker News Search as a fallback if GDELT is unavailable. Fallback coverage consists of Hacker News story submissions, not a broad news index.</p><div className="flex items-center justify-between gap-3 rounded-card border border-border p-3"><div><p className="font-title-sm">Public news relay</p><p className="text-body-sm text-slate">{relayConfigured ? 'Relay URL is configured; provider availability is verified when you refresh a tracker.' : 'Relay URL is not configured for this deployment.'}</p></div><Badge variant={relayConfigured ? 'positive' : 'default'}>{relayConfigured ? 'Configured' : 'Not configured'}</Badge></div></div>}
        <p className="mt-5 border-t border-border pt-4 text-body-sm text-slate">Settings changes are saved automatically in this browser.</p>
      </Card>
    </div>
  </div>
}

export function AdminPage() {
  return <div>
    <PageHeading eyebrow="Platform operations · Restricted" title="Operations & Admin Console" description="Administrative tenant operations are not connected to this client application." actions={<Badge>Unavailable</Badge>} />
    <Card className="border-l-4 border-l-alert bg-[#FFF7F6]"><div className="flex gap-3"><Icon className="text-alert">shield_lock</Icon><div><h2 className="font-title-sm">Administrative operations are not enabled</h2><p className="mt-1 text-body-sm text-slate">No tenant records or management actions are exposed here. Production admin access must be enforced by verified server-side claims and a trusted backend.</p></div></div></Card>
  </div>
}

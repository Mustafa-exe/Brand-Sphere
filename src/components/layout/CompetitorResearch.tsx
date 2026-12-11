import { useEffect, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { useAuth } from '@/hooks'
import { auth, db } from '@/lib/firebase'
import { useWorkspaceCollection } from '@/hooks/useWorkspaceCollection'
import type { TrackedCompetitor } from '@/lib/workspaceData'

interface ResearchRecord {
  id: string
  competitorName: string
  checkedAt: string
  fetchedAt?: string
  error?: string
  items?: Array<{ title: string; text: string; url: string }>
}

export default function CompetitorResearch({ competitors }: { competitors: TrackedCompetitor[] }) {
  const { userData } = useAuth()
  const { items: records, workspaceId } = useWorkspaceCollection<ResearchRecord>('publicResearch')
  const [status, setStatus] = useState('Checking public research availability…')
  const profiles = JSON.stringify(competitors.flatMap(competitor =>
    (['instagram', 'facebook'] as const).flatMap(platform => competitor.socialProfiles?.[platform]
      ? [{ id: `${competitor.id}-${platform}`, competitorName: competitor.name, url: competitor.socialProfiles[platform] }]
      : [])))

  useEffect(() => {
    if (!workspaceId) return
    let stopped = false
    const controller = new AbortController()
    const endpoint = new URL('/api/agent-reach', import.meta.env.VITE_NEWS_WORKER_URL || 'https://api.brandspehere.tech')
    async function fetchResearch(options: RequestInit) {
      try { return await fetch(endpoint, options) }
      catch (error) {
        if (controller.signal.aborted || endpoint.hostname === 'brand-sphere-news.brand-sphere-news-worker.workers.dev') throw error
        return fetch('https://brand-sphere-news.brand-sphere-news-worker.workers.dev/api/agent-reach', options)
      }
    }
    async function run() {
      const token = await auth.currentUser?.getIdToken()
      if (!token) return
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      const response = await fetchResearch({ headers, signal: controller.signal })
      if (!response.ok) throw new Error('Public research availability could not be checked.')
      const availability = await response.json() as { configured?: boolean }
      if (stopped) return
      if (!availability.configured) {
        setStatus('Public research setup pending: the hosted Agent Reach service has not been connected. Official social integrations remain separate.')
        return
      }
      if (!['owner', 'admin', 'analyst'].includes(userData?.role || '')) {
        setStatus('Showing saved public research. A workspace editor can refresh it.')
        return
      }
      const targets = JSON.parse(profiles) as Array<{ id: string; competitorName: string; url: string }>
      setStatus(targets.length ? 'Checking competitor public sources…' : 'Public research will run when competitor social profiles are discovered.')
      for (const target of targets) {
        if (stopped) return
        const ref = doc(db, 'workspaces', workspaceId!, 'publicResearch', target.id)
        const previous = (await getDoc(ref)).data()
        if (previous?.profileUrl === target.url && Date.now() - Date.parse(previous.checkedAt || '') < 86400000) continue
        const checkedAt = new Date().toISOString()
        try {
          const result = await fetchResearch({ method: 'POST', headers, body: JSON.stringify({ url: target.url }), signal: controller.signal })
          const payload = await result.json()
          if (!result.ok) throw new Error(payload.error || 'This public source is unavailable.')
          if (!Array.isArray(payload.items)) throw new Error('Public research returned an invalid response.')
          if (stopped) return
          await setDoc(ref, { competitorName: target.competitorName, profileUrl: target.url, checkedAt,
            fetchedAt: payload.fetchedAt, items: payload.items, error: '' })
        } catch (error) {
          if (stopped) return
          // Preserve previous evidence when a provider fails; do not turn failure into zero results.
          await setDoc(ref, { competitorName: target.competitorName, profileUrl: target.url, checkedAt,
            error: error instanceof Error ? error.message : 'Public research unavailable.' }, { merge: true })
        }
      }
      if (!stopped && targets.length) setStatus('Public research checked. Source errors are shown below; saved evidence is retained.')
    }
    void run().catch(error => { if (!stopped) setStatus(error instanceof TypeError ? 'Public research could not connect to the server. Saved evidence is unchanged.' : error instanceof Error ? error.message : 'Public research unavailable.') })
    return () => { stopped = true; controller.abort() }
  }, [workspaceId, profiles, userData?.role])

  const activeIds = new Set((JSON.parse(profiles) as Array<{ id: string }>).map(profile => profile.id))
  return <section className="mb-5 rounded border border-border bg-white p-4" aria-label="Competitor public research">
    <h2 className="font-newsreader text-headline-sm">Competitor public research</h2>
    <p role="status" className="mt-1 text-body-sm text-slate">{status}</p>
    {records.filter(record => activeIds.has(record.id)).map(record => <div key={record.id} className="mt-3 border-t border-border pt-3">
      <h3 className="font-medium">{record.competitorName}</h3>
      {record.error && <p className="text-body-sm text-alert">{record.error}</p>}
      {record.fetchedAt && <p className="text-body-sm text-slate">Retrieved {new Date(record.fetchedAt).toLocaleString()} · Agent Reach</p>}
      {record.items?.map((item, index) => <div key={`${item.url}-${index}`} className="mt-2">
        {/^https:\/\/(www\.)?(instagram|facebook|reddit)\.com\//.test(item.url) &&
          <a href={item.url} target="_blank" rel="noreferrer" className="text-primary underline">{item.title || 'View public source'}</a>}
        <p className="whitespace-pre-wrap text-body-sm">{item.text.slice(0, 1500)}</p>
      </div>)}
      {record.items?.length === 0 && !record.error && <p className="text-body-sm text-slate">No readable public content returned for this profile.</p>}
    </div>)}
  </section>
}

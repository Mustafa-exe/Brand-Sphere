import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import { useAuth } from '@/hooks'
import { auth, db } from '@/lib/firebase'
import { refreshSocialProfile } from '@/lib/publicSocial'
import { searchPublicNews, savePublicNews } from '@/lib/publicNews'

export default function AutomaticDiscovery() {
  const { userData } = useAuth()
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!userData?.workspaceId || !['owner', 'admin'].includes(userData.role)) return
    let cancelled = false
    const workspaceId = userData.workspaceId
    async function run() {
      const workspace = await getDoc(doc(db, 'workspaces', workspaceId))
      const domain = workspace.data()?.profile?.domain
      if (!domain) { setStatus('Automatic discovery needs your business website in workspace setup.'); return }
      const resultRef = doc(db, 'workspaces', workspaceId, 'discovery', 'business')
      const prior = await getDoc(resultRef)
      if (prior.data()?.domain === domain && Date.now() - Date.parse(prior.data()?.discoveredAt || '') < 86400000) return
      setStatus('Discovering business details and competitor candidates…')
      const token = await auth.currentUser?.getIdToken()
      const response = await fetch(`${import.meta.env.VITE_NEWS_WORKER_URL}/api/discover-business?domain=${encodeURIComponent(domain)}`, { headers: { Authorization: `Bearer ${token}` } })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Discovery unavailable')
      if (cancelled) return
      const existing = await getDocs(collection(db, 'workspaces', workspaceId, 'competitors'))
      for (const candidate of result.competitors || []) {
        if (cancelled) return
        const existingRecord = existing.docs.find(record => record.data().domain === candidate.domain)
        const ref = existingRecord?.ref || doc(db, 'workspaces', workspaceId, 'competitors', candidate.domain)
        if (!existingRecord) await setDoc(ref, { name: candidate.company, domain: candidate.domain, socialProfiles: candidate.socialProfiles, discoverySource: candidate.source, discoveryStatus: 'Suggested competitor — website verified' })
        try {
          const news = await searchPublicNews(`"${candidate.company.replace(/"/g, '')}" OR domain:${candidate.domain}`)
          if (!news.source.includes('unavailable')) await savePublicNews(workspaceId, `competitor:${ref.id}`, news.source, news.articles)
        } catch (error) { console.warn('Automatic news refresh unavailable', error) }
        for (const platform of ['instagram', 'facebook'] as const) {
          const profile = candidate.socialProfiles?.[platform]
          if (!profile) continue
          try { await refreshSocialProfile(workspaceId, ref.id, platform, profile) }
          catch (error) { await setDoc(doc(db, 'workspaces', workspaceId, 'discovery', `${ref.id}-${platform}`), { error: String(error), checkedAt: new Date().toISOString() }) }
        }
      }
      await setDoc(resultRef, result)
      setStatus(`Business discovery completed. ${result.competitors?.length || 0} competitor candidates verified. Size: ${result.size}. Geography: ${result.region}.`)
    }
    void run().catch(error => { if (!cancelled) setStatus(`Automatic discovery needs attention: ${error.message}`) })
    return () => { cancelled = true }
  }, [userData?.workspaceId, userData?.role])
  return status ? <p role="status" className="mb-4 rounded border border-border bg-white p-3 text-body-sm">{status}</p> : null
}

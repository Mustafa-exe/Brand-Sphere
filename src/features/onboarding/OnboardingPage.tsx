import { FormEvent, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Input } from '@/components/ui'
import { toast } from '@/components/ui/Toast'
import { useAuth } from '@/hooks'
import { completeWorkspaceOnboarding } from '@/lib/account'
import { userStorageKey } from '@/lib/userStorage'

const steps = [
  { title: 'Business Profile & Operational Scope', description: 'Establish your organization context and the market you operate in.' },
  { title: 'Target Audience & ICP Demographics', description: 'Tell us who you serve and which buying groups matter most.' },
  { title: 'Main Offerings & Differentiators', description: 'Map your products and the value your team brings to market.' },
  { title: 'Competitor Tracking Coordinates', description: 'Choose public peers to include in your intelligence perimeter.' },
  { title: 'Primary Marketing Objectives', description: 'Set the outcomes your workspace should help you prioritize.' },
]

interface OnboardingData {
  company: string
  domain: string
  sector: string
  size: string
  region: string
  audiences: string
  offerings: string
  differentiators: string
  competitors: string
  goals: string[]
}

const initialData: OnboardingData = {
  company: '',
  domain: '',
  sector: 'B2B Enterprise SaaS',
  size: '',
  region: 'North America & EMEA',
  audiences: '',
  offerings: '',
  differentiators: '',
  competitors: '',
  goals: [],
}

function readProgress(defaults: OnboardingData): { step: number; data: OnboardingData } {
  try {
    const saved = localStorage.getItem(userStorageKey('onboarding'))
    if (saved) {
      const progress = JSON.parse(saved) as { step?: number; data?: Partial<OnboardingData> }
      return { step: Math.min(Math.max(progress.step || 0, 0), steps.length - 1), data: { ...defaults, ...progress.data } }
    }
  } catch (error) {
    console.error('Unable to restore onboarding progress', error)
  }
  return { step: 0, data: defaults }
}

export default function OnboardingPage() {
  const navigate = useNavigate()
  const { user, userData } = useAuth()
  const defaults = { ...initialData, company: userData?.workspaceName || user?.displayName || '' }
  const [progress] = useState(() => readProgress(defaults))
  const [step, setStep] = useState(progress.step)
  const [data, setData] = useState(progress.data)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const workspaceName = userData?.workspaceName
    if (workspaceName) setData((current) => current.company ? current : { ...current, company: workspaceName })
  }, [userData?.workspaceName])

  const save = (nextStep = step, nextData = data) => {
    try {
      localStorage.setItem(userStorageKey('onboarding'), JSON.stringify({ step: nextStep, data: nextData }))
      localStorage.setItem(userStorageKey('business-profile'), JSON.stringify({
        company: nextData.company, domain: nextData.domain, sector: nextData.sector, size: nextData.size,
        region: nextData.region, description: nextData.offerings, offerings: nextData.differentiators,
        audience: nextData.audiences, tone: 'Authoritative, evidence-led, concise', competitors: nextData.competitors,
      }))
    } catch (error) {
      console.error('Unable to save onboarding progress', error)
      toast.error('Progress could not be saved in this browser.')
    }
  }
  const update = (key: keyof OnboardingData, value: string | string[]) => {
    const next = { ...data, [key]: value }
    setData(next)
    save(step, next)
  }
  const finish = async (event: FormEvent) => {
    event.preventDefault()
    if (step === 0 && (!data.company.trim() || !data.domain.trim())) {
      toast.error('Company name and domain are required.')
      return
    }
    if (step < steps.length - 1) {
      const next = step + 1
      setStep(next)
      save(next)
      return
    }
    setSubmitting(true)
    try {
      await completeWorkspaceOnboarding(data)
      localStorage.removeItem(userStorageKey('onboarding'))
      toast.success('Your intelligence workspace is ready.')
      navigate('/')
    } catch (error) {
      console.error('Unable to complete onboarding', error)
      toast.error(error instanceof Error ? error.message : 'Workspace setup could not be completed.')
    } finally {
      setSubmitting(false)
    }
  }
  const toggleGoal = (goal: string) => update('goals', data.goals.includes(goal) ? data.goals.filter((item) => item !== goal) : [...data.goals, goal])

  return <div className="min-h-screen bg-background">
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-md md:px-8">
      <div className="flex items-center gap-3"><div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-ink"><span className="h-3 w-3 rounded-full bg-primary" /></div><strong className="font-inter text-title-sm">Brand Sphere</strong><span className="hidden h-4 w-px bg-border sm:block" /><span className="hidden rounded border border-border bg-background px-2 py-1 font-mono text-label-sm text-slate sm:inline">SETUP PROTOCOL V3.4</span></div>
      <div className="flex items-center gap-3"><span className="flex items-center gap-2 font-mono text-label-sm text-positive"><span className="h-1.5 w-1.5 rounded-full bg-positive" />Progress auto-saved</span></div>
    </header>
    <main className="mx-auto grid max-w-[1440px] gap-5 p-4 md:p-6 lg:grid-cols-[250px_minmax(0,1fr)_260px]">
      <aside className="rounded-card border border-border bg-white p-5">
        <p className="font-mono text-label-sm uppercase tracking-wider text-slate">Intelligence setup</p>
        <div className="mt-5 space-y-3">{steps.map((item, index) => <button key={item.title} type="button" disabled={index > step || submitting} onClick={() => { setStep(index); save(index) }} className={`flex w-full items-start gap-3 rounded-card p-3 text-left disabled:cursor-not-allowed disabled:opacity-60 ${index === step ? 'bg-[#F0F3FF]' : 'hover:bg-background'}`}><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-label-sm ${index < step ? 'bg-positive text-white' : index === step ? 'bg-primary text-white' : 'bg-background text-slate'}`}>{index < step ? '✓' : `0${index + 1}`}</span><span><span className={`block text-body-sm font-semibold ${index === step ? 'text-primary' : 'text-ink'}`}>{item.title}</span><span className="mt-1 block text-label-sm text-slate">{index === step ? 'In progress' : index < step ? 'Completed' : 'Upcoming'}</span></span></button>)}</div>
        <div className="mt-6 border-t border-border pt-4"><p className="font-mono text-label-sm uppercase text-slate">Setup completion</p><div className="mt-2 h-1.5 rounded-full bg-background"><div className="h-1.5 rounded-full bg-primary transition-all" style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div><p className="mt-2 font-mono text-label-sm text-slate">Step {step + 1} of {steps.length}</p></div>
      </aside>
      <form onSubmit={finish} className="rounded-card border border-border bg-white p-5 md:p-8">
        <div className="mb-6 border-b border-border pb-5"><p className="font-mono text-label-sm uppercase tracking-widest text-primary">Workspace calibration · Step {String(step + 1).padStart(2, '0')}</p><h1 className="mt-2 font-newsreader text-headline-md">{steps[step].title}</h1><p className="mt-1 text-body-md text-slate">{steps[step].description}</p></div>
        {step === 0 && <div className="grid gap-4 md:grid-cols-2">
          <label className="text-body-sm font-semibold">Company name<Input required value={data.company} onChange={(event) => update('company', event.target.value)} className="mt-1" /></label>
          <label className="text-body-sm font-semibold">Company domain<Input required value={data.domain} onChange={(event) => update('domain', event.target.value)} placeholder="example.com or https://example.com" className="mt-1" /><span className="mt-1 block text-label-sm font-normal text-slate">A website URL is okay; we save its domain only.</span></label>
          <label className="text-body-sm font-semibold">Sector<select value={data.sector} onChange={(event) => update('sector', event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 font-normal"><option>B2B Enterprise SaaS</option><option>Financial Services</option><option>Healthcare Technology</option><option>Manufacturing</option><option>Other</option></select></label>
          <label className="text-body-sm font-semibold">Company size<select required value={data.size} onChange={(event) => update('size', event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 font-normal"><option value="">Select company size</option>{['1–50 employees', '51–250 employees', '251–1,000 employees', '1,000–5,000 employees', '5,000+ employees'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="text-body-sm font-semibold md:col-span-2">Primary operating region<select value={data.region} onChange={(event) => update('region', event.target.value)} className="mt-1 h-9 w-full rounded-control border border-border-light bg-white px-3 font-normal">{['North America & EMEA', 'North America', 'EMEA', 'APAC', 'Global'].map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>}
        {step === 1 && <div className="space-y-4"><label className="block text-body-sm font-semibold">Who is your ideal customer?<textarea value={data.audiences} onChange={(event) => update('audiences', event.target.value)} rows={4} className="mt-1 w-full rounded-control border border-border-light px-3 py-2 font-normal outline-none focus:border-primary" /></label><div><p className="text-body-sm font-semibold">Buying groups to prioritize</p><div className="mt-3 flex flex-wrap gap-2">{['Marketing leadership', 'Product marketing', 'Strategy & insights', 'Sales enablement', 'Finance', 'IT & security'].map((group) => <label key={group} className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-body-sm"><input type="checkbox" className="accent-primary" checked={data.audiences.includes(group)} onChange={(event) => update('audiences', event.target.checked ? `${data.audiences}, ${group}` : data.audiences.replace(`, ${group}`, '').replace(group, ''))} />{group}</label>)}</div></div></div>}
        {step === 2 && <div className="space-y-4"><label className="block text-body-sm font-semibold">Main products and services<textarea value={data.offerings} onChange={(event) => update('offerings', event.target.value)} rows={4} className="mt-1 w-full rounded-control border border-border-light px-3 py-2 font-normal outline-none focus:border-primary" /></label><label className="block text-body-sm font-semibold">Key differentiators<textarea value={data.differentiators} onChange={(event) => update('differentiators', event.target.value)} rows={4} className="mt-1 w-full rounded-control border border-border-light px-3 py-2 font-normal outline-none focus:border-primary" /></label></div>}
        {step === 3 && <div className="space-y-4"><p className="text-body-sm text-slate">We use public information only. Add peers you want included in the workspace radar.</p><label className="block text-body-sm font-semibold">Competitor domains and names<textarea value={data.competitors} onChange={(event) => update('competitors', event.target.value)} rows={4} placeholder="One company per line or comma-separated" className="mt-1 w-full rounded-control border border-border-light px-3 py-2 font-normal outline-none focus:border-primary" /></label><div className="flex flex-wrap gap-2">{['Klue', 'Crayon', 'AlphaSense', 'Gartner Peer Insights'].map((peer) => <button type="button" key={peer} onClick={() => update('competitors', data.competitors.toLowerCase().includes(peer.toLowerCase()) ? data.competitors : `${data.competitors}, ${peer}`)} className="rounded-full border border-border px-3 py-1 text-body-sm hover:border-primary hover:text-primary">+ {peer}</button>)}</div></div>}
        {step === 4 && <div><p className="text-body-sm text-slate">Choose the outcomes that should shape your first intelligence briefing.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{['Increase category awareness', 'Accelerate competitive response', 'Identify emerging demand', 'Improve content resonance', 'Enable executive planning', 'Reduce research overhead'].map((goal) => <label key={goal} className={`flex cursor-pointer items-center gap-3 rounded-card border p-4 ${data.goals.includes(goal) ? 'border-primary bg-[#F0F3FF]' : 'border-border'}`}><input type="checkbox" checked={data.goals.includes(goal)} onChange={() => toggleGoal(goal)} className="h-4 w-4 accent-primary" /><span className="text-body-sm font-semibold">{goal}</span></label>)}</div><div className="mt-5 rounded-card bg-background p-4"><h2 className="font-title-sm">Workspace preview</h2><p className="mt-1 text-body-sm text-slate">{data.company} will monitor {data.competitors.split(',').filter(Boolean).length} competitor names and prioritize {data.goals.length} objectives.</p></div></div>}
        <div className="mt-8 flex justify-between border-t border-border pt-4"><Button type="button" variant="secondary" disabled={step === 0 || submitting} onClick={() => { const previous = step - 1; setStep(previous); save(previous) }}>Back</Button><Button type="submit" disabled={submitting}>{submitting ? 'Saving workspace…' : step === steps.length - 1 ? 'Complete setup' : 'Continue'}<span className="ml-1">→</span></Button></div>
      </form>
      <aside className="hidden space-y-4 lg:block"><div className="rounded-card border border-border bg-white p-5"><p className="font-mono text-label-sm uppercase text-slate">Workspace setup preview</p><h2 className="mt-3 font-newsreader text-headline-sm">{data.company || 'Your company'}</h2><p className="mt-1 text-body-sm text-slate">{data.sector} · {data.region}</p><div className="mt-4 border-t border-border pt-3"><p className="font-mono text-label-sm uppercase text-slate">Competitive perimeter</p><p className="mt-2 text-body-sm">{data.competitors || 'Add competitors to track'}</p></div><div className="mt-4 border-t border-border pt-3"><p className="font-mono text-label-sm uppercase text-slate">Initial goals</p><p className="mt-2 text-body-sm">{data.goals.join(' · ') || 'Choose at least one objective'}</p></div></div><div className="rounded-card bg-[#F0F3FF] p-4"><p className="font-title-sm text-primary">Local draft progress</p><p className="mt-1 text-body-sm leading-5 text-slate">Setup progress is stored in this browser until you submit it to your workspace.</p></div></aside>
    </main>
  </div>
}

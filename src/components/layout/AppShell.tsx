import { ReactNode, useState } from 'react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import SearchPalette from './SearchPalette'
import AutomaticDiscovery from './AutomaticDiscovery'

interface AppShellProps {
  children: ReactNode
}

export default function AppShell({ children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="min-h-screen bg-background">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      {mobileOpen && <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-ink/30 md:hidden" />}
      <div className="md:pl-16 xl:pl-[232px]">
        <Topbar onMenuClick={() => setMobileOpen(true)} />
        <main className="min-h-screen w-full bg-background px-4 py-5 pt-20 sm:px-6 md:pt-20">
          <AutomaticDiscovery />
          {children}
        </main>
      </div>
      <SearchPalette />
    </div>
  )
}

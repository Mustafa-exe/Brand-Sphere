import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUIStore } from '@/store/ui'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks'
import { toast } from '@/components/ui/Toast'

interface TopbarProps {
  onMenuClick?: () => void
}

const pageNames: Record<string, string> = {
  '/': 'Overview',
  '/trends': 'Trend Observatory',
  '/competitors': 'Competitive Landscape',
  '/content': 'Content Intelligence',
  '/studio': 'AI Studio',
  '/recommendations': 'Growth Opportunities',
  '/reports': 'Reports & Analysis',
  '/saved': 'Research Library',
  '/notifications': 'Activity & Alerts',
  '/profile': 'Business Profile',
  '/settings': 'Settings',
  '/admin': 'Admin Console',
}

export default function Topbar({ onMenuClick }: TopbarProps) {
  const { dateRange, setDateRange } = useUIStore()
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { signOut, user, userData } = useAuth()
  const pageName = pageNames[location.pathname] || 'Workspace'
  const displayName = userData?.name || user?.displayName || user?.email || 'Account'
  const email = user?.email || ''
  
  const dateRangeLabels = {
    '7D': 'Last 7 days',
    '30D': 'Last 30 days',
    '90D': 'Last 90 days',
  }
  
  return (
    <header className="fixed left-0 right-0 top-0 z-40 border-b border-border bg-background/95 backdrop-blur-xl md:left-16 xl:left-[232px]">
      <div className="flex h-16 w-full items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        {/* Breadcrumb */}
        <div className="flex min-w-0 shrink items-center gap-1 text-slate font-inter text-body-sm sm:gap-2">
          <button type="button" aria-label="Open navigation" onClick={onMenuClick} className="rounded p-1 text-slate hover:bg-white md:hidden"><span className="material-symbols-outlined">menu</span></button>
          <span className="hidden transition-colors hover:text-ink sm:inline">Workspace</span>
          <span className="material-symbols-outlined hidden text-[16px] sm:inline">chevron_right</span>
          <span className="truncate text-title-sm font-semibold text-ink sm:max-w-[180px]">{pageName}</span>
        </div>
        
        {/* Search Bar */}
        <div className="mx-auto hidden min-w-0 max-w-xl flex-1 md:flex">
          <div className="relative flex items-center">
            <span className="material-symbols-outlined text-[18px] text-outline absolute left-3 pointer-events-none">
              search
            </span>
            <input
              className="w-full h-9 pl-9 pr-14 bg-white rounded-lg text-body-sm text-ink placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
              placeholder="Search intelligence, competitor radar, topics..."
              type="text"
              onFocus={() => useUIStore.getState().setSearchOpen(true)}
            />
            <kbd className="absolute right-3 font-mono text-label-sm text-slate bg-surface-container px-1.5 py-0.5 rounded">
              ⌘K
            </kbd>
          </div>
        </div>
        
        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <button
            type="button"
            aria-label="Search workspace"
            onClick={() => useUIStore.getState().setSearchOpen(true)}
            className="rounded-lg p-1.5 text-slate transition-colors hover:bg-surface-container-low hover:text-ink md:hidden"
          >
            <span className="material-symbols-outlined text-[20px]">search</span>
          </button>
          {/* Date Range Picker */}
          <div className="relative">
            <button
              aria-label={`Date range: ${dateRangeLabels[dateRange]}`}
              className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 font-mono text-label-md text-ink shadow-sm transition-colors hover:bg-surface-container-low xl:hidden"
              type="button"
              onClick={() => setShowDatePicker(!showDatePicker)}
            >
              <span className="material-symbols-outlined text-[16px] text-slate">calendar_today</span>
              <span className="hidden sm:inline">{dateRange}</span>
            </button>
            <button
              className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white hover:bg-surface-container-low text-ink font-mono text-label-md shadow-sm transition-colors"
              type="button"
              onClick={() => setShowDatePicker(!showDatePicker)}
            >
              <span className="material-symbols-outlined text-[16px] text-slate">
                calendar_today
              </span>
              <span>{dateRangeLabels[dateRange]}</span>
              <span className="material-symbols-outlined text-[16px] text-slate">
                expand_more
              </span>
            </button>
            
            {showDatePicker && (
              <div className="fixed right-3 top-[4.5rem] z-50 w-64 max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-white p-2 shadow-editorial sm:absolute sm:right-0 sm:top-full sm:mt-2">
                {(['7D', '30D', '90D'] as const).map((range) => (
                  <button
                    key={range}
                    className={cn(
                      'w-full text-left px-3 py-2 rounded-lg text-body-md transition-colors',
                      dateRange === range 
                        ? 'bg-primary-container text-white font-semibold' 
                        : 'text-ink hover:bg-surface-container-low'
                    )}
                    onClick={() => {
                      setDateRange(range)
                      setShowDatePicker(false)
                    }}
                  >
                    {dateRangeLabels[range]}
                  </button>
                ))}
              </div>
            )}
          </div>
          
          {/* Notifications Bell */}
          <Link
            to="/notifications"
            className="relative p-1.5 rounded-lg hover:bg-surface-container-low text-slate hover:text-ink transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
          </Link>
          
          {/* User Menu */}
          <div className="relative">
            <button
              className="flex items-center gap-2 pl-1 hover:opacity-80 transition-opacity"
              onClick={() => setShowUserMenu(!showUserMenu)}
            >
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-white text-[18px]">
                  person
                </span>
              </div>
              <div className="hidden xl:flex flex-col text-left">
                <span className="font-inter text-title-sm text-ink leading-tight">
                  {displayName}
                </span>
                <span className="font-mono text-label-sm text-slate leading-tight">
                  {userData?.role || 'Workspace member'}
                </span>
              </div>
            </button>
            
            {showUserMenu && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-lg shadow-editorial border border-border p-2 z-50">
                <div className="px-3 py-2 border-b border-border mb-2">
                  <p className="text-title-sm text-ink">{displayName}</p>
                  <p className="text-body-sm text-slate">{email}</p>
                </div>
                <Link to="/profile" onClick={() => setShowUserMenu(false)} className="w-full text-left px-3 py-2 rounded-lg text-body-md text-ink hover:bg-surface-container-low transition-colors flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">person</span>
                  <span>Profile</span>
                </Link>
                <Link to="/settings" onClick={() => setShowUserMenu(false)} className="w-full text-left px-3 py-2 rounded-lg text-body-md text-ink hover:bg-surface-container-low transition-colors flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">settings</span>
                  <span>Settings</span>
                </Link>
                <div className="border-t border-border my-2"></div>
                <button onClick={async () => {
                  try {
                    await signOut()
                    setShowUserMenu(false)
                    navigate('/login')
                  } catch (error) {
                    console.error('Sign out failed', error)
                    toast.error('Unable to sign out. Please try again.')
                  }
                }} className="w-full text-left px-3 py-2 rounded-lg text-body-md text-alert hover:bg-alert/10 transition-colors flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

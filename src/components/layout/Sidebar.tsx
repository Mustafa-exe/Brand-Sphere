import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks'

interface NavItem {
  path: string
  label: string
  icon: string
  badge?: string | number
  badgeVariant?: 'preview'
}

interface SidebarProps {
  mobileOpen?: boolean
  onClose?: () => void
}

const navItems: NavItem[] = [
  { path: '/', label: 'Overview', icon: 'dashboard' },
  { path: '/trends', label: 'Trends', icon: 'trending_up' },
  { path: '/competitors', label: 'Competitors', icon: 'radar' },
  { path: '/content', label: 'Content Insights', icon: 'article' },
  { path: '/studio', label: 'AI Studio', icon: 'auto_awesome', badge: 'Preview', badgeVariant: 'preview' },
  { path: '/recommendations', label: 'Recommendations', icon: 'lightbulb' },
  { path: '/reports', label: 'Reports', icon: 'summarize' },
  { path: '/saved', label: 'Saved', icon: 'bookmark' },
  { path: '/notifications', label: 'Notifications', icon: 'notifications' },
  { path: '/profile', label: 'Business Profile', icon: 'domain' },
]

export default function Sidebar({ mobileOpen = false, onClose }: SidebarProps) {
  const location = useLocation()
  const { userData } = useAuth()
  const workspaceName = userData?.workspaceName || 'Workspace'
  
  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }
  
  return (
    <aside className={`fixed left-0 top-0 z-50 flex h-full w-[232px] flex-col justify-between bg-white shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-transform md:w-16 md:translate-x-0 xl:w-[232px] ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      {/* Top Section */}
      <div className="flex flex-col flex-1 min-h-0">
        {/* Logo & Title */}
        <div className="flex items-center gap-2 px-4 pb-2 pt-6 md:justify-center md:px-0 xl:justify-start xl:px-4">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-white text-[18px]">
              bubble_chart
            </span>
          </div>
          <div className="flex min-w-0 flex-col md:hidden xl:flex">
            <span className="font-newsreader text-headline-sm text-ink leading-none tracking-tight">
              Brand Sphere
            </span>
            <span className="font-mono text-label-sm text-slate uppercase tracking-wider mt-0.5">
              Intelligence
            </span>
          </div>
        </div>
        
        {/* Workspace Selector */}
        <div className="px-4 py-1 md:hidden xl:block">
          <div className="w-full flex items-center px-2 py-1.5 rounded-lg bg-surface-container-low text-ink">
            <div className="flex items-center gap-2 truncate">
              <span className="w-2 h-2 rounded-full bg-tertiary shrink-0"></span>
              <span className="font-inter text-title-sm truncate">{workspaceName}</span>
            </div>
          </div>
        </div>
        
        {/* Section Label */}
        <div className="mt-2 px-4 py-1 md:hidden xl:block">
          <div className="font-mono text-label-sm uppercase tracking-wider text-outline px-2 mb-1">
            Workspace Navigation
          </div>
        </div>
        
        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-4 md:px-2 xl:px-4">
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={onClose}
              className={cn(
                'flex items-center justify-between rounded-lg px-2 py-1.5 transition-colors md:justify-center xl:justify-between',
                isActive(item.path)
                  ? 'bg-primary-container text-white font-semibold shadow-sm'
                  : 'text-slate hover:bg-surface-container-low hover:text-ink'
              )}
            >
              <div className="flex items-center gap-2" title={item.label}>
                <span className="material-symbols-outlined text-[18px]">
                  {item.icon}
                </span>
                <span className="text-body-md md:hidden xl:inline">{item.label}</span>
              </div>
              
              {item.badge && (
                <span
                  className={cn(
                    'px-2 py-0.5 rounded text-label-sm font-medium md:hidden xl:inline-flex',
                    item.badgeVariant === 'preview' && 'bg-tertiary-container text-white',
                    !item.badgeVariant && 'bg-surface-container text-slate'
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>
      </div>
      
      {/* Bottom Section */}
      <div className="space-y-2 bg-white p-4 md:p-2 xl:p-4">
        {/* Workspace Info Card */}
        <div className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-3 md:hidden xl:flex">
          <div className="flex items-center justify-between">
            <span className="font-inter text-title-sm text-ink truncate">{workspaceName}</span>
          </div>
        </div>
        
        {/* Settings Link */}
        <Link
          to="/settings"
          className={cn(
            'flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors md:justify-center xl:justify-start',
            location.pathname === '/settings'
              ? 'bg-primary-container text-white'
              : 'text-slate hover:bg-surface-container-low hover:text-ink'
          )}
        >
          <span className="material-symbols-outlined text-[18px]">settings</span>
          <span className="text-body-md md:hidden xl:inline">Platform Settings</span>
        </Link>
      </div>
    </aside>
  )
}

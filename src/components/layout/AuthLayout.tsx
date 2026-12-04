import { ReactNode } from 'react'

interface AuthLayoutProps {
  children: ReactNode
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-white text-[22px]">
              bubble_chart
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-newsreader text-headline-md text-ink leading-none tracking-tight">
              Brand Sphere
            </span>
            <span className="font-mono text-label-sm text-slate uppercase tracking-wider">
              Intelligence Platform
            </span>
          </div>
        </div>
        
        {/* Auth Form */}
        {children}
      </div>
    </div>
  )
}

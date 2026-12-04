import { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface ChipProps extends HTMLAttributes<HTMLDivElement> {
  active?: boolean
  interactive?: boolean
}

export default function Chip({ 
  className, 
  active = false, 
  interactive = false, 
  children, 
  ...props 
}: ChipProps) {
  return (
    <div
      className={cn(
        'inline-flex items-center px-2.5 py-1 text-label-sm rounded-control transition-colors',
        interactive && 'cursor-pointer',
        active 
          ? 'bg-ink text-white border border-ink' 
          : 'bg-border-light/50 text-ink border border-border-light',
        interactive && !active && 'hover:bg-border-light hover:border-slate',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

import { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'positive' | 'negative' | 'primary'
}

export default function Badge({ 
  className, 
  variant = 'default', 
  children, 
  ...props 
}: BadgeProps) {
  const variants = {
    default: 'bg-border-light/50 text-ink',
    positive: 'bg-positive/10 text-positive',
    negative: 'bg-alert/10 text-alert',
    primary: 'bg-primary/10 text-primary',
  }
  
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 text-label-sm rounded-control font-medium',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}

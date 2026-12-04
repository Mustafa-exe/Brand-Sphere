import { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hover?: boolean
}

export default function Card({ 
  className, 
  hover = false, 
  children, 
  ...props 
}: CardProps) {
  return (
    <div
      className={cn(
        'bg-white border border-border rounded-card p-4',
        hover && 'transition-shadow hover:shadow-editorial cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

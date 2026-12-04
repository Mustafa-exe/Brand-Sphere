import { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import Badge from './Badge'

interface MetricCardProps {
  label: string
  value: string | number
  delta?: number
  deltaLabel?: string
  icon?: string
  trend?: ReactNode
  className?: string
}

export default function MetricCard({
  label,
  value,
  delta,
  deltaLabel,
  icon,
  trend,
  className,
}: MetricCardProps) {
  return (
    <div className={cn('bg-white border border-border rounded-card p-4', className)}>
      <div className="flex items-start justify-between mb-3">
        <p className="text-label-sm text-slate uppercase">{label}</p>
        {icon && (
          <span className="material-symbols-outlined text-slate text-lg">
            {icon}
          </span>
        )}
      </div>
      
      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-data-metric font-mono text-ink">{value}</span>
        {delta !== undefined && (
          <Badge variant={delta >= 0 ? 'positive' : 'negative'}>
            {delta >= 0 ? '+' : ''}{delta}%
          </Badge>
        )}
      </div>
      
      {deltaLabel && (
        <p className="text-body-sm text-slate">{deltaLabel}</p>
      )}
      
      {trend && <div className="mt-3">{trend}</div>}
    </div>
  )
}

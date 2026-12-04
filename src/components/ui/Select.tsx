import { SelectHTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: string
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, children, ...props }, ref) => {
    return (
      <div className="w-full">
        <select
          ref={ref}
          className={cn(
            'w-full h-9 px-3 bg-white border rounded-control text-body-md text-ink',
            'focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary',
            'transition-colors appearance-none cursor-pointer',
            error ? 'border-alert' : 'border-border-light',
            className
          )}
          {...props}
        >
          {children}
        </select>
        {error && (
          <p className="mt-1 text-body-sm text-alert">{error}</p>
        )}
      </div>
    )
  }
)

Select.displayName = 'Select'

export default Select

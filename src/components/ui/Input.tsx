import { InputHTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <div className="w-full">
        <input
          ref={ref}
          className={cn(
            'w-full h-9 px-3 bg-white border rounded-control text-body-md text-ink',
            'placeholder:text-slate focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary',
            'transition-colors',
            error ? 'border-alert' : 'border-border-light',
            className
          )}
          {...props}
        />
        {error && (
          <p className="mt-1 text-body-sm text-alert">{error}</p>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'

export default Input

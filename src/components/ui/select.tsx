import type { ComponentProps } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Select({ className, compact = false, ...props }: ComponentProps<'select'> & { compact?: boolean }) {
  return <div className="relative min-w-0">
    <select
      data-slot="select"
      className={cn(
        'block h-9 w-full min-w-0 appearance-none rounded-[8pt] border-[0.75pt] border-input bg-white ps-3 pe-10 text-sm shadow-[var(--shadow-control)] outline-none',
        'focus-visible:border-primary focus-visible:ring-[2.25pt] focus-visible:ring-primary/20 disabled:opacity-50 forced-colors:appearance-auto',
        className,
      )}
      {...props}
    />
    <span aria-hidden="true" className={cn("pointer-events-none absolute inset-y-0 flex items-center text-muted-foreground forced-colors:hidden", compact ? "end-1" : "end-3")}>
      <ChevronDown className={compact ? "size-3" : "size-4"} />
    </span>
  </div>
}

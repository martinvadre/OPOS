import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function PillSelector<Value extends string | null>({ options, value, onChange, label, className, variant = 'pill' }: {
  options: readonly { value: Value; label: string; icon?: ReactNode }[]
  value: Value
  onChange: (value: Value) => void
  label: string
  className?: string
  variant?: 'pill' | 'segmented'
}) {
  const nav = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number }>()
  const segmented = variant === 'segmented'

  useLayoutEffect(() => {
    const element = nav.current
    const active = element?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if (!element || !active) return
    const measure = () => setPill({ left: active.offsetLeft, width: active.offsetWidth })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element); observer.observe(active)
    const padding = parseFloat(getComputedStyle(element).paddingLeft)
    const left = active.offsetLeft - padding, right = active.offsetLeft + active.offsetWidth + padding
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (left < element.scrollLeft) element.scrollTo({ left, behavior: reducedMotion ? 'instant' : 'smooth' })
    else if (right > element.scrollLeft + element.clientWidth) element.scrollTo({ left: right - element.clientWidth, behavior: reducedMotion ? 'instant' : 'smooth' })
    return () => observer.disconnect()
  }, [value, options, variant])

  return <nav ref={nav} aria-label={label} className={cn(
    "relative flex min-w-0 max-w-full items-center overflow-x-auto p-1",
    segmented ? "h-11 rounded-[10pt] bg-[#eef1f6]" : "h-[calc(var(--radius-card)*2)] rounded-full bg-[#eef1f6]",
    className,
  )}>
    <span aria-hidden="true" className={cn(
      "pointer-events-none absolute top-1/2 -translate-y-1/2 bg-white shadow-[var(--shadow-control)] transition-[left,width] duration-250 ease-in-out motion-reduce:transition-none",
      segmented ? "h-9 rounded-[8pt]" : "h-[26pt] rounded-full",
    )} style={{ left: pill?.left ?? 0, width: pill?.width ?? 0 }} />
    {options.map(option => <Button key={option.value === null ? 'all' : `value:${option.value}`} size="sm" variant="ghost" className={cn(
      "relative z-10 shrink-0 transition-colors duration-250 ease-in-out motion-reduce:transition-none hover:bg-transparent hover:text-primary-ink focus-visible:text-primary-ink",
      segmented ? "h-9 gap-1.5 rounded-[8pt] px-3 text-sm font-medium [&_svg]:size-4" : "h-[26pt] rounded-full px-4",
      value === option.value ? 'text-accent-foreground' : 'text-muted-foreground',
    )} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.icon}{option.label}</Button>)}
  </nav>
}


export function CategorySelector({ categories, value, onChange }: { categories: string[]; value: string | null; onChange: (value: string | null) => void }) {
  const options = [null, ...categories].map(category => ({ value: category, label: category === null ? 'All' : category || 'Uncategorized' }))
  return <PillSelector options={options} value={value} onChange={onChange} label="Menu categories" />
}

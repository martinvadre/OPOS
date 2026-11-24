import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function PillSelector<Value extends string | null>({ options, value, onChange, label, className }: {
  options: readonly { value: Value; label: string }[]
  value: Value
  onChange: (value: Value) => void
  label: string
  className?: string
}) {
  const nav = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number }>()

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
  }, [value, options])

  return <nav ref={nav} aria-label={label} className={cn("relative flex h-[calc(var(--radius-card)*2)] min-w-0 max-w-full items-center overflow-x-auto rounded-full bg-[#f0f1f3] p-1", className)}>
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 h-[26pt] -translate-y-1/2 rounded-full bg-background shadow-xs transition-[left,width] duration-250 ease-in-out motion-reduce:transition-none" style={{ left: pill?.left ?? 0, width: pill?.width ?? 0 }} />
    {options.map(option => <Button key={option.value === null ? 'all' : `value:${option.value}`} size="sm" variant="ghost" className={`relative z-10 h-[26pt] shrink-0 rounded-full px-4 transition-colors duration-250 ease-in-out motion-reduce:transition-none hover:bg-transparent hover:text-primary-ink focus-visible:text-primary-ink ${value === option.value ? 'text-accent-foreground' : 'text-muted-foreground'}`} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</Button>)}
  </nav>
}


export function CategorySelector({ categories, value, onChange }: { categories: string[]; value: string | null; onChange: (value: string | null) => void }) {
  const options = [null, ...categories].map(category => ({ value: category, label: category === null ? 'All' : category || 'Uncategorized' }))
  return <PillSelector options={options} value={value} onChange={onChange} label="Menu categories" />
}

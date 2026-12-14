import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, CircleAlert, CircleCheck, CircleX, Loader2, Lock, X } from 'lucide-react'
import { amountForCurrency, currencyChoiceVisible, currencyCodes, formatStripeAmount, formatStripePrice, priceInCurrency, segmentStep } from './billing-money'
import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card'

export type BillingState = 'none' | 'incomplete' | 'trial' | 'ending' | 'active' | 'past_due' | 'expired'
export type ShopBilling = {
  enabled: boolean
  enforce: boolean
  state: BillingState
  status: string
  manage: boolean
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: number | null
  trialEnd: number | null
  daysLeft: number | null
  locked: boolean
  plan: PlanInterval | null
  currency: string | null
}
export type StripePrice = {
  amount: number
  currency: string
  interval: 'day' | 'week' | 'month' | 'year'
  intervalCount: number
  currencies?: { currency: string; amount: number }[]
}
export type PriceCatalog = { monthly: StripePrice; yearly: StripePrice | null; trialDays: number }
export type PlanInterval = 'month' | 'year'
type Request = <T>(route: string, method?: string, payload?: unknown) => Promise<T>
type OpenKind = 'checkout' | 'portal'

export { formatStripeAmount, formatStripePrice }

export function yearlySavings(monthly: StripePrice, yearly: StripePrice, currency = monthly.currency) {
  const monthAmount = amountForCurrency(monthly, currency)
  const yearAmount = amountForCurrency(yearly, currency)
  if (monthAmount == null || yearAmount == null) return null
  const saved = monthAmount * 12 - yearAmount
  return saved > 0 ? saved : null
}

export function billingDate(seconds: number) {
  return new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function dayCount(days: number) {
  if (days <= 0) return 'today'
  return days === 1 ? '1 day' : `${days} days`
}

export function billingBannerKind(billing: ShopBilling | null | undefined) {
  if (!billing?.enabled) return null
  if (billing.state === 'past_due') return 'past_due' as const
  if (billing.state === 'ending' && billing.daysLeft != null && billing.daysLeft <= 3) return 'ending' as const
  if (billing.state === 'trial' && billing.daysLeft != null && billing.daysLeft <= 3) return 'trial' as const
  if (billing.state === 'expired') return 'expired' as const
  return null
}

const stripeFailure = {
  checkout: "Couldn't open checkout. Check your connection and try again.",
  portal: "Couldn't open billing. Try again in a moment.",
} as const

function bannerMessage(kind: NonNullable<ReturnType<typeof billingBannerKind>>, billing: ShopBilling) {
  const end = billing.state === 'trial' ? billing.trialEnd || billing.currentPeriodEnd : billing.currentPeriodEnd
  const date = end ? billingDate(end) : ''
  const when = billing.daysLeft == null ? '' : dayCount(billing.daysLeft)
  if (kind === 'past_due') return 'Payment failed. Update your payment method to keep your plan active.'
  if (kind === 'expired') return 'Your plan has expired. Subscribe to continue with OPOS.'
  if (!date || !when) return kind === 'trial' ? 'Your free trial ends soon.' : 'Your plan ends soon. Resume it to keep your plan.'
  if (kind === 'trial') return when === 'today' ? `Your free trial ends today (${date}).` : `Your free trial ends in ${when} (${date}).`
  return when === 'today'
    ? `Your plan ends today (${date}). Resume it to keep your plan.`
    : `Your plan ends in ${when} (${date}). Resume it to keep your plan.`
}

function badgeLabel(state: BillingState) {
  if (state === 'trial') return 'Free trial'
  if (state === 'active') return 'Active'
  if (state === 'past_due') return 'Payment failed'
  if (state === 'ending') return 'Canceled'
  if (state === 'expired') return 'Expired'
  return 'No plan'
}

function BillingBadge({ state }: { state: BillingState }) {
  const variant = state === 'active' ? 'default' : state === 'past_due' ? 'destructive' : state === 'ending' ? 'outline' : 'secondary'
  return <Badge variant={variant} className={`rounded-full ${state === 'trial' ? 'bg-sidebar-accent text-primary-ink' : ''}`}>{badgeLabel(state)}</Badge>
}

function useStripePrice(request: Request, enabled: boolean) {
  const requestRef = useRef(request)
  requestRef.current = request
  const [catalog, setCatalog] = useState<PriceCatalog | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(enabled)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let current = true
    setLoading(true)
    setFailed(false)
    requestRef.current<PriceCatalog>('billing/price')
      .then(next => { if (current) setCatalog(next) })
      .catch(() => { if (current) setFailed(true) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [enabled, attempt])

  return { catalog, failed, loading, retry: () => setAttempt(value => value + 1) }
}

function useStripeRedirect(request: Request) {
  const requestRef = useRef(request)
  requestRef.current = request
  const [opening, setOpening] = useState<OpenKind | null>(null)
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const reset = () => { setOpening(null); setSlow(false) }
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  async function open(kind: OpenKind, payload?: unknown) {
    setOpening(kind)
    setError('')
    setSlow(false)
    const slowTimer = window.setTimeout(() => setSlow(true), 1000)
    const failTimer = window.setTimeout(() => {
      setOpening(null)
      setError(stripeFailure[kind])
    }, 10000)
    try {
      const result = await requestRef.current<{ url: string }>(kind === 'checkout' ? 'billing/checkout' : 'billing/portal', 'POST', payload ?? {})
      const url = new URL(result.url)
      if (url.protocol !== 'https:' || (url.hostname !== 'checkout.stripe.com' && url.hostname !== 'billing.stripe.com')) throw new Error('stripe')
      window.location.assign(url.toString())
    } catch {
      window.clearTimeout(failTimer)
      setOpening(null)
      setError(stripeFailure[kind])
    } finally {
      window.clearTimeout(slowTimer)
    }
  }

  return { opening, slow, error, open }
}

function RedirectNote({ opening, slow, error }: { opening: OpenKind | null; slow: boolean; error: string }) {
  return <>
    {error && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0" />{error}</p>}
    {slow && opening && <p role="status" className="text-center text-sm text-muted-foreground"><span>Taking you to Stripe…</span> <span>Please don't close this page.</span></p>}
  </>
}

function SegmentedControl({ label, value, options, onChange }: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const nextIndex = segmentStep(options.findIndex(option => option.value === value), options.length, event.key)
    if (nextIndex === options.findIndex(option => option.value === value) && event.key !== 'Home' && event.key !== 'End') return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = options[nextIndex]
    onChange(next.value)
    buttons.current.get(next.value)?.focus()
  }
  return <div role="radiogroup" aria-label={label} className="flex h-11 rounded-[8pt] border border-border bg-[#f6f8fc] p-1" onKeyDown={onKeyDown}>
    {options.map(option => {
      const checked = option.value === value
      return <button key={option.value} ref={node => { if (node) buttons.current.set(option.value, node); else buttons.current.delete(option.value) }} type="button" role="radio" aria-checked={checked} tabIndex={checked ? 0 : -1} className={`min-w-0 flex-1 rounded-[6pt] text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${checked ? 'bg-white font-bold text-primary shadow-sm' : 'bg-transparent text-muted-foreground'}`} onClick={() => onChange(option.value)}>{option.label}</button>
    })}
  </div>
}

function PriceLine({ price, loading }: { price: StripePrice | null; loading: boolean }) {
  if (loading) return <div role="status" aria-label="Loading price…" className="h-10 w-40 animate-pulse rounded-md bg-muted" />
  if (!price) return null
  return <p className="text-4xl font-bold tracking-tight"><span translate="no">{formatStripePrice(price).replace(/ \/ .+$/, '')}</span> <span className="text-base font-medium text-muted-foreground">{price.intervalCount === 1 ? `/ ${price.interval}` : `/ ${price.intervalCount} ${price.interval}s`}</span></p>
}

function ActionButton({ children, variant = 'default', disabled, busy, onClick, className = '' }: {
  children: ReactNode; variant?: 'default' | 'outline' | 'link'; disabled?: boolean; busy?: boolean; onClick: () => void; className?: string
}) {
  return <Button type="button" variant={variant} className={`h-11 ${variant === 'link' ? '' : 'w-full md:w-auto'} ${className}`} disabled={disabled} aria-busy={busy || undefined} onClick={onClick}>{busy && <Loader2 className="animate-spin" aria-hidden="true" />}{children}</Button>
}

export function BillingBanner({ billing, request }: { billing: ShopBilling; request: Request }) {
  const kind = billingBannerKind(billing)
  const [hidden, setHidden] = useState(false)
  const redirect = useStripeRedirect(request)
  if (!kind || hidden) return null
  const dismissible = kind !== 'past_due'
  const storageKey = `opos-billing-banner:${kind}:${new Date().toDateString()}`
  if (dismissible && sessionStorage.getItem(storageKey)) return null
  const message = bannerMessage(kind, billing)
  return <div role={kind === 'past_due' ? 'alert' : 'status'} className={`relative flex w-full flex-col gap-2 border-b px-inset py-3 text-sm font-medium md:flex-row md:flex-wrap md:items-center ${kind === 'past_due' ? 'border-destructive/40 bg-background text-destructive' : 'border-border bg-sidebar-accent text-primary-ink'}`}>
    <CircleAlert className="size-[13.5pt] shrink-0" />
    <p className={`min-w-0 flex-1 ${dismissible ? 'pe-11 md:pe-2' : 'md:pe-2'}`}>{message}</p>
    {kind === 'expired' ? <ActionButton onClick={() => { window.dispatchEvent(new CustomEvent('opos-billing-plans')) }} disabled={!!redirect.opening}>Subscribe again</ActionButton>
      : <ActionButton variant={kind === 'trial' ? 'outline' : 'default'} busy={redirect.opening === 'portal'} disabled={!!redirect.opening} onClick={() => void redirect.open('portal')}>{redirect.opening === 'portal' ? 'Opening billing…' : kind === 'past_due' ? 'Update payment' : kind === 'ending' ? 'Resume plan' : 'Manage billing'}</ActionButton>}
    {dismissible && <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1 size-11 md:static" aria-label="Dismiss" onClick={() => { sessionStorage.setItem(storageKey, '1'); setHidden(true) }}><X /></Button>}
    {redirect.error && <p role="alert" className="w-full basis-full text-sm text-destructive">{redirect.error}</p>}
  </div>
}

function catalogPrice(catalog: PriceCatalog | null, plan: PlanInterval | null) {
  if (!catalog || !plan) return null
  return plan === 'year' ? catalog.yearly : catalog.monthly
}

export function BillingCard({ billing, request, onPlans }: { billing: ShopBilling; request: Request; onPlans: () => void }) {
  const showPrice = billing.state === 'trial' || billing.state === 'ending' || billing.state === 'active' || billing.state === 'past_due'
  const { catalog, failed, loading, retry } = useStripePrice(request, showPrice)
  const redirect = useStripeRedirect(request)
  const end = billing.currentPeriodEnd ? billingDate(billing.currentPeriodEnd) : ''
  const trialEnd = billing.trialEnd || billing.currentPeriodEnd
  const listed = catalogPrice(catalog, billing.plan)
  const price = listed ? priceInCurrency(listed, billing.currency) : null
  const priced = price ? formatStripePrice(price) : ''
  const days = billing.daysLeft
  return <Card className="gap-inset border-0 bg-background p-inset shadow-sm">
    <CardHeader className="flex flex-row items-center justify-between gap-3 px-0">
      <CardTitle>Billing</CardTitle>
      <BillingBadge state={billing.state} />
    </CardHeader>
    <CardContent className="space-y-3 px-0">
      {billing.state === 'none' && <p className="text-sm text-muted-foreground">Your shop doesn't have an active plan.</p>}
      {billing.state === 'incomplete' && <p className="text-sm text-muted-foreground">Your last checkout wasn't completed. You haven't been charged.</p>}
      {billing.state === 'trial' && <>
        {days != null && <p className="font-semibold">{days <= 0 ? 'Ends today' : `${days} day${days === 1 ? '' : 's'} left`}</p>}
        {trialEnd && price && <p className="text-sm text-muted-foreground">{`Your free trial ends on ${billingDate(trialEnd)}. After that it's ${priced}.`}</p>}
      </>}
      {(billing.state === 'active' || billing.state === 'ending' || billing.state === 'past_due') && price && <p className="font-semibold">{`OPOS · ${priced}`}</p>}
      {billing.state === 'active' && end && <p className="text-sm text-muted-foreground">{`Renews on ${end}`}</p>}
      {billing.state === 'ending' && end && <p className="text-sm text-muted-foreground">{`Your plan ends on ${end}. You can keep using OPOS until then.`}</p>}
      {billing.state === 'past_due' && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0" />We couldn't collect your last payment. Update your payment method to keep your plan active.</p>}
      {billing.state === 'expired' && end && <p className="text-sm text-muted-foreground">{`Your plan ended on ${end}.`}</p>}
      {billing.state === 'expired' && !end && <p className="text-sm text-muted-foreground">Your plan has expired. Subscribe to continue with OPOS.</p>}
      {failed && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>Couldn't load the price. Check your connection and try again.</span> <Button type="button" variant="link" className="h-11 px-0" onClick={retry}>Retry</Button></p>}
      {loading && showPrice && <div role="status" aria-label="Loading price…" className="h-10 w-40 animate-pulse rounded-md bg-muted" />}
      <div className="flex flex-col gap-2 md:flex-row">
        {billing.state === 'none' && <ActionButton onClick={onPlans}>View plans</ActionButton>}
        {billing.state === 'incomplete' && <ActionButton onClick={onPlans}>Subscribe</ActionButton>}
        {billing.state === 'past_due' && <ActionButton busy={redirect.opening === 'portal'} disabled={!!redirect.opening} onClick={() => void redirect.open('portal')}>{redirect.opening === 'portal' ? 'Opening billing…' : 'Update payment'}</ActionButton>}
        {billing.state === 'ending' && <ActionButton busy={redirect.opening === 'portal'} disabled={!!redirect.opening} onClick={() => void redirect.open('portal')}>{redirect.opening === 'portal' ? 'Opening billing…' : 'Resume plan'}</ActionButton>}
        {billing.state === 'expired' && <ActionButton onClick={onPlans}>Subscribe again</ActionButton>}
        {billing.manage && billing.state !== 'none' && billing.state !== 'incomplete' && <ActionButton variant="outline" busy={redirect.opening === 'portal'} disabled={!!redirect.opening} onClick={() => void redirect.open('portal')}>{redirect.opening === 'portal' ? 'Opening billing…' : 'Manage billing'}</ActionButton>}
      </div>
      <RedirectNote opening={redirect.opening} slow={redirect.slow} error={redirect.error} />
    </CardContent>
  </Card>
}

export function PlanPicker({ request, onBack, initialInterval = 'month', initialCurrency = '' }: {
  request: Request
  onBack: () => void
  initialInterval?: PlanInterval
  initialCurrency?: string
}) {
  const { catalog, failed, loading, retry } = useStripePrice(request, true)
  const [interval, setInterval] = useState<PlanInterval>(initialInterval)
  const [currency, setCurrency] = useState(initialCurrency)
  const redirect = useStripeRedirect(request)
  const yearly = catalog?.yearly ?? null
  const listed = interval === 'year' && yearly ? yearly : catalog?.monthly ?? null
  const codes = listed ? currencyCodes(listed) : []
  const fallback = codes.includes('thb') ? 'thb' : codes[0] ?? ''
  const selected = codes.includes(currency) ? currency : fallback
  const price = listed && selected ? priceInCurrency(listed, selected) : listed
  const saved = catalog?.monthly && yearly && selected ? yearlySavings(catalog.monthly, yearly, selected) : null
  const savings = saved != null && price ? `Save ${formatStripeAmount(saved, price.currency)} a year` : ''
  const currencyOptions = ['thb', 'usd'].filter(code => codes.includes(code)).map(code => ({ value: code, label: code.toUpperCase() }))
  return <div className="mx-auto w-full max-w-[420pt] space-y-3">
    <Button type="button" variant="link" className="h-11 px-0" onClick={onBack}><ArrowLeft /> Back to Settings</Button>
    <div className="space-y-2">
      <h1 className="text-[21pt] font-bold leading-tight tracking-tight">Choose your plan</h1>
      <p className="text-sm text-muted-foreground">One plan for your whole shop. Manage or cancel it any time from Settings → Billing.</p>
    </div>
    <Card className="gap-inset border-0 bg-background p-inset shadow-sm">
      <CardContent className="space-y-3 px-0">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">{interval === 'year' ? 'OPOS Yearly' : 'OPOS Monthly'}</p>
          {!!catalog?.trialDays && <Badge className="rounded-full bg-sidebar-accent text-primary-ink">Free trial</Badge>}
        </div>
        <PriceLine price={price} loading={loading} />
        {savings && <p className="text-sm text-muted-foreground">{savings}</p>}
        {currencyChoiceVisible(currencyOptions.map(option => option.value)) && <SegmentedControl label="Currency" value={selected} options={currencyOptions} onChange={setCurrency} />}
        {yearly && <SegmentedControl label="Plan length" value={interval} options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} onChange={value => setInterval(value as PlanInterval)} />}
        {/* TODO(Martin): "What's included" copy is not approved, so the list is omitted. */}
        {failed && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>Couldn't load the price. Check your connection and try again.</span></p>}
        {failed && <Button type="button" variant="outline" className="h-11" onClick={retry}>Retry</Button>}
        <Button type="button" className="h-11 w-full" disabled={loading || failed || !price || !selected || !!redirect.opening} aria-busy={redirect.opening === 'checkout' || undefined} onClick={() => void redirect.open('checkout', { interval, currency: selected })}>{redirect.opening === 'checkout' && <Loader2 className="animate-spin" aria-hidden="true" />}{redirect.opening === 'checkout' ? 'Opening secure checkout…' : redirect.error ? 'Try again' : 'Subscribe'}</Button>
        <p className="text-center text-xs text-muted-foreground">You'll be taken to Stripe's secure checkout. OPOS never sees your card details.</p>
        <RedirectNote opening={redirect.opening} slow={redirect.slow} error={redirect.error} />
      </CardContent>
    </Card>
    <div className="text-center"><Button type="button" variant="link" className="h-11" onClick={onBack}>Not now</Button></div>
  </div>
}

export function BillingResult({ kind, onPos, onBilling, onPlans }: {
  kind: 'success' | 'confirming' | 'cancelled'
  onPos: () => void
  onBilling: () => void
  onPlans: () => void
}) {
  return <Card className="mx-auto w-full max-w-[360pt] gap-inset border-0 bg-background p-inset text-center shadow-sm">
    <CardContent className="space-y-3 px-0">
      <span className={`mx-auto grid size-[48pt] place-items-center rounded-full ${kind === 'confirming' ? 'bg-sidebar-accent text-primary-ink' : 'bg-muted text-primary-ink'}`}>
        {kind === 'success' && <CircleCheck className="size-8" />}
        {kind === 'confirming' && <Loader2 className="size-8 animate-spin" />}
        {kind === 'cancelled' && <CircleX className="size-8 text-muted-foreground" />}
      </span>
      <h1 className="text-2xl font-bold">{kind === 'success' ? "You're subscribed" : kind === 'confirming' ? 'Confirming your payment…' : 'Checkout cancelled'}</h1>
      <p className="text-sm text-muted-foreground">{kind === 'cancelled' ? "You haven't been charged. You can subscribe whenever you're ready." : kind === 'confirming' ? 'This usually takes a few seconds. You can keep this page open.' : 'Thanks! Your plan is active. It can take a few seconds to show up in Settings.'}</p>
      {kind === 'success' && <div className="flex flex-col gap-2"><Button type="button" className="h-11 w-full" onClick={onPos}>Back to OPOS</Button><Button type="button" variant="outline" className="h-11 w-full" onClick={onBilling}>View billing</Button></div>}
      {kind === 'cancelled' && <div className="flex flex-col gap-2"><Button type="button" className="h-11 w-full" onClick={onPlans}>Try again</Button><Button type="button" variant="outline" className="h-11 w-full" onClick={onBilling}>Back to Settings</Button></div>}
    </CardContent>
  </Card>
}

export function BillingLock({ request, onSignOut }: { request: Request; onSignOut: () => void }) {
  const redirect = useStripeRedirect(request)
  return <Card className="mx-auto w-full max-w-[390pt] gap-inset border-0 bg-background p-inset text-center shadow-sm">
    <CardContent className="space-y-3 px-0">
      <span className="mx-auto grid size-[48pt] place-items-center rounded-full bg-muted text-muted-foreground"><Lock className="size-8" /></span>
      <h1 className="text-2xl font-bold">Your plan has expired</h1>
      <p className="text-sm text-muted-foreground">Some parts of OPOS are paused until you subscribe again.</p>
      <div className="grid gap-3 text-left md:grid-cols-2">
        <div className="space-y-2"><p className="text-sm font-semibold">Still works</p><p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">TBD by Martin</p></div>
        <div className="space-y-2"><p className="text-sm font-semibold">Paused</p><p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">TBD by Martin</p></div>
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" className="h-11 w-full" disabled={!!redirect.opening} aria-busy={redirect.opening === 'checkout' || undefined} onClick={() => window.dispatchEvent(new CustomEvent('opos-billing-plans'))}>{redirect.opening === 'checkout' ? 'Opening secure checkout…' : 'Subscribe again'}</Button>
        <Button type="button" variant="outline" className="h-11 w-full" disabled={!!redirect.opening} aria-busy={redirect.opening === 'portal' || undefined} onClick={() => void redirect.open('portal')}>{redirect.opening === 'portal' && <Loader2 className="animate-spin" aria-hidden="true" />}{redirect.opening === 'portal' ? 'Opening billing…' : 'Manage billing'}</Button>
        <Button type="button" variant="link" className="h-11 w-full" onClick={onSignOut}>Sign out</Button>
      </div>
      <RedirectNote opening={redirect.opening} slow={redirect.slow} error={redirect.error} />
    </CardContent>
  </Card>
}

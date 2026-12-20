import { useEffect, useState } from 'react'
import { ArrowLeft, ChartNoAxesColumn, Package, ShoppingCart, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardFooter, CardHeader } from '@/components/ui/card'

const prices = {
  THB: { monthly: '฿339', yearly: '฿3,390', yearlySavings: '฿678' },
  USD: { monthly: 'US$10', yearly: 'US$99', yearlySavings: 'US$21' },
} as const
const billingRegionCookie = 'opos-billing-region'

function getBillingRegion() {
  const saved = document.cookie.split('; ').find(cookie => cookie.startsWith(`${billingRegionCookie}=`))?.split('=')[1]
  if (saved === 'TH' || saved === 'OTHER') return saved

  // The local preview has no IP geolocation. Use the browser's time zone and locale.
  const thaiTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Bangkok'
  const locale = new Intl.Locale(navigator.language)
  return thaiTimeZone || locale.region === 'TH' || (!locale.region && locale.language === 'th') ? 'TH' : 'OTHER'
}

const included = [
  { icon: ShoppingCart, title: 'Point of sale', description: 'Take orders and accept cash or PromptPay.' },
  { icon: Package, title: 'Menu and stock', description: 'Manage your menu and track ingredients as you sell.' },
  { icon: ChartNoAxesColumn, title: 'Sales reports', description: 'Review sales, costs, and profit.' },
  { icon: Store, title: 'Branches and registers', description: 'Manage this store’s branches and paired devices.' },
]

export function PaymentPreview() {
  const [billingRegion, setBillingRegion] = useState(getBillingRegion)
  const currency = billingRegion === 'TH' ? 'THB' : 'USD'
  const otherCurrency = currency === 'THB' ? 'USD' : 'THB'

  useEffect(() => {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${billingRegionCookie}=${billingRegion}; Max-Age=2592000; Path=/; SameSite=Lax${secure}`
  }, [billingRegion])

  return (
    <main className="min-h-svh bg-app-background px-inset pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-[960px] pt-3 md:pt-9">
        <Button asChild variant="ghost" className="min-h-11 px-3">
          <a href="/manage"><ArrowLeft aria-hidden="true" /> Back to OPOS</a>
        </Button>
        <header className="mt-5 flex flex-wrap items-end justify-between gap-inset">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Activate your store</h1>
            <p className="mt-2 text-base text-muted-foreground">
              One subscription covers your store, its branches, and its registers.
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Billing currency</span>
            <span className="font-medium">{currency}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="bg-transparent shadow-none"
              aria-label={`Switch billing currency to ${otherCurrency}`}
              onClick={() => setBillingRegion(otherCurrency === 'THB' ? 'TH' : 'OTHER')}
            >
              Switch to {otherCurrency}
            </Button>
          </div>
        </header>

        <section aria-label="Subscription plans" className="mt-6 grid grid-cols-2 gap-2 sm:gap-inset">
          {(['monthly', 'yearly'] as const).map(period => {
            const yearly = period === 'yearly'
            return (
              <Card key={period} className="min-w-0 gap-3 border border-border bg-background p-3 shadow-sm sm:gap-5 sm:p-5 md:p-6">
                <CardHeader className="gap-2 px-0 sm:gap-3">
                  <h2 className="text-lg font-semibold">{yearly ? 'Yearly' : 'Monthly'}</h2>
                  <p aria-live="polite" className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2">
                    <strong className="text-2xl leading-none tracking-tight tabular-nums sm:text-4xl">{prices[currency][period]}</strong>
                    <span className="text-xs text-muted-foreground sm:text-sm">per store per {yearly ? 'year' : 'month'}</span>
                  </p>
                  {yearly && <p className="text-xs font-medium text-primary-ink sm:text-sm">Save {prices[currency].yearlySavings} a year<span className="hidden sm:inline"> compared with monthly billing</span>.</p>}
                </CardHeader>
                <CardFooter className="mt-auto px-0">
                  <Button className="min-h-11 w-full px-2 text-xs sm:text-sm" aria-describedby="checkout-preview-status" disabled>
                    {yearly ? 'Choose yearly' : 'Choose monthly'}
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </section>
        <p id="checkout-preview-status" className="mt-3 text-sm text-muted-foreground">Checkout is unavailable in this preview.</p>

        <section aria-labelledby="plan-includes" className="mt-8">
          <h2 id="plan-includes" className="text-base font-semibold">What’s included</h2>
          <ul className="mt-3 grid gap-inset sm:grid-cols-2">
            {included.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary-ink">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}

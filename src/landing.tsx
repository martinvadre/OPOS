import { ArrowRight, ChartNoAxesColumn, Package, ShoppingCart } from 'lucide-react'
import cocoa from '@/assets/cocoa.png'
import thaiTea from '@/assets/thai-tea.png'
import { Button } from '@/components/ui/button'

const features = [
  { icon: ShoppingCart, title: 'Checkout', description: 'Take orders, apply promotions, and accept cash or PromptPay.' },
  { icon: Package, title: 'Stock', description: 'Track ingredients and packaging as you sell.' },
  { icon: ChartNoAxesColumn, title: 'Sales reports', description: 'See what sold and review your costs and profit.' },
]

export function LandingPage() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[900pt] items-center justify-between gap-3 px-inset py-3 sm:px-8">
          <a href="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-md text-lg font-extrabold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-ring">
            <span aria-hidden="true" className="size-8 shrink-0 bg-primary mask-[url(/assets/opos-sidebar.png)] mask-contain mask-center mask-no-repeat" />
            OPOS
          </a>
          <Button asChild variant="outline"><a href="/manage">Sign in</a></Button>
        </div>
      </header>

      <main className="mx-auto max-w-[900pt] px-inset py-8 sm:px-8 sm:py-12">
        <section className="grid items-center gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12" aria-labelledby="landing-title">
          <div>
            <h1 id="landing-title" className="max-w-[18ch] text-4xl leading-[1.06] font-bold tracking-tight sm:text-5xl lg:text-6xl">
              Run your shop with OPOS
            </h1>
            <p className="mt-4 max-w-[42ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              Take orders, track stock, and see how your store is doing from one point of sale.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg"><a href="/manage">Store sign-in <ArrowRight /></a></Button>
              <Button asChild size="lg" variant="outline"><a href="/pos"><ShoppingCart /> Open register</a></Button>
            </div>
          </div>

          <div aria-hidden="true" className="relative isolate grid min-h-[15rem] grid-cols-2 items-center gap-3 overflow-hidden rounded-card bg-primary px-5 pt-8 pb-6 sm:min-h-[21rem] sm:px-10 lg:min-h-[24rem]">
            <div className="absolute -top-20 -right-12 -z-10 aspect-square w-4/5 rounded-full bg-white/10" />
            <div className="absolute -bottom-40 -left-12 -z-10 aspect-square w-3/4 rounded-full bg-white/10" />
            <div className="aspect-square -rotate-6 rounded-card bg-white p-2 shadow-lg">
              <img src={thaiTea} alt="" className="size-full rounded-lg object-contain" />
            </div>
            <div className="aspect-square translate-y-2 rotate-6 rounded-card bg-white p-2 shadow-lg">
              <img src={cocoa} alt="" className="size-full rounded-lg object-contain" />
            </div>
          </div>
        </section>

        <ul className="mt-8 grid gap-5 border-t border-border pt-6 sm:grid-cols-3 sm:gap-6">
          {features.map(({ icon: Icon, title, description }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary-ink">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}

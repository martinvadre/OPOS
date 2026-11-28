import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card'
import { Input } from './components/ui/input'
import { Label } from './components/ui/label'

type Offer = { code: string; label: string; percent: number }
type Request = <T>(route: string, method?: string, payload?: unknown) => Promise<T>
export const platformActivityNotice = 'OPOS records counts and latest times for shop actions such as sign-ins, sales, and menu changes. The OPOS app owner can review these activity totals.'

export function PlatformOffers({ request }: { request: Request }) {
  const requestRef = useRef(request)
  useEffect(() => { requestRef.current = request }, [request])
  const [offers, setOffers] = useState<Offer[]>()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    requestRef.current<{ offers: Offer[] }>('platform-offers')
      .then(result => { if (current) setOffers(result.offers) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [])

  async function redeem(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const offer = await request<Offer>('platform-offers', 'POST', { code })
      setOffers(current => [...(current || []).filter(item => item.code !== offer.code), offer])
      setNotice(`Offer saved: ${offer.label}`)
      setCode('')
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  return <Card className="gap-inset border-0 bg-background p-inset shadow-sm">
    <CardHeader className="px-0"><CardTitle>OPOS offers</CardTitle></CardHeader>
    <CardContent className="space-y-3 px-0">
      <form className="max-w-[420pt] space-y-2" onSubmit={redeem}>
        <Label htmlFor="opos-offer">OPOS discount code</Label>
        <div className="flex gap-2"><Input id="opos-offer" className="min-w-0" value={code} onChange={event => setCode(event.target.value)} autoCapitalize="characters" minLength={4} maxLength={32} required /><Button disabled={busy || !offers}>Redeem</Button></div>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary-ink">{notice}</p>}
      {!!offers?.length && <ul className="space-y-2 text-sm">{offers.map(offer => <li key={offer.code} className="flex flex-wrap justify-between gap-2 border-t py-2"><span>{offer.label} <span className="text-muted-foreground">· {offer.code}</span></span><strong>{offer.percent}% off</strong></li>)}</ul>}
    </CardContent>
  </Card>
}

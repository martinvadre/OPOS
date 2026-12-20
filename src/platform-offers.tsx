import { useEffect, useEffectEvent, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card'

export type GrantedOffer = { id: string; label: string; percent: number; branchId: string | null }
type Request = <T>(route: string, method?: string, payload?: unknown) => Promise<T>
export const platformActivityNotice = 'OPOS records counts and latest times for shop actions, including screen opens and selected button presses. The OPOS app owner can review these activity totals.'

export function GrantedOffers({ request }: { request: Request }) {
  const [grants, setGrants] = useState<GrantedOffer[]>([])
  const [error, setError] = useState('')
  const load = useEffectEvent(() => request<{ grants: GrantedOffer[] }>('platform-offers'))

  useEffect(() => {
    let current = true
    load().then(result => { if (current) setGrants(result.grants || []) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [])

  if (!grants.length && !error) return null
  return <Card className="gap-inset border-0 bg-background p-inset shadow-sm">
    <CardHeader className="px-0"><CardTitle>Granted OPOS discounts</CardTitle></CardHeader>
    <CardContent className="px-0">
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      {!!grants.length && <ul className="space-y-2 text-sm">{grants.map(offer => <li key={offer.id} className="flex flex-wrap justify-between gap-2">
        <span>{offer.label} <span className="text-muted-foreground">· {offer.branchId ? 'This branch' : 'Whole store'}</span></span>
        <strong>{offer.percent}% off</strong>
      </li>)}</ul>}
    </CardContent>
  </Card>
}

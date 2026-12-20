import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from './components/ui/button'
import { DialogContent, DialogHeader, DialogTitle } from './components/ui/dialog'
import { Input } from './components/ui/input'
import { Label } from './components/ui/label'
import { Select } from './components/ui/select'
import type { GrantedOffer } from './platform-offers'

type Branch = { id: string; name: string; code: string; location: string; floor: string }
type ShopDetails = { name: string; storePublicId: string; branchPublicIds: Record<string, string>; branches: Branch[]; grants: GrantedOffer[] }
type Request = <T>(route: string, method?: string, payload?: unknown) => Promise<T>

export function OwnerShopDetails({ id, title, request, onRename }: {
  id: number
  title: string
  request: Request
  onRename: (name: string) => void
}) {
  const route = `accounts/${id}`
  const [shop, setShop] = useState<ShopDetails>()
  const [branchId, setBranchId] = useState('main')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const grantId = useRef<string>(null)
  const branch = shop?.branches.find(entry => entry.id === branchId)

  useEffect(() => {
    let active = true
    request<ShopDetails>(route).then(details => { if (active) setShop(details) }).catch((cause: Error) => {
      if (active) setError(cause.message)
    })
    return () => { active = false }
  }, [route, request])

  async function save(action: () => Promise<void>, message: string) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await action()
      setNotice(message)
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    void save(async () => {
      const result = await request<{ name: string }>(route, 'PUT', { name })
      setShop(current => current && { ...current, name: result.name })
      onRename(result.name)
    }, 'Store name saved')
  }

  function editBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const details = Object.fromEntries(new FormData(event.currentTarget))
    void save(async () => {
      const result = await request<Branch>(`${route}/branches/${branchId}`, 'PATCH', details)
      setShop(current => current && { ...current, branches: current.branches.map(entry => entry.id === result.id ? result : entry) })
    }, 'Branch details saved')
  }

  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    grantId.current ??= crypto.randomUUID()
    void save(async () => {
      const result = await request<GrantedOffer>(`${route}/offers`, 'POST', {
        id: grantId.current, label: data.get('label'), percent: Number(data.get('percent')), branchId: data.get('branchId') || null,
      })
      setShop(current => current && { ...current, grants: [...current.grants.filter(entry => entry.id !== result.id), result] })
      grantId.current = null
      form.reset()
    }, 'Discount granted')
  }

  return <DialogContent className="max-h-[calc(100dvh-24pt)] overflow-y-auto sm:max-w-2xl">
    <DialogHeader className="pr-10">
      <DialogTitle>Manage {shop?.name || title}</DialogTitle>
      {shop && <p className="min-w-0 text-sm text-muted-foreground">Store ID <code className="break-all" translate="no">{shop.storePublicId}</code></p>}
    </DialogHeader>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="text-sm text-primary-ink">{notice}</p>}
    {!shop ? !error && <p role="status" className="text-sm text-muted-foreground">Loading store details…</p> : <>
      <form onSubmit={rename} className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1 space-y-2">
          <Label htmlFor="owner-store-name">Store name</Label>
          <Input key={shop.name} id="owner-store-name" name="name" defaultValue={shop.name} maxLength={60} required />
        </div>
        <Button disabled={busy}>Save store</Button>
      </form>
      <section className="space-y-3 border-t border-border pt-inset">
        <div className="space-y-2">
          <Label htmlFor="owner-branch">Branch to edit</Label>
          <Select id="owner-branch" value={branchId} onChange={event => setBranchId(event.target.value)} disabled={busy}>
            {shop.branches.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </Select>
        </div>
        {branch && <p className="min-w-0 text-sm text-muted-foreground">Branch ID <code className="break-all" translate="no">{shop.branchPublicIds[branch.id]}</code></p>}
        {branch && <form key={JSON.stringify(branch)} onSubmit={editBranch} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="owner-branch-name">Branch name</Label><Input id="owner-branch-name" name="name" defaultValue={branch.name} maxLength={60} required /></div>
          <div className="space-y-2"><Label htmlFor="owner-branch-code">Store code</Label><Input id="owner-branch-code" name="code" defaultValue={branch.code} maxLength={24} /></div>
          <div className="space-y-2"><Label htmlFor="owner-branch-location">Location</Label><Input id="owner-branch-location" name="location" defaultValue={branch.location} maxLength={200} required /></div>
          <div className="space-y-2"><Label htmlFor="owner-branch-floor">Floor (optional)</Label><Input id="owner-branch-floor" name="floor" defaultValue={branch.floor} maxLength={40} /></div>
          <div><Button disabled={busy}>Save branch</Button></div>
        </form>}
      </section>
      <section className="space-y-3 border-t border-border pt-inset">
        <h3 className="font-semibold">Granted discounts</h3>
        <form onSubmit={grant} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="owner-discount-name">Offer name</Label><Input id="owner-discount-name" name="label" maxLength={80} required /></div>
          <div className="space-y-2"><Label htmlFor="owner-discount-percent">Discount (%)</Label><Input id="owner-discount-percent" name="percent" type="number" min={1} max={100} required /></div>
          <div className="space-y-2"><Label htmlFor="owner-discount-branch">Applies to</Label><Select id="owner-discount-branch" name="branchId" defaultValue="">
            <option value="">Whole store</option>
            {shop.branches.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </Select></div>
          <div className="self-end"><Button disabled={busy}>Grant discount</Button></div>
        </form>
        {shop.grants.length > 0 && <ul className="text-sm">
          {shop.grants.map(offer => <li key={offer.id} className="flex flex-wrap justify-between gap-2 border-t border-border py-2">
            <span>{offer.label} <span className="text-muted-foreground">· {offer.branchId ? shop.branches.find(entry => entry.id === offer.branchId)?.name || 'Archived branch' : 'Whole store'}</span></span>
            <strong>{offer.percent}% off</strong>
          </li>)}
        </ul>}
      </section>
    </>}
  </DialogContent>
}

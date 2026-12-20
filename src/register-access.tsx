import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowLeft, Search, SquarePen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { pairingFailureMessage } from '@/pairing-failure'
import { PairingQrScanner } from '@/pairing-qr-scanner'
import { Select } from '@/components/ui/select'

type Request = <T>(route: string, method?: string, input?: unknown) => Promise<T>
export type DeviceRole = 'owner' | 'manager' | 'cashier'
const roleLabels: Record<DeviceRole, string> = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier' }
const roleDescriptions: Record<DeviceRole, string> = {
  owner: 'Full POS access. Requires the shop owner to sign in before unlocking.',
  manager: 'Operate the POS, view branch reports, and update existing stock.',
  cashier: 'Take orders and payments and manage open tables.',
}
type Pairing = { paired: boolean; name?: string; storeName?: string; branchName?: string; role?: DeviceRole; code?: string; expires?: number; qr?: string }
type Register = { id: string; name: string; branchId: string; role: DeviceRole }
type Branch = { id: string; name: string; code: string; location: string; floor: string }
type Shop = { name: string; storePublicId: string; branchPublicIds: Record<string, string>; nextBranchCode: string; branches: Branch[] }

const pinPattern = '[0-9]{4}([0-9]{2})?'
const pinLengthHint = '4 or 6 digits'

export function RegisterAccess({ request, onUnlock }: { request: Request; onUnlock: () => Promise<void> }) {
  const [pairing, setPairing] = useState<Pairing | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const starting = useRef(false)

  async function start() {
    if (starting.current) return
    starting.current = true
    setError('')
    setBusy(true)
    try { setPairing(await request<Pairing>('pair', 'POST')) }
    catch (cause) { setError(pairingFailureMessage(cause)) }
    finally { starting.current = false; setBusy(false) }
  }

  useEffect(() => { void start() }, [])
  useEffect(() => {
    if (!pairing?.code || pairing.paired) return
    let cancelled = false
    const timer = window.setInterval(async () => {
      try {
        const status = await request<Pairing>('status')
        if (!cancelled && (status.paired || !status.code)) setPairing(status)
      } catch {
        // Keep displaying the code and retry on the next poll.
      }
    }, 3000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [pairing])

  async function unlock(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await request('unlock', 'POST', { pin })
      await onUnlock()
    } catch (cause) {
      setError((cause as Error).message)
      setPin('')
      void request<Pairing>('status').then(setPairing).catch(() => {})
    } finally { setBusy(false) }
  }

  return <main className="grid min-h-svh place-items-center bg-app-background p-inset">
    <Card className="w-full max-w-sm border-0 bg-background shadow-sm">
      <CardHeader className="items-center text-center">
        {pairing?.paired ? <>
          <h1 className="text-xl leading-none font-semibold wrap-anywhere" translate="no">{pairing.storeName || 'OPOS'}</h1>
          {(pairing.branchName || pairing.name) && <p className="text-sm text-muted-foreground wrap-anywhere" translate="no">{[pairing.branchName, pairing.name].filter(Boolean).join(' · ')}</p>}
        </> : <>
          <span role="img" aria-label="OPOS" className="mx-auto mb-3 size-16 bg-primary mask-[url(/assets/opos-sidebar.png)] mask-contain mask-center mask-no-repeat" />
          <h1 className="text-xl leading-none font-semibold">Link this device</h1>
          <p className="text-sm text-muted-foreground">Point of sale for your shop.</p>
        </>}
      </CardHeader>
      <CardContent className="space-y-4">
        {pairing?.paired ? <form onSubmit={unlock} className="space-y-3">
          {pairing.role === 'owner' && <a href="/manage" target="_blank" rel="noopener" className="inline-flex min-h-[44pt] w-full items-center justify-center text-center text-sm font-medium text-primary-ink underline">Sign in as shop owner</a>}
          <Label htmlFor="register-pin">Device PIN</Label>
          <Input id="register-pin" type="password" inputMode="numeric" pattern={pinPattern} title={pinLengthHint} maxLength={6} autoComplete="off" value={pin} onChange={event => setPin(event.target.value)} required />
          <Button className="min-h-[44pt] w-full" disabled={busy}>Unlock</Button>
        </form> : <>
          <div className="relative mx-auto aspect-square w-[180pt] max-w-full overflow-hidden bg-muted">
            {pairing?.qr
              ? <img src={pairing.qr} alt="Scan to approve this register" width={240} height={240} className="size-full" />
              : error && <div className="absolute inset-0 grid content-center justify-items-center gap-2 px-3 text-center">
                <AlertCircle aria-hidden="true" className="size-[20px] text-[#B91C1C]" />
                <p role="alert" className="text-[14px] text-balance text-[#B91C1C]">{error}</p>
              </div>}
          </div>
          <p className={`text-center text-sm text-balance text-muted-foreground${pairing?.qr ? '' : ' invisible'}`} aria-hidden={pairing?.qr ? undefined : true}>Scan with an owner’s device or share this code with the owner.</p>
          <p className="min-h-[15pt] text-center font-mono text-xl leading-none font-semibold tracking-widest" translate="no">{pairing?.code || '\u00a0'}</p>
          <p className="min-h-[1.25em] text-center text-sm text-muted-foreground" role="status">{pairing?.code ? 'Waiting for approval' : '\u00a0'}</p>
          {pairing?.code ? <Button asChild className="min-h-[44pt] w-full">
            <a href={`/manage#pair=${pairing.code}`} target="_blank" rel="noopener">Approve on this browser</a>
          </Button> : <Button type="button" className="min-h-[44pt] w-full" disabled={busy} onClick={start}>{busy ? 'Loading…' : error ? 'Try again' : 'Get pairing code'}</Button>}
          <a href="/manage" className="inline-flex min-h-[44pt] w-full items-center justify-center px-3 text-center text-sm font-medium text-primary-ink underline underline-offset-2">Shop owner? Sign in or create an account</a>
        </>}
        {error && pairing?.paired && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  </main>
}

function DeviceRoleSelect({ id, role, onChange }: { id: string; role: DeviceRole; onChange: (role: DeviceRole) => void }) {
  return <div className="space-y-2">
    <Label htmlFor={id}>Device role</Label>
    <Select id={id} value={role} onChange={event => onChange(event.target.value as DeviceRole)} aria-describedby={`${id}-description`} className="border-[0.75pt] border-input shadow-xs">
      <option value="cashier">Cashier</option>
      <option value="manager">Manager</option>
      <option value="owner">Owner</option>
    </Select>
    <p id={`${id}-description`} className="text-sm text-muted-foreground">{roleDescriptions[role]}</p>
  </div>
}

export function ShopManagement({ request, branchId, initialCode }: {
  request: Request; branchId: string; initialCode: string
}) {
  const [shop, setShop] = useState<Shop | null>(null)
  const [registers, setRegisters] = useState<Register[]>([])
  const [name, setName] = useState('')
  const [branchesOpen, setBranchesOpen] = useState(!!initialCode)
  const [branchSearch, setBranchSearch] = useState('')
  const [branchEdit, setBranchEdit] = useState<Branch | null>(null)
  const [code, setCode] = useState(initialCode)
  const [pin, setPin] = useState('')
  const [pairRole, setPairRole] = useState<DeviceRole>('cashier')
  const [removingBranch, setRemovingBranch] = useState(false)
  const [deviceEdit, setDeviceEdit] = useState<(Register & { pin: string }) | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    const [next, devices] = await Promise.all([request<Shop>('shop'), request<{ registers: Register[] }>('registers')])
    setShop(next)
    setName(next.name)
    setRegisters(devices.registers)
  }

  useEffect(() => {
    load().catch(cause => setFeedback({ text: cause.message, error: true }))
  }, [])

  async function save<T = unknown>(route: string, method: string, input: unknown, message: string, done?: (result: T) => void) {
    setBusy(true)
    setFeedback(null)
    try {
      const result = await request<T>(route, method, input)
      done?.(result)
      await load()
      setFeedback({ text: message, error: false })
    } catch (cause) { setFeedback({ text: (cause as Error).message, error: true }) }
    finally { setBusy(false) }
  }

  function editBranch(branch: Branch | null) {
    setBranchEdit(branch)
    setPin('')
    setPairRole('cashier')
    setFeedback(null)
  }

  const search = branchSearch.trim().toLocaleLowerCase()
  const visibleBranches = shop?.branches.filter(branch => {
    return [branch.name, branch.code, branch.location, branch.floor].some(value => value.toLocaleLowerCase().includes(search))
  }) ?? []

  const branchDevices = registers.filter(device => device.branchId === branchEdit?.id)
  const feedbackMessage = feedback && <p role={feedback.error ? 'alert' : 'status'} className={feedback.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{feedback.text}</p>

  return <Card className="gap-inset border-0 bg-background p-inset shadow-sm">
    <CardHeader className="px-0">
      <CardTitle>Store and register</CardTitle>
      {shop && <p className="min-w-0 text-sm text-muted-foreground">Store ID <code className="break-all" translate="no">{shop.storePublicId}</code></p>}
    </CardHeader>
    <CardContent className="space-y-inset px-0">
      <form className="space-y-2" onSubmit={event => { event.preventDefault(); void save('shop', 'PUT', { name }, 'Store name saved') }}>
        <Label htmlFor="shop-name">Store name</Label>
        <div className="flex gap-2"><Input id="shop-name" required maxLength={60} value={name} onChange={event => setName(event.target.value)} /><Button disabled={busy || name.trim() === shop?.name}>Save</Button></div>
      </form>
      {shop && <Dialog open={branchesOpen} onOpenChange={open => {
        if (busy) return
        setBranchesOpen(open)
        setFeedback(null)
        if (!open) {
          editBranch(null)
          setBranchSearch('')
        }
      }}>
        <div className="flex justify-end">
          <DialogTrigger asChild><Button type="button" variant="outline" disabled={busy}>Manage branches</Button></DialogTrigger>
        </div>
        <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] grid-cols-[minmax(0,1fr)] overflow-y-auto">
          <DialogHeader className="min-h-7 justify-center pr-9 text-left">
            <DialogTitle>{branchEdit ? branchEdit.id ? 'Edit branch' : 'Add branch' : 'Manage branches'}</DialogTitle>
            {branchEdit?.id && shop.branchPublicIds[branchEdit.id] && <p className="min-w-0 text-sm text-muted-foreground">Branch ID <code className="break-all" translate="no">{shop.branchPublicIds[branchEdit.id]}</code></p>}
          </DialogHeader>
          {branchEdit ? <>
            <Button type="button" variant="ghost" size="sm" className="-ml-2 w-fit" disabled={busy} onClick={() => editBranch(null)}><ArrowLeft /> Branches</Button>
            <form className="grid gap-3" onSubmit={event => {
              event.preventDefault()
              const { id, ...details } = branchEdit
              void save<Branch>(id ? `branches/${id}` : 'branches', id ? 'PATCH' : 'POST', details, id ? 'Branch saved' : 'Branch added', setBranchEdit)
            }}>
              <div className="space-y-2"><Label htmlFor="branch-name">Branch name</Label><Input id="branch-name" required maxLength={60} value={branchEdit.name} onChange={event => setBranchEdit({ ...branchEdit, name: event.target.value })} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="branch-store-code">Store code</Label><Input id="branch-store-code" placeholder={shop.nextBranchCode} maxLength={24} value={branchEdit.code} onChange={event => setBranchEdit({ ...branchEdit, code: event.target.value.toUpperCase() })} /></div>
                <div className="space-y-2"><Label htmlFor="branch-floor">Floor <span className="text-muted-foreground">(optional)</span></Label><Input id="branch-floor" maxLength={40} value={branchEdit.floor} onChange={event => setBranchEdit({ ...branchEdit, floor: event.target.value })} /></div>
              </div>
              <div className="space-y-2"><Label htmlFor="branch-location">Location</Label><Input id="branch-location" required maxLength={200} placeholder="e.g. Asiatique, Bangkok" value={branchEdit.location} onChange={event => setBranchEdit({ ...branchEdit, location: event.target.value })} /></div>
              <Button className="justify-self-end" disabled={busy || !branchEdit.name.trim() || !branchEdit.location.trim()}>{branchEdit.id ? 'Save branch' : 'Add branch'}</Button>
            </form>
            {branchEdit.id && <section className="space-y-3 border-t border-border pt-inset">
              <form className="space-y-3" onSubmit={event => {
                event.preventDefault()
                void save('registers/approve', 'POST', { code, branchId: branchEdit.id, pin, role: pairRole }, 'Device linked.', () => {
                  setCode(''); setPin(''); setPairRole('cashier')
                  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
                })
              }}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold">POS devices</h3>
                  <a href="/pos?setup" target="_blank" rel="noopener" className="text-sm font-medium text-primary-ink underline">Open pairing screen</a>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="pair-code">Pairing code</Label>
                    <div className="relative">
                      <Input id="pair-code" className="pr-10" required pattern="[A-Fa-f0-9]{10}" maxLength={10} autoComplete="off" value={code} onChange={event => setCode(event.target.value.toUpperCase())} />
                      <PairingQrScanner onCode={setCode} disabled={busy} />
                    </div>
                  </div>
                  <div className="space-y-2"><Label htmlFor="pair-pin">Device PIN</Label><Input id="pair-pin" placeholder={pinLengthHint} type="password" inputMode="numeric" pattern={pinPattern} title={pinLengthHint} autoComplete="new-password" required maxLength={6} value={pin} onChange={event => setPin(event.target.value)} /></div>
                </div>
                <DeviceRoleSelect id="pair-role" role={pairRole} onChange={setPairRole} />
                <Button disabled={busy}>Link device</Button>
              </form>
              {branchDevices.length > 0 && <ul className="grid gap-2 border-t border-border pt-inset">
                {branchDevices.map(device => <li key={device.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-sm font-medium" translate="no">{device.name}</p>
                    <p className="text-xs text-muted-foreground">{roleLabels[device.role]}</p>
                  </div>
                  <Button type="button" variant="outline" size="icon-sm" disabled={busy} aria-label={`Edit ${device.name}`} onClick={() => {
                    setFeedback(null)
                    setDeviceEdit({ ...device, pin: '' })
                  }}><SquarePen /></Button>
                </li>)}
              </ul>}
            </section>}
            {branchEdit.id && branchEdit.id !== 'main' && <Dialog open={removingBranch} onOpenChange={open => {
              if (busy) return
              setRemovingBranch(open)
              setFeedback(null)
            }}>
              <div className="flex justify-end border-t border-border pt-inset">
                <DialogTrigger asChild><Button type="button" variant="outline" className="border-destructive text-destructive" disabled={busy}>Remove branch</Button></DialogTrigger>
              </div>
              <DialogContent className="sm:max-w-sm" aria-describedby="remove-branch-description">
                <DialogHeader className="min-h-7 justify-center pr-9 text-left"><DialogTitle>Remove branch?</DialogTitle></DialogHeader>
                <p id="remove-branch-description" className="text-sm text-muted-foreground">Removing <span className="font-medium" translate="no">{branchEdit.name}</span> disconnects its POS devices. Its sales history is kept.</p>
                <form className="space-y-3" onSubmit={event => {
                  event.preventDefault()
                  const password = new FormData(event.currentTarget).get('password')
                  void save(`branches/${branchEdit.id}`, 'DELETE', { password }, 'Branch removed', () => {
                    setRemovingBranch(false)
                    setBranchEdit(null)
                    if (branchEdit.id === branchId) {
                      const url = new URL(location.href)
                      url.searchParams.delete('branch')
                      location.replace(url)
                    }
                  })
                }}>
                  <div className="space-y-2"><Label htmlFor="remove-branch-password">Owner password</Label><Input id="remove-branch-password" name="password" type="password" autoComplete="current-password" required maxLength={1024} /></div>
                  {feedbackMessage}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" disabled={busy} onClick={() => { setRemovingBranch(false); setFeedback(null) }}>Cancel</Button>
                    <Button variant="destructive" disabled={busy}>Remove branch</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>}
          </> : <>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" className="pl-9" aria-label="Search branches" placeholder="Search branches" value={branchSearch} onChange={event => setBranchSearch(event.target.value)} />
              </div>
              <Button type="button" disabled={busy} onClick={() => editBranch({ id: '', name: '', code: '', location: '', floor: '' })}>Add branch</Button>
            </div>
            {code && <p className="text-sm text-muted-foreground">Choose a branch to link the device.</p>}
            {visibleBranches.length ? <ul className="grid gap-2">
              {visibleBranches.map(branch => <li key={branch.id} className={`flex items-center gap-2 rounded-lg p-3 ${branch.id === branchId ? 'bg-primary/10' : 'bg-muted/40'}`}>
                <div aria-current={branch.id === branchId ? 'true' : undefined} className="min-w-0 flex-1 wrap-anywhere">
                  <p className={`text-sm font-medium ${branch.id === branchId ? 'text-primary-ink' : ''}`} translate="no">{branch.name}</p>
                  <p className="text-xs text-muted-foreground" translate="no">{[branch.code, branch.location, branch.floor].filter(Boolean).join(' · ')}</p>
                </div>
                <Button type="button" variant="outline" size="sm" aria-label={`Edit ${branch.name}`} disabled={busy} onClick={() => editBranch(branch)}>Edit</Button>
              </li>)}
            </ul> : <p className="text-sm text-muted-foreground">No matching branches</p>}
          </>}
          {!deviceEdit && !removingBranch && feedbackMessage}
          <Dialog open={deviceEdit !== null} onOpenChange={open => {
            if (!open && !busy) {
              setDeviceEdit(null)
              setFeedback(null)
            }
          }}>
            {deviceEdit && <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] overflow-y-auto">
              <DialogHeader className="min-h-7 justify-center pr-9 text-left"><DialogTitle>Edit device</DialogTitle></DialogHeader>
              <form className="space-y-3" onSubmit={event => {
                event.preventDefault()
                const original = registers.find(device => device.id === deviceEdit.id)
                if (original?.role !== deviceEdit.role && !window.confirm(`Change this device’s access to ${roleLabels[deviceEdit.role]}? It will need to be unlocked again.`)) return
                void save('registers/device', 'PATCH', {
                  id: deviceEdit.id, name: deviceEdit.name, role: deviceEdit.role, ...(deviceEdit.pin && { pin: deviceEdit.pin }),
                }, 'Device updated', () => setDeviceEdit(null))
              }}>
                <div className="space-y-2">
                  <Label htmlFor="device-name">Device name</Label>
                  <Input id="device-name" required maxLength={60} value={deviceEdit.name} onChange={event => setDeviceEdit({ ...deviceEdit, name: event.target.value })} />
                </div>
                <DeviceRoleSelect id="edit-device-role" role={deviceEdit.role} onChange={role => setDeviceEdit({ ...deviceEdit, role })} />
                <div className="space-y-2">
                  <Label htmlFor="reset-register-pin">New PIN (optional)</Label>
                  <Input id="reset-register-pin" placeholder={pinLengthHint} type="password" inputMode="numeric" pattern={pinPattern} title={pinLengthHint} maxLength={6} autoComplete="new-password" value={deviceEdit.pin} onChange={event => setDeviceEdit({ ...deviceEdit, pin: event.target.value })} />
                </div>
                {feedbackMessage}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button type="button" variant="outline" className="border-destructive text-destructive" disabled={busy} onClick={() => {
                    if (window.confirm(`Disconnect ${deviceEdit.name}?`)) {
                      void save('registers/disconnect', 'POST', { id: deviceEdit.id }, 'Device disconnected', () => setDeviceEdit(null))
                    }
                  }}>Disconnect device</Button>
                  <Button disabled={busy || !deviceEdit.name.trim()}>Save changes</Button>
                </div>
              </form>
            </DialogContent>}
          </Dialog>
        </DialogContent>
      </Dialog>}
      {!branchesOpen && !deviceEdit && feedbackMessage}
    </CardContent>
  </Card>
}

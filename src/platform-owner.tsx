import { useEffect, useState, type FormEvent } from 'react'
import shopUsage from '../shop-usage.json'
import { Dialog, DialogTrigger } from './components/ui/dialog'
import { OwnerShopDetails } from './owner-shop-details'
import { Activity, ChevronLeft, ChevronRight, LogOut, Search, Store, TicketPercent } from 'lucide-react'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card'
import { Input } from './components/ui/input'
import { Label } from './components/ui/label'
import { Badge } from './components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './components/ui/table'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './components/ui/alert-dialog'

type ActivityEntry = { count: number; lastAt: string }
type Account = { id: number; storePublicId: string; name: string; username: string; email: string; suspended: boolean; subscription?: string; activity: Record<string, ActivityEntry> }
type AccountsPage = { accounts: Account[]; hasNext: boolean; billingEnabled?: boolean }
type Code = { code: string; label: string; percent: number; active: boolean; redemptions: number }
const subscriptionLabels: Record<string, string> = {
  none: 'No plan', incomplete: 'No plan', trial: 'Free trial', active: 'Active', past_due: 'Payment failed', ending: 'Canceled', expired: 'Expired',
}
const subscriptionVariant = (status: string) => status === 'active' ? 'default' : status === 'past_due' ? 'destructive' : status === 'ending' ? 'outline' : 'secondary'
const activityNames: Record<string, string> = {
  signup: 'Sign-up', signin: 'Sign-ins', sale: 'Sales recorded', menu: 'Menu changes', stock: 'Stock changes',
  table: 'Table actions', promotion: 'Promotion changes', expense: 'Expense changes', offer: 'Codes redeemed',
}
const accountName = (account: Account) => account.name || `Shop #${account.id}`
const dateTime = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const activityRows = (account: Account) => Object.entries(account.activity).sort(([, a], [, b]) => Date.parse(b.lastAt) - Date.parse(a.lastAt))

function UsageRanking({ account, kind, title, unit }: { account: Account; kind: 'screen' | 'button'; title: string; unit: string }) {
  const ranking = Object.entries(shopUsage)
    .filter(([event]) => event.startsWith(`${kind}:`) && account.activity[event]?.count > 0)
    .sort(([a], [b]) => account.activity[b].count - account.activity[a].count)
    .slice(0, 5)

  return <section className="min-w-0 rounded-lg border border-border p-3">
    <h2 className="text-sm font-semibold">{title}</h2>
    {ranking.length ? <ol className="mt-2 divide-y divide-border">
      {ranking.map(([event, label]) => <li key={event} className="flex flex-wrap items-center justify-between gap-x-3 py-2 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">{account.activity[event].count.toLocaleString()} {unit}</span>
      </li>)}
    </ol> : <p className="mt-2 text-sm text-muted-foreground">No usage recorded yet.</p>}
  </section>
}

async function request<T>(route: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/platform/${route}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) {
    if (response.status === 401 && route !== 'login') window.dispatchEvent(new Event('opos-owner-signout'))
    throw new Error(result.error || 'Request failed')
  }
  return result
}

export function PlatformOwner() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [accessKey, setAccessKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.title = 'OPOS Owner'
    const signedOut = () => setAuthenticated(false)
    window.addEventListener('opos-owner-signout', signedOut)
    request('session').then(() => setAuthenticated(true)).catch((cause: Error) => {
      if (cause.message !== 'Sign in as the OPOS owner') setError(cause.message)
      setAuthenticated(false)
    })
    return () => window.removeEventListener('opos-owner-signout', signedOut)
  }, [])

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await request('login', 'POST', { accessKey })
      setAccessKey('')
      setAuthenticated(true)
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  async function signOut() {
    await request('logout', 'POST')
    setAuthenticated(false)
  }

  return <main className="min-h-dvh bg-app-background p-inset sm:p-6">
    {authenticated === null ? <p role="status" className="text-center text-sm text-muted-foreground">Checking owner access…</p>
      : authenticated ? <OwnerDashboard signOut={signOut} />
      : <Card className="mx-auto mt-[10vh] max-w-sm border-0 bg-background shadow-sm">
        <CardHeader><h1 className="text-2xl font-semibold tracking-tight">OPOS Owner</h1></CardHeader>
        <CardContent>
          <form onSubmit={signIn} className="space-y-inset">
            <div className="space-y-2"><Label htmlFor="owner-key">Owner access key</Label><Input id="owner-key" type="password" autoComplete="current-password" maxLength={64} value={accessKey} onChange={event => setAccessKey(event.target.value)} required /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
          </form>
        </CardContent>
      </Card>}
  </main>
}

function OwnerDashboard({ signOut }: { signOut: () => Promise<void> }) {
  const [section, setSection] = useState<'accounts' | 'codes'>('accounts')
  const [accounts, setAccounts] = useState<AccountsPage>()
  const [codes, setCodes] = useState<Code[]>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [revision, refresh] = useState(0)
  const [managingId, setManagingId] = useState<number>()
  const [selectedId, setSelectedId] = useState<number>()
  const [suspension, setSuspension] = useState<Account>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = accounts?.accounts.find(account => account.id === selectedId)

  useEffect(() => {
    let current = true
    if (section === 'accounts') {
      const query = new URLSearchParams({ search: filter, page: String(page) })
      request<AccountsPage>(`accounts?${query}`).then(data => { if (current) setAccounts(data) }).catch((cause: Error) => { if (current) setError(cause.message) })
    } else {
      request<{ codes: Code[] }>('codes').then(data => { if (current) setCodes(data.codes) }).catch((cause: Error) => { if (current) setError(cause.message) })
    }
    return () => { current = false }
  }, [section, filter, page, revision])

  function show(next: typeof section) {
    setError('')
    setNotice('')
    setSection(next)
  }

  function changePage(next: number) {
    if (next === page) return
    setAccounts(undefined)
    setSelectedId(undefined)
    setError('')
    setPage(next)
  }

  async function act(action: () => Promise<unknown>, message?: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      if (message) setNotice(message)
      refresh(value => value + 1)
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  function createCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    void act(async () => {
      await request('codes', 'POST', { code: data.get('code'), label: data.get('label'), percent: Number(data.get('percent')) })
      form.reset()
    }, 'Discount code created')
  }

  return <div className="mx-auto max-w-6xl space-y-inset">
    <header className="flex flex-wrap items-center justify-between gap-3 py-2">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">OPOS Owner</h1>
      <Button variant="outline" className="bg-transparent shadow-none" disabled={busy} onClick={() => void act(signOut)}><LogOut /> Sign out</Button>
    </header>
    <nav aria-label="OPOS owner sections" className="flex flex-wrap gap-2">
      <Button aria-pressed={section === 'accounts'} variant="outline" className="bg-transparent shadow-none aria-pressed:border-transparent aria-pressed:bg-primary/10 aria-pressed:text-primary-ink" onClick={() => show('accounts')}><Store /> Shop accounts</Button>
      <Button aria-pressed={section === 'codes'} variant="outline" className="bg-transparent shadow-none aria-pressed:border-transparent aria-pressed:bg-primary/10 aria-pressed:text-primary-ink" onClick={() => show('codes')}><TicketPercent /> Discount codes</Button>
    </nav>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="text-sm text-primary-ink">{notice}</p>}
    {section === 'accounts' ? <>
      <Card className="border-0 bg-background shadow-sm">
        <CardHeader><CardTitle>Shop accounts</CardTitle></CardHeader>
        <CardContent className="space-y-inset">
          <form className="flex max-w-lg gap-2" onSubmit={event => {
            event.preventDefault()
            if (search.trim() === filter && page === 0) return
            setError(''); setAccounts(undefined); setSelectedId(undefined); setPage(0); setFilter(search.trim())
          }}>
            <Input type="search" aria-label="Search shop accounts" placeholder="Search name, email, or shop ID" value={search} maxLength={254} onChange={event => setSearch(event.target.value)} />
            <Button variant="outline"><Search /> Search</Button>
          </form>
          {!accounts ? !error && <p role="status" className="text-sm text-muted-foreground">Loading shops…</p> : accounts.accounts.length === 0
            ? <p className="text-sm text-muted-foreground">No matching shops.</p>
            : <Table className="[--table-separator-inset:0px]">
              <TableHeader><TableRow><TableHead>Shop</TableHead><TableHead>Status</TableHead>{accounts.billingEnabled && <TableHead>Subscription</TableHead>}<TableHead>Latest activity</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
              <TableBody>{accounts.accounts.map(account => {
                const latest = activityRows(account)[0]?.[1].lastAt
                const subscription = account.subscription || 'none'
                return <TableRow key={account.id}>
                  <TableCell><div className="font-medium">{accountName(account)}</div><div className="text-xs text-muted-foreground">{account.email || account.username} · <code translate="no">{account.storePublicId}</code></div></TableCell>
                  <TableCell><Badge variant={account.suspended ? 'destructive' : 'secondary'}>{account.suspended ? 'Suspended' : 'Active'}</Badge></TableCell>
                  {accounts.billingEnabled && <TableCell><Badge variant={subscriptionVariant(subscription)} className={`rounded-full ${subscription === 'trial' ? 'bg-sidebar-accent text-primary-ink' : ''}`}>{subscriptionLabels[subscription] || 'No plan'}</Badge></TableCell>}
                  <TableCell>{latest ? dateTime(latest) : '—'}</TableCell>
                  <TableCell><div className="flex justify-end gap-2">
                    <Dialog open={managingId === account.id} onOpenChange={open => setManagingId(open ? account.id : undefined)}>
                      <DialogTrigger asChild><Button size="sm" variant="ghost" aria-label={`Manage ${accountName(account)}`}>Manage</Button></DialogTrigger>
                      {managingId === account.id && <OwnerShopDetails id={account.id} title={accountName(account)} request={request} onRename={name => {
                        setAccounts(current => current && { ...current, accounts: current.accounts.map(entry => entry.id === account.id ? { ...entry, name } : entry) })
                      }} />}
                    </Dialog>
                    <Button size="sm" variant="ghost" aria-expanded={selectedId === account.id} aria-label={`Activity for ${accountName(account)}`} onClick={() => setSelectedId(selectedId === account.id ? undefined : account.id)}>Activity</Button>
                    <Button size="sm" variant="ghost" disabled={busy} className={account.suspended ? '' : 'text-destructive hover:text-destructive'} aria-label={`${account.suspended ? 'Restore' : 'Suspend'} ${accountName(account)}`} onClick={() => setSuspension(account)}>{account.suspended ? 'Restore' : 'Suspend'}</Button>
                  </div></TableCell>
                </TableRow>
              })}</TableBody>
            </Table>}
          {(page > 0 || accounts?.hasNext) && <div className="flex items-center justify-end gap-2">
            <Button size="icon" variant="outline" aria-label="Previous page" disabled={!page} onClick={() => changePage(page - 1)}><ChevronLeft /></Button>
            <span className="text-sm text-muted-foreground">Page {page + 1}</span>
            <Button size="icon" variant="outline" aria-label="Next page" disabled={!accounts?.hasNext} onClick={() => changePage(page + 1)}><ChevronRight /></Button>
          </div>}
        </CardContent>
      </Card>
      {selected && <Card className="border-0 bg-background shadow-sm">
        <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="size-4 text-primary-ink" /> {accountName(selected)} activity</CardTitle></CardHeader>
        <CardContent className="space-y-inset">
          <div className="grid gap-inset sm:grid-cols-2">
            <UsageRanking account={selected} kind="screen" title="Most-used features" unit="opens" />
            <UsageRanking account={selected} kind="button" title="Most-used buttons" unit="presses" />
          </div>
          {activityRows(selected).some(([event]) => !Object.hasOwn(shopUsage, event)) ? <Table className="[--table-separator-inset:0px]">
          <TableHeader><TableRow><TableHead>Action</TableHead><TableHead>Count</TableHead><TableHead>Last recorded</TableHead></TableRow></TableHeader>
          <TableBody>{activityRows(selected).filter(([event]) => !Object.hasOwn(shopUsage, event)).map(([name, entry]) => <TableRow key={name}><TableCell>{activityNames[name] || name}</TableCell><TableCell>{entry.count.toLocaleString()}</TableCell><TableCell>{dateTime(entry.lastAt)}</TableCell></TableRow>)}</TableBody>
        </Table> : <p className="text-sm text-muted-foreground">No activity recorded yet.</p>}</CardContent>
      </Card>}
    </> : <Card className="border-0 bg-background shadow-sm">
      <CardHeader><CardTitle>Discount codes</CardTitle></CardHeader>
      <CardContent className="space-y-inset">
        <form onSubmit={createCode} className="grid items-end gap-3 sm:grid-cols-[1fr_1.5fr_0.6fr_auto]">
          <div className="space-y-2"><Label htmlFor="new-code">Code</Label><Input id="new-code" name="code" placeholder="WELCOME10" minLength={4} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9\x2d]{3,31}" autoCapitalize="characters" required /></div>
          <div className="space-y-2"><Label htmlFor="offer-name">Offer name</Label><Input id="offer-name" name="label" maxLength={80} required /></div>
          <div className="space-y-2"><Label htmlFor="offer-percent">Discount (%)</Label><Input id="offer-percent" name="percent" type="number" min={1} max={100} required /></div>
          <Button disabled={busy}>Create code</Button>
        </form>
        {!codes ? !error && <p role="status" className="text-sm text-muted-foreground">Loading codes…</p> : codes.length === 0
          ? <p className="text-sm text-muted-foreground">No discount codes yet.</p> : <Table className="[--table-separator-inset:0px]">
            <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Offer</TableHead><TableHead>Redeemed</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>{codes.map(code => <TableRow key={code.code}>
              <TableCell className="font-mono">{code.code}</TableCell><TableCell>{code.label} · {code.percent}% off</TableCell>
              <TableCell>{code.redemptions.toLocaleString()}</TableCell><TableCell><Badge variant="secondary">{code.active ? 'Active' : 'Disabled'}</Badge></TableCell>
              <TableCell className="text-right"><Button size="sm" variant="ghost" disabled={busy} aria-label={`${code.active ? 'Disable' : 'Enable'} ${code.code}`} onClick={() => void act(() => request(`codes/${code.code}`, 'PATCH', { active: !code.active }), code.active ? 'Code disabled' : 'Code enabled')}>{code.active ? 'Disable' : 'Enable'}</Button></TableCell>
            </TableRow>)}</TableBody>
          </Table>}
      </CardContent>
    </Card>}
    <AlertDialog open={!!suspension} onOpenChange={open => { if (!open) setSuspension(undefined) }}>
      {suspension && <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{suspension.suspended ? 'Restore' : 'Suspend'} {accountName(suspension)}?</AlertDialogTitle>
          <AlertDialogDescription>{suspension.suspended ? 'The shop and its paired registers will regain access.' : 'The shop and its paired registers will lose access until you restore it.'}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant={suspension.suspended ? 'default' : 'destructive'} onClick={() => {
          void act(() => request(`accounts/${suspension.id}`, 'PATCH', { suspended: !suspension.suspended }), suspension.suspended ? 'Shop restored' : 'Shop suspended')
        }}>{suspension.suspended ? 'Restore shop' : 'Suspend shop'}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>}
    </AlertDialog>
  </div>
}

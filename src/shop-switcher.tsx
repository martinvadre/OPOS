import { useState, type FormEvent } from 'react'
import { Check, ChevronDown, Plus, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SidebarMenuButton } from '@/components/ui/sidebar'

export type ShopProfile = { id: number; name: string; branches: { id: string; name: string }[] }
const profileName = (profile: ShopProfile) => profile.name || `Store #${profile.id}`

export function ShopSwitcher({ profiles, active, refresh, select, signIn }: {
  profiles: ShopProfile[]
  active?: ShopProfile
  refresh: () => Promise<void>
  select: (profile: ShopProfile) => void
  signIn: (email: string, password: string) => Promise<void>
}) {
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function addShop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await signIn(String(fields.get('email')), String(fields.get('password')))
    } catch (cause) {
      setError((cause as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog onOpenChange={open => {
      if (busy) return
      setAdding(false)
      setError('')
      if (open) void refresh().catch(cause => setError((cause as Error).message))
    }}>
      <DialogTrigger asChild>
        <SidebarMenuButton
          className="h-10 min-w-0 flex-1 gap-2 border border-sidebar-foreground/40 px-3 !transition-none group-data-[collapsible=icon]:hidden"
          aria-label="Switch stores"
          title="Switch stores"
        >
          <Store />
          <span className="min-w-0 flex-1 truncate" translate={active ? 'no' : undefined}>{active ? profileName(active) : 'Switch stores'}</span>
          <ChevronDown aria-hidden="true" />
        </SidebarMenuButton>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] overflow-y-auto sm:max-w-sm" onEscapeKeyDown={event => { if (busy) event.preventDefault() }} onInteractOutside={event => { if (busy) event.preventDefault() }} showCloseButton={!busy}>
        <DialogHeader><DialogTitle>{adding ? 'Sign in to another store' : 'Switch stores'}</DialogTitle></DialogHeader>
        {adding ? <form onSubmit={addShop} className="space-y-3">
          <div className="space-y-2"><Label htmlFor="shop-profile-email">Email</Label><Input id="shop-profile-email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} required /></div>
          <div className="space-y-2"><Label htmlFor="shop-profile-password">Password</Label><Input id="shop-profile-password" name="password" type="password" autoComplete="current-password" required /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setAdding(false); setError('') }}>Back</Button>
            <Button disabled={busy}>Sign in</Button>
          </div>
        </form> : <>
          <div className="grid gap-2">
            {profiles.map(profile => <Button key={profile.id} type="button" variant={profile.id === active?.id ? 'secondary' : 'ghost'} className="h-auto justify-between px-3 py-2 text-left" onClick={() => select(profile)} aria-current={profile.id === active?.id ? 'true' : undefined}>
              <span className="min-w-0" translate="no"><span className="block truncate">{profileName(profile)}</span><span className="block truncate text-xs text-muted-foreground">{(profile.branches.find(branch => branch.id === localStorage.getItem(`opos-shop-branch:${profile.id}`)) ?? profile.branches[0])?.name}</span></span>
              {profile.id === active?.id && <Check aria-hidden="true" />}
            </Button>)}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="button" variant="outline" onClick={() => { setAdding(true); setError('') }}><Plus /> Sign in to another store</Button>
          <Button variant="outline" asChild><a href="/manage?new-store"><Plus /> Create another store</a></Button>
        </>}
      </DialogContent>
    </Dialog>
  )
}

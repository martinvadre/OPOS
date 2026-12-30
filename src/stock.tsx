import { useState, type FormEvent } from 'react'
import { unitLabel, type MeasurementUnit } from '../unit-conversion.mjs'
import { RecipeQuantity } from '@/recipe-quantity'
import { PackagePlus, Plus, SquarePen, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { money as formatMoney } from '@/money'

const units = ['pcs', 'ml', 'g', 'oz'] as const
type Unit = typeof units[number]
export type StockItem = {
  id: number
  name: string
  category?: string
  unit: Unit
  quantity: number
  density?: number | null
  unitCost: number
  packs?: { packSize: number; packCount: number }[]
  lastPurchase: { quantity: number; cost: number; packSize?: number; packCount?: number }
}
export type RecipeLine = { stockId: number; quantity: number; displayUnit?: MeasurementUnit }

const formatQuantity = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 })

export function RecipeEditor({ stock, recipe, onChange, id = 'product-stock-recipe', label = 'Stock recipe', stockCategory }: {
  stock: StockItem[]
  recipe: RecipeLine[]
  onChange: (recipe: RecipeLine[]) => void
  id?: string
  label?: string
  stockCategory?: string
}) {
  const eligibleStock = stockCategory ? stock.filter(item => item.category?.trim().toLowerCase() === stockCategory.toLowerCase()) : stock
  const unused = eligibleStock.filter(item => !recipe.some(line => line.stockId === item.id))
  const byId = new Map(stock.map(item => [item.id, item]))
  const cost = recipe.reduce((sum, line) => sum + line.quantity * (byId.get(line.stockId)?.unitCost ?? 0), 0)

  return <fieldset aria-labelledby={id} className="space-y-3">
    <div className="flex items-center justify-between">
      <span id={id} className="text-sm font-medium">{label} <span className="text-muted-foreground">(optional)</span></span>
      <Button type="button" variant="outline" size="sm" aria-label="Add ingredient" disabled={!unused.length || recipe.length >= 50}
        onClick={() => onChange([...recipe, { stockId: unused[0].id, quantity: 1 }])}><Plus />Add</Button>
    </div>
    {recipe.map((line, index) => {
      const item = byId.get(line.stockId)
      return <div key={index} className="grid grid-cols-[minmax(0,1fr)_7rem_2rem] items-center gap-2">
        <Select className="border border-input shadow-none" aria-label="Stock item" value={line.stockId} onChange={event => {
          onChange(recipe.map((entry, i) => i === index ? { stockId: Number(event.target.value), quantity: 1 } : entry))
        }}>
          {[...(item ? [item] : []), ...unused].map(choice => <option key={choice.id} value={choice.id} disabled={!!stockCategory && choice.category?.trim().toLowerCase() !== stockCategory.toLowerCase()} translate="no">{choice.name}</option>)}
        </Select>
        <RecipeQuantity item={item} value={line.quantity} displayUnit={line.displayUnit} label={`Quantity per item${item ? ` (${unitLabel(item.unit)})` : ''}`}
          onChange={quantity => onChange(recipe.map((entry, i) => i === index ? { ...entry, quantity } : entry))}
          onUnitChange={displayUnit => onChange(recipe.map((entry, i) => i === index ? { ...entry, displayUnit } : entry))}
        />
        <Button type="button" variant="outline" size="icon-sm" className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label="Remove ingredient" onClick={() => onChange(recipe.filter((_, i) => i !== index))}><X /></Button>
      </div>
    })}
    {eligibleStock.length === 0 && <p className="text-sm text-muted-foreground">{stockCategory ? 'Set a stock item category to Add-on first.' : 'Add ingredients and packaging on the Stock page first.'}</p>}
    {!!recipe.length && <p className="text-sm text-muted-foreground"><span>Recipe cost</span> {formatMoney(cost)}</p>}
  </fieldset>
}

export function StockPage({ stock, savePurchase, saveEdit, removeItem, sharedItems = false }: {
  stock: StockItem[]
  sharedItems?: boolean
  removeItem?: (id: number) => Promise<void>
  saveEdit: (id: number, input: { name: string; category?: string; density?: number | null; unit: Unit; quantity?: number; expectedQuantity?: number }) => Promise<void>
  savePurchase: (id: number | null, input: { name: string; category?: string; density?: number | null; unit: Unit; packSize: number; packCount: number; cost: number }) => Promise<void>
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const visibleStock = stock.filter(item => item.name.toLowerCase().includes(query) || (item.category || '').toLowerCase().includes(query))
  const categories = Array.from(new Set(['Add-on', 'Supply', 'Ingredient', ...stock.map(item => item.category || '').filter(Boolean)]))
  const [editing, setEditing] = useState(false)
  const [onHand, setOnHand] = useState('')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<StockItem | null>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [unit, setUnit] = useState<Unit>('pcs')
  const [density, setDensity] = useState('')
  const [packSize, setPackSize] = useState('')
  const [packCount, setPackCount] = useState('1')
  const [cost, setCost] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<StockItem | null>(null)

  async function confirmRemoval() {
    if (!removeItem || !removing || busy) return
    setBusy(true)
    setError('')
    try {
      await removeItem(removing.id)
      setRemoving(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove stock item')
    } finally {
      setBusy(false)
    }
  }

  function startPurchase(item: StockItem | null) {
    setEditing(false)
    setSelected(item)
    setName(item?.name ?? '')
    setCategory(item?.category || '')
    setUnit(item?.unit ?? 'pcs')
    setDensity(item?.density == null ? '' : String(item.density))
    setPackSize(item?.lastPurchase.packSize?.toString() ?? '')
    setPackCount('1')
    setCost('')
    setError('')
    setOpen(true)
  }

  function startEdit(item: StockItem) {
    startPurchase(item)
    setEditing(true)
    setOnHand(String(item.quantity))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (editing && selected) {
        const quantity = Number(onHand)
        await saveEdit(selected.id, {
          name, category: category.trim(), unit, density: unit === 'pcs' || density === '' ? null : Number(density),
          ...(quantity === selected.quantity ? {} : { quantity, expectedQuantity: selected.quantity }),
        })
      } else await savePurchase(selected?.id ?? null, { name, category: category.trim(), unit, density: unit === 'pcs' || density === '' ? null : Number(density), packSize: Number(packSize), packCount: Number(packCount), cost: Math.round(Number(cost) * 100) })
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save purchase')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="mb-inset flex min-h-[calc(var(--radius-card)*2)] flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[18pt] font-semibold leading-tight tracking-tight text-foreground sm:text-[21pt]">Stock</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Ingredients and packaging tracked across recipes</p>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <Input type="search" aria-label="Search stock" placeholder="Search stock…"
          className="h-11 min-w-32 flex-1 rounded-full sm:w-60"
          value={search} onChange={event => setSearch(event.target.value)} />
        {!sharedItems && <Button className="h-11 shrink-0 rounded-[9pt]" onClick={() => startPurchase(null)}><Plus />Add stock item</Button>}
      </div>
    </div>
    <Card className="gap-0 overflow-hidden py-0">
      <CardContent className="px-0">{visibleStock.length ? <Table>
        <TableHeader><TableRow>
          <TableHead className="w-[26%] first:pl-inset">Stock item</TableHead>
          <TableHead className="w-[18%]">Category</TableHead>
          <TableHead className="w-[16%]">On hand</TableHead>
          <TableHead className="w-[26%]">Packs on hand</TableHead>
          <TableHead className="w-[14%] text-right last:pr-inset">Actions</TableHead>
        </TableRow></TableHeader>
        <TableBody>{visibleStock.map(item => {
          const packs = item.packs || []
          const ungrouped = Math.max(0, Math.round((Math.max(0, item.quantity) - packs.reduce((sum, pack) => sum + pack.packSize * pack.packCount, 0)) * 1000) / 1000)
          return <TableRow key={item.id}>
          <TableCell className="font-medium first:pl-inset"><span translate="no">{item.name}</span></TableCell>
          <TableCell>{item.category ? <span translate="no">{item.category}</span> : <span className="text-muted-foreground">Uncategorized</span>}</TableCell>
          <TableCell className={`tabular-nums ${item.quantity <= 0 ? 'font-semibold text-destructive' : ''}`}><span className="inline-flex items-center gap-2">{formatQuantity.format(item.quantity)} {unitLabel(item.unit)}{item.quantity <= 0 ? <Badge variant="danger">Out of stock</Badge> : <Badge variant="success">In stock</Badge>}</span></TableCell>
          <TableCell>
            <div className="flex flex-wrap gap-x-2 gap-y-1">
              {packs.map(pack => <span key={pack.packSize} className="whitespace-nowrap">{formatQuantity.format(pack.packCount)} × {formatQuantity.format(pack.packSize)} {unitLabel(item.unit)}</span>)}
              {ungrouped > 0 && <span className="text-muted-foreground">{formatQuantity.format(ungrouped)} {unitLabel(item.unit)} <span>ungrouped</span></span>}
              {item.quantity <= 0 && <span className="text-muted-foreground">—</span>}
            </div>
          </TableCell>
          <TableCell className="text-right last:pr-2">
            <div className="flex justify-end gap-1">
              <Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`Edit ${item.name}`} title="Edit stock item" onClick={() => startEdit(item)}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><SquarePen /></span></Button>
              <Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`Restock ${item.name}`} title="Restock" onClick={() => startPurchase(item)}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><PackagePlus /></span></Button>
              {removeItem && <Button variant="ghost" size="icon" className="size-11 rounded-full text-destructive hover:text-destructive" aria-label={`Remove ${item.name}`} title="Remove stock item" onClick={() => { setError(''); setRemoving(item) }}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><Trash2 /></span></Button>}
            </div>
          </TableCell>
        </TableRow>})}</TableBody>
      </Table> : <p className="p-inset text-sm text-muted-foreground">{stock.length ? 'No matching stock items' : 'Add ingredients and packaging to start tracking stock.'}</p>}</CardContent>
    </Card>
    <Dialog open={!!removing} onOpenChange={value => { if (!value && !busy) setRemoving(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove stock item?</DialogTitle>
          <DialogDescription><span translate="no">{removing?.name}</span> will be removed from stock in every branch and unlinked from all menu and add-on recipes.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setRemoving(null)} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={confirmRemoval} disabled={busy || !removeItem}>Remove</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value) }}>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? 'Edit stock item' : selected ? 'Restock' : 'Add stock item'}</DialogTitle></DialogHeader>
        <form className="space-y-inset" onSubmit={submit}>
          {selected && (!editing || sharedItems) ? <p className="font-medium" translate="no">{selected.name}</p> : <>
            <div className="space-y-2"><Label htmlFor="stock-name">Name</Label><Input id="stock-name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="stock-category">Category <span className="text-muted-foreground">(optional)</span></Label><Select className="border border-input shadow-none" id="stock-category" value={category} onChange={event => setCategory(event.target.value)}><option value="">Uncategorized</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}</Select></div>
            <div className="space-y-2"><Label htmlFor="stock-unit">Unit</Label><Select className="border border-input shadow-none" id="stock-unit" value={unit} onChange={event => setUnit(event.target.value as Unit)}>
              {units.map(value => <option key={value} value={value}>{unitLabel(value)}</option>)}
            </Select></div>
            {unit !== 'pcs' && <div className="space-y-2"><Label htmlFor="stock-density">Density (g/ml) <span className="text-muted-foreground">(optional)</span></Label><Input id="stock-density" type="number" min="0.001" max="1000" step="any" placeholder="Required for g ↔ ml conversion" value={density} onChange={event => setDensity(event.target.value)} /></div>}
          </>}
          {editing ? <>
            <div className="space-y-2"><Label htmlFor="stock-on-hand">On hand</Label>
              <Input id="stock-on-hand" type="number" min={-1000000000} max={1000000000} step={unit === 'pcs' ? 1 : 0.001} required value={onHand} onChange={event => setOnHand(event.target.value)} />
            </div>
            {unit !== selected?.unit && <p className="text-sm text-muted-foreground">Changing the unit keeps the existing numbers. Adjust the on-hand quantity if needed.</p>}
            {selected && <section aria-labelledby="stock-latest-purchase" className="space-y-3 rounded-lg bg-muted/40 p-4">
              <h3 id="stock-latest-purchase" className="text-sm font-medium">Latest purchase</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                {selected.lastPurchase.packSize !== undefined && <div className="space-y-1"><dt className="text-muted-foreground">Pack size</dt><dd>{formatQuantity.format(selected.lastPurchase.packSize)} {unitLabel(selected.unit)}</dd></div>}
                {selected.lastPurchase.packCount !== undefined && <div className="space-y-1"><dt className="text-muted-foreground">Number of packs</dt><dd>{formatQuantity.format(selected.lastPurchase.packCount)}</dd></div>}
                <div className="space-y-1"><dt className="text-muted-foreground">Total quantity</dt><dd>{formatQuantity.format(selected.lastPurchase.quantity)} {unitLabel(selected.unit)}</dd></div>
                <div className="space-y-1"><dt className="text-muted-foreground">Total purchase cost (฿)</dt><dd>{formatMoney(selected.lastPurchase.cost)}</dd></div>
              </dl>
            </section>}
          </> : <>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-2"><Label htmlFor="stock-pack-size"><span>Pack size</span> ({unitLabel(unit)})</Label>
              <Input id="stock-pack-size" type="number" min={unit === 'pcs' ? 1 : 0.001} max={1000000000} step={unit === 'pcs' ? 1 : 0.001} required value={packSize} onChange={event => setPackSize(event.target.value)} />
            </div>
            <div className="space-y-2"><Label htmlFor="stock-pack-count">Number of packs</Label>
              <Input id="stock-pack-count" type="number" min={1} max={1000000000} step={1} required value={packCount} onChange={event => setPackCount(event.target.value)} />
            </div>
          </div>
          {Number(packSize) > 0 && Number(packCount) > 0 && <p className="text-sm text-muted-foreground"><span>Total quantity</span> {formatQuantity.format(Number(packSize) * Number(packCount))} {unitLabel(unit)}</p>}
          <div className="space-y-2"><Label htmlFor="stock-cost">Total purchase cost (฿)</Label>
            <Input id="stock-cost" type="number" min={0} max={1000000} step={0.01} required value={cost} onChange={event => setCost(event.target.value)} />
          </div>
          </>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>
}

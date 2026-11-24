import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RecipeQuantity } from '@/recipe-quantity'
import { Select } from '@/components/ui/select'
import { RecipeEditor, type RecipeLine, type StockItem } from '@/stock'

type AddonForm = { name: string; price: string; recipe: RecipeLine[] }

export function StockAddonEditor({ addon, stock, index, onChange, onRemove }: {
  addon: AddonForm
  stock: StockItem[]
  index: number
  onChange: (addon: AddonForm) => void
  onRemove: () => void
}) {
  const primary = stock.find(item => item.id === addon.recipe[0]?.stockId)
  const selected = primary ? String(primary.id) : addon.name ? 'existing' : ''

  function selectStock(value: string) {
    const item = stock.find(item => item.id === Number(value))
    if (!item) return
    const quantity = addon.recipe[0]?.stockId === item.id ? addon.recipe[0].quantity : 1
    onChange({ ...addon, name: item.name, recipe: [{ stockId: item.id, quantity }, ...addon.recipe.slice(1).filter(line => line.stockId !== item.id)] })
  }

  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_6rem_4.5rem_2rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_5rem_2rem]">
    <Select id={`addon-stock-${index}`} aria-label={`Add-on ${index + 1} stock item`} className="border border-input shadow-none" value={selected} onChange={event => selectStock(event.target.value)} required>
      <option value="" disabled>Choose stock item</option>
      {selected === 'existing' && <option value="existing">{addon.name}</option>}
      {stock.map(item => <option key={item.id} value={item.id} translate="no">{item.name}</option>)}
    </Select>
    <RecipeQuantity id={`addon-quantity-${index}`} label={`Add-on ${index + 1} quantity`} item={primary} value={addon.recipe[0]?.quantity || 0} displayUnit={addon.recipe[0]?.displayUnit}
      onChange={quantity => onChange({ ...addon, recipe: addon.recipe.map((line, i) => i === 0 ? { ...line, quantity } : line) })}
      onUnitChange={displayUnit => onChange({ ...addon, recipe: addon.recipe.map((line, i) => i === 0 ? { ...line, displayUnit } : line) })}
    />
    <div className="relative min-w-0">
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-sm text-muted-foreground">฿</span>
      <Input id={`addon-price-${index}`} aria-label={`Add-on ${index + 1} price in baht`} title="Price (฿)" className="pl-6 pr-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" type="number" min="0" step="0.01" placeholder="0.00" value={addon.price} required onChange={event => onChange({ ...addon, price: event.target.value })} />
    </div>
    <Button type="button" variant="outline" size="icon-sm" className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Remove add-on ${index + 1}`} onClick={onRemove}><X /></Button>
    {addon.recipe.length > 1 && <details className="col-span-full space-y-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground">Additional ingredients</summary>
      <RecipeEditor id={`addon-extra-${index}`} label="Additional ingredients" stockCategory="Add-on" stock={stock.filter(item => item.id !== addon.recipe[0]?.stockId)} recipe={addon.recipe.slice(1)} onChange={recipe => onChange({ ...addon, recipe: [addon.recipe[0], ...recipe] })} />
    </details>}
  </div>
}

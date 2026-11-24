import { useEffect, useRef, useState } from 'react'
import { convertQuantity, unitLabel, type MeasurementUnit } from '../unit-conversion.mjs'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import type { StockItem } from '@/stock'

const format = (quantity: number | null) => quantity ? String(Number(quantity.toPrecision(10))) : ''

export function RecipeQuantity({ item, value, displayUnit, onChange, onUnitChange, id, label }: {
  item?: StockItem
  value: number
  displayUnit?: MeasurementUnit
  onChange: (quantity: number) => void
  onUnitChange: (unit: MeasurementUnit) => void
  id?: string
  label: string
}) {
  const baseUnit = item?.unit || 'g'
  const requestedUnit = displayUnit || baseUnit
  const unit = convertQuantity(1, baseUnit, requestedUnit, item?.density) === null ? baseUnit : requestedUnit
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(() => format(convertQuantity(value, baseUnit, unit, item?.density)))
  const previous = useRef({ value, unit, itemId: item?.id, density: item?.density })

  useEffect(() => {
    const saved = previous.current
    if (saved.value === value && saved.unit === unit && saved.itemId === item?.id && saved.density === item?.density) return
    previous.current = { value, unit, itemId: item?.id, density: item?.density }
    inputRef.current?.setCustomValidity('')
    setText(format(convertQuantity(value, baseUnit, unit, item?.density)))
  }, [value, unit, baseUnit, item?.id, item?.density])

  function updateQuantity(input: HTMLInputElement) {
    setText(input.value)
    const converted = convertQuantity(Number(input.value), unit, baseUnit, item?.density)
    if (converted === null) return
    const quantity = Math.round(converted * 1000) / 1000
    const valid = input.value === '' || (quantity > 0 && quantity <= 100000 && (baseUnit !== 'pcs' || Number.isInteger(quantity)))
    input.setCustomValidity(valid ? '' : 'Enter a valid quantity in stock units')
    previous.current = { value: quantity, unit, itemId: item?.id, density: item?.density }
    onChange(quantity)
  }

  return <div className="relative min-w-0" title={item && item.unit !== 'pcs' && !item.density ? 'Set density in Stock for g ↔ ml conversions.' : undefined}>
    <Input ref={inputRef} id={id} aria-label={label} className="pl-2 pr-11 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" type="number" min={baseUnit === 'pcs' ? 1 : 0.000000001} step={baseUnit === 'pcs' ? 1 : 'any'} value={text} placeholder="Qty" disabled={!item} required={!!item} onChange={event => updateQuantity(event.currentTarget)} />
    {baseUnit === 'pcs' ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">pcs</span> : <div className="absolute inset-y-0 right-1 flex items-center">
      <Select compact aria-label={label + ' unit'} value={unit} disabled={!item} className="h-7 w-10 rounded-sm border-0 bg-transparent ps-0 pe-4 text-xs shadow-none" onChange={event => {
        const next = event.target.value as MeasurementUnit
        onUnitChange(next)
      }}>
        {(['g', 'ml', 'oz'] as const).map(choice => <option key={choice} value={choice} disabled={convertQuantity(1, baseUnit, choice, item?.density) === null}>{unitLabel(choice)}</option>)}
      </Select>
    </div>}
  </div>
}

export const units = ['pcs', 'ml', 'g', 'oz']
export const ML_PER_FLUID_OUNCE = 29.5735295625

export const unitLabel = unit => unit === 'oz' ? 'fl oz' : unit

export function convertQuantity(quantity, from, to, density) {
  if (!Number.isFinite(quantity) || !units.includes(from) || !units.includes(to)) return null
  if (from === to) return quantity
  if (from === 'pcs' || to === 'pcs') return null
  const hasDensity = Number.isFinite(density) && density > 0
  if ((from === 'g' || to === 'g') && !hasDensity) return null
  const milliliters = from === 'g' ? quantity / density : from === 'oz' ? quantity * ML_PER_FLUID_OUNCE : quantity
  return to === 'g' ? milliliters * density : to === 'oz' ? milliliters / ML_PER_FLUID_OUNCE : milliliters
}

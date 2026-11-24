export type MeasurementUnit = 'pcs' | 'ml' | 'g' | 'oz'
export const units: MeasurementUnit[]
export const ML_PER_FLUID_OUNCE: number
export function unitLabel(unit: MeasurementUnit): string
export function convertQuantity(quantity: number, from: MeasurementUnit, to: MeasurementUnit, density?: number | null): number | null

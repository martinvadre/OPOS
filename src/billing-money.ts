const zeroDecimal = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'])

export type MoneyPrice = {
  amount: number
  currency: string
  interval: 'day' | 'week' | 'month' | 'year'
  intervalCount: number
  currencies?: { currency: string; amount: number }[]
}

export function formatStripeAmount(amount: number, currency: string) {
  const code = currency.toLowerCase()
  const major = zeroDecimal.has(code) ? amount : amount / 100
  const whole = zeroDecimal.has(code) ? Number.isInteger(amount) : Number.isInteger(amount) && amount % 100 === 0
  const digits = whole ? 0 : 2
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: code.toUpperCase(), currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(major)
}

export function formatStripePrice(price: MoneyPrice) {
  const unit = price.intervalCount === 1 ? price.interval : `${price.intervalCount} ${price.interval}s`
  return `${formatStripeAmount(price.amount, price.currency)} / ${unit}`
}

export function amountForCurrency(price: MoneyPrice, currency: string) {
  const match = price.currencies?.find(item => item.currency === currency)
  if (match) return match.amount
  return price.currency === currency ? price.amount : null
}

export function priceInCurrency(price: MoneyPrice, currency: string | null | undefined): MoneyPrice {
  if (!currency) return price
  const amount = amountForCurrency(price, currency)
  if (amount == null) return price
  return { ...price, amount, currency }
}

const offeredCurrencies = new Set(['thb', 'usd'])

export function currencyCodes(price: MoneyPrice) {
  const codes = price.currencies?.length ? price.currencies.map(item => item.currency) : [price.currency]
  return codes.filter(code => offeredCurrencies.has(code))
}

export function currencyChoiceVisible(codes: string[]) {
  return codes.includes('thb') && codes.includes('usd')
}

export function segmentStep(index: number, length: number, key: string) {
  if (length < 1) return 0
  const current = index < 0 ? 0 : index
  if (key === 'Home') return 0
  if (key === 'End') return length - 1
  if (key === 'ArrowRight' || key === 'ArrowDown') return (current + 1) % length
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (current - 1 + length) % length
  return current
}

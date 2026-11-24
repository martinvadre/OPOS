import type { RecipeLine, StockItem } from './stock'

export type CostAddon = { name: string; price: number; recipe?: RecipeLine[] }
export type CostProduct = { id: number; name: string; category?: string; recipe?: RecipeLine[]; addons: CostAddon[] }
export type CostSale = {
  id: number
  date: string
  total: number
  discount?: number
  payment: string
  promotion?: { categories?: string[] | null; productIds?: number[] | null } | null
  items: { id: number; name: string; category?: string; price: number; quantity: number; addons?: CostAddon[]; cost?: number | null }[]
}
export type Expense = { id: number; date: string; category: string; description: string; amount: number }
export type ExpenseInput = Omit<Expense, 'id'> & { requestId?: string }
export type ProfitLine = { id: number; name: string; quantity: number; revenue: number; cost: number | null; profit: number | null; estimated: boolean }
export type ProfitOrder = { sale: CostSale; lines: ProfitLine[]; revenue: number; cost: number | null; profit: number | null; estimated: boolean }

export function financeDay(date: string) {
  const day = new Date(date)
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

function estimatedCost(item: CostSale['items'][number], products: CostProduct[], stock: StockItem[]) {
  const product = products.find(product => product.id === item.id)
  if (!product) return null
  const recipes = [product.recipe, ...(item.addons || []).map(addon => product.addons.find(current => current.name.toLowerCase() === addon.name.toLowerCase())?.recipe)]
  let cost = 0
  for (const recipe of recipes) {
    if (!recipe?.length) return null
    for (const line of recipe) {
      const ingredient = stock.find(ingredient => ingredient.id === line.stockId)
      if (!ingredient || !Number.isFinite(ingredient.unitCost)) return null
      cost += ingredient.unitCost * line.quantity * item.quantity
    }
  }
  const rounded = Math.round(cost)
  return Number.isSafeInteger(rounded) ? rounded : null
}

function discountShares(sale: CostSale) {
  const gross = sale.items.map(item => item.price * item.quantity)
  const discount = Math.max(0, gross.reduce((sum, value) => sum + value, 0) - sale.total)
  const promotion = sale.promotion
  let eligible = sale.items.map((item, index) => ({ index, weight: gross[index] })).filter(({ index, weight }) => weight > 0 && (
    promotion?.categories != null ? promotion.categories.includes(sale.items[index].category || '') : !promotion?.productIds || promotion.productIds.includes(sale.items[index].id)
  ))
  if (!eligible.length) eligible = gross.map((weight, index) => ({ index, weight })).filter(entry => entry.weight > 0)
  const total = eligible.reduce((sum, entry) => sum + entry.weight, 0)
  const shares = gross.map(() => 0)
  if (!total || !discount) return shares
  const fractions = eligible.map(entry => {
    const share = discount * entry.weight / total
    shares[entry.index] = Math.floor(share)
    return { index: entry.index, fraction: share - Math.floor(share) }
  }).sort((a, b) => b.fraction - a.fraction || a.index - b.index)
  const remaining = discount - shares.reduce((sum, value) => sum + value, 0)
  for (let index = 0; index < remaining; index++) shares[fractions[index].index]++
  return shares
}

export function summarizeFinance(sales: CostSale[], products: CostProduct[], stock: StockItem[]) {
  const orders: ProfitOrder[] = sales.map(sale => {
    const discounts = discountShares(sale)
    const lines = sale.items.map((item, index): ProfitLine => {
      const recorded = typeof item.cost === 'number' && Number.isSafeInteger(item.cost) && item.cost >= 0
      const cost = recorded ? item.cost! : estimatedCost(item, products, stock)
      const revenue = item.price * item.quantity - discounts[index]
      return { id: item.id, name: item.name, quantity: item.quantity, revenue, cost, profit: cost === null ? null : revenue - cost, estimated: !recorded && cost !== null }
    })
    const cost = lines.some(line => line.cost === null) ? null : lines.reduce((sum, line) => sum + line.cost!, 0)
    return { sale, lines, revenue: sale.total, cost, profit: cost === null ? null : sale.total - cost, estimated: lines.some(line => line.estimated) }
  })
  const menu = new Map<number, ProfitLine>()
  for (const order of orders) {
    for (const line of order.lines) {
      const row = menu.get(line.id)
      if (!row) { menu.set(line.id, { ...line }); continue }
      row.quantity += line.quantity
      row.revenue += line.revenue
      row.cost = row.cost === null || line.cost === null ? null : row.cost + line.cost
      row.profit = row.cost === null ? null : row.revenue - row.cost
      row.estimated ||= line.estimated
    }
  }
  const revenue = orders.reduce((sum, order) => sum + order.revenue, 0)
  const cost = orders.some(order => order.cost === null) ? null : orders.reduce((sum, order) => sum + order.cost!, 0)
  return {
    orders,
    menu: Array.from(menu.values()).sort((a, b) => b.revenue - a.revenue),
    revenue, cost,
    grossProfit: cost === null ? null : revenue - cost,
    estimated: orders.some(order => order.estimated),
    missing: orders.flatMap(order => order.lines).filter(line => line.cost === null).length,
  }
}

function csvCell(value: string | number | null) {
  let text = value === null ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

export function financeCsv(summary: ReturnType<typeof summarizeFinance>, expenses: Expense[], from: string, to: string) {
  const amount = (value: number | null) => value === null ? null : value / 100
  const expenseTotal = expenses.reduce((sum, expense) => sum + expense.amount, 0)
  const rows: (string | number | null)[][] = [
    ['Type', 'Reference', 'Date', 'Item', 'Quantity', 'Net sales (THB)', 'Ingredient cost (THB)', 'Expense (THB)', 'Profit (THB)', 'Cost status'],
    ['Summary', '', from + ' to ' + to, '', '', amount(summary.revenue), amount(summary.cost), amount(expenseTotal), summary.grossProfit === null ? null : amount(summary.grossProfit - expenseTotal), summary.missing ? 'Missing costs' : summary.estimated ? 'Estimated' : 'Recorded'],
  ]
  for (const order of summary.orders) {
    rows.push(['Order', order.sale.id, order.sale.date, '', '', amount(order.revenue), amount(order.cost), '', amount(order.profit), order.cost === null ? 'Missing costs' : order.estimated ? 'Estimated' : 'Recorded'])
    for (const line of order.lines) rows.push(['Order item', order.sale.id, order.sale.date, line.name, line.quantity, amount(line.revenue), amount(line.cost), '', amount(line.profit), line.cost === null ? 'Missing costs' : line.estimated ? 'Estimated' : 'Recorded'])
  }
  for (const line of summary.menu) rows.push(['Menu', line.id, '', line.name, line.quantity, amount(line.revenue), amount(line.cost), '', amount(line.profit), line.cost === null ? 'Missing costs' : line.estimated ? 'Estimated' : 'Recorded'])
  for (const expense of expenses) rows.push(['Expense', expense.id, expense.date, expense.category + (expense.description ? ' · ' + expense.description : ''), '', '', '', amount(expense.amount), '', 'Recorded'])
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')
}

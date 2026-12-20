import { useState, type FormEvent, type ReactNode } from 'react'
import { ChevronRight, Download, Plus, SquarePen, Trash2 } from 'lucide-react'
import { summarizeFinance, financeCsv, financeDay, type CostProduct, type CostSale, type Expense, type ExpenseInput, type ProfitOrder } from '@/finance'
import { formatDate, type Language } from '@/language'
import type { StockItem } from '@/stock'
import { PillSelector } from '@/category-selector'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const money = (value: number | null) => value === null ? '—' : new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' }).format(value / 100)
const margin = (profit: number | null, revenue: number) => profit === null || !revenue ? '—' : (profit / revenue * 100).toFixed(1) + '%'
const cardClass = 'gap-0 overflow-hidden border-0 bg-background py-0 shadow-sm'

function CostStatus({ cost, estimated }: { cost: number | null; estimated: boolean }) {
  if (cost !== null && !estimated) return null
  return <span className="block text-xs text-muted-foreground">{cost === null ? 'Missing costs' : 'Estimated'}</span>
}

export function DashboardPage({ sales, products, stock, expenses, from, to, language, datePicker, onSaveExpense, onDeleteExpense }: {
  language: Language
  sales: CostSale[]
  products: CostProduct[]
  stock: StockItem[]
  expenses: Expense[]
  from: string
  to: string
  datePicker: ReactNode
  onSaveExpense: (id: number | null, input: ExpenseInput) => Promise<void>
  onDeleteExpense: (id: number) => Promise<void>
}) {
  const [view, setView] = useState<'orders' | 'menu' | 'expenses'>('orders')
  const [orderId, setOrderId] = useState<number | null>(null)
  const [menuId, setMenuId] = useState<number | null>(null)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const [date, setDate] = useState(to)
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [expenseRequestId, setExpenseRequestId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const validRange = from <= to && (Date.parse(to) - Date.parse(from)) / 86400000 < 366
  const periodSales = validRange ? sales.filter(sale => { const day = financeDay(sale.date); return day >= from && day <= to }) : []
  const periodExpenses = validRange ? expenses.filter(expense => expense.date >= from && expense.date <= to).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id) : []
  const summary = summarizeFinance(periodSales, products, stock)
  const expenseTotal = periodExpenses.reduce((sum, expense) => sum + expense.amount, 0)
  const profit = summary.grossProfit === null ? null : summary.grossProfit - expenseTotal
  const order = summary.orders.find(order => order.sale.id === orderId)
  const menu = summary.menu.find(item => item.id === menuId)
  const categories = Array.from(new Set(['Gas', 'Electricity', 'Water', 'Rent', 'Transport', 'Other', ...expenses.map(expense => expense.category)]))

  function startExpense(expense: Expense | null) {
    setEditing(expense)
    setDate(expense?.date || to)
    setCategory(expense?.category || '')
    setDescription(expense?.description || '')
    setAmount(expense ? (expense.amount / 100).toFixed(2) : '')
    setExpenseRequestId(crypto.randomUUID())
    setError('')
    setExpenseOpen(true)
  }

  async function saveExpense(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const cents = Math.round(Number(amount) * 100)
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || cents <= 0 || cents > 100000000) { setError('Enter a valid expense amount'); return }
    setBusy(true)
    setError('')
    try {
      await onSaveExpense(editing?.id ?? null, { date, category, description, amount: cents, requestId: expenseRequestId })
      setExpenseOpen(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
    finally { setBusy(false) }
  }

  async function removeExpense() {
    if (!deleting || busy) return
    setBusy(true)
    setError('')
    try { await onDeleteExpense(deleting.id); setDeleting(null) }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
    finally { setBusy(false) }
  }

  function exportCsv() {
    const blob = new Blob([financeCsv(summary, periodExpenses, from, to)], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `opos-profit-${from}-to-${to}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  function orderTable(orders: ProfitOrder[]) {
    return <Table>
      <TableHeader><TableRow><TableHead className="first:pl-inset">Order</TableHead><TableHead>Date</TableHead><TableHead className="text-right">Net sales</TableHead><TableHead className="text-right">Ingredient cost</TableHead><TableHead className="text-right">Gross profit</TableHead><TableHead className="text-right last:pr-inset">Margin</TableHead></TableRow></TableHeader>
      <TableBody>{orders.map(order => <TableRow key={order.sale.id}>
        <TableCell className="first:pl-inset"><button className="inline-flex items-center gap-1 font-medium text-primary-ink hover:underline" onClick={() => { setMenuId(null); setOrderId(order.sale.id) }}>#{order.sale.id}<ChevronRight className="size-4" /></button></TableCell>
        <TableCell className="whitespace-nowrap">{formatDate(order.sale.date, language)}</TableCell>
        <TableCell className="text-right">{money(order.revenue)}</TableCell>
        <TableCell className="text-right">{money(order.cost)}<CostStatus cost={order.cost} estimated={order.estimated} /></TableCell>
        <TableCell className={`text-right ${order.profit !== null && order.profit < 0 ? 'text-destructive' : ''}`}>{money(order.profit)}</TableCell>
        <TableCell className="text-right last:pr-inset">{margin(order.profit, order.revenue)}</TableCell>
      </TableRow>)}</TableBody>
    </Table>
  }

  return <>
    <div className="mb-inset flex min-h-[calc(var(--radius-card)*2)] flex-wrap items-center justify-between gap-3">
      <h1 className="text-[21pt] font-bold leading-tight tracking-tight">Dashboard</h1>
      {datePicker}
    </div>
    {!validRange && <p role="alert" className="mb-inset text-sm text-destructive">Choose a date range of up to 366 days.</p>}
    <div className="mb-inset grid gap-inset sm:grid-cols-2 xl:grid-cols-4">
      {[{ title: 'Net sales', value: summary.revenue }, { title: 'Ingredient cost', value: summary.cost }, { title: 'Operating expenses', value: expenseTotal }, { title: 'Profit after expenses', value: profit }].map(card => <Card key={card.title} className="gap-0 border-0 bg-background p-inset shadow-sm"><CardContent className="space-y-2 px-0"><h2 className="text-sm text-muted-foreground">{card.title}</h2><strong className={`block text-2xl tracking-tight ${card.value !== null && card.value < 0 ? 'text-destructive' : ''}`}>{money(card.value)}</strong></CardContent></Card>)}
    </div>
    <div className="mb-inset space-y-1 text-sm text-muted-foreground">
      <p>Order and menu profit is after discounts and ingredient costs. Shared expenses are deducted from the dashboard total.</p>
      {summary.estimated && <p>Older sales use current recipe costs and are marked Estimated.</p>}
      {summary.missing > 0 && <p>Some items need stock recipes, including selected add-ons. Their profit is unavailable until costs are known.</p>}
    </div>
    <div className="mb-inset flex flex-wrap items-center justify-between gap-3">
      <PillSelector
        options={[{ value: 'orders', label: 'Orders' }, { value: 'menu', label: 'Menu profitability' }, { value: 'expenses', label: 'Expenses' }] as const}
        value={view}
        onChange={setView}
        label="Dashboard views"
      />
      <div className="flex flex-wrap gap-2"><Button variant="outline" className="rounded-full border-0 shadow-sm" onClick={exportCsv} disabled={!validRange}><Download />Export CSV</Button><Button className="rounded-full" onClick={() => startExpense(null)}><Plus />Add expense</Button></div>
    </div>
    {view === 'orders' && <Card className={cardClass}><CardContent className="px-0">{summary.orders.length ? orderTable(summary.orders) : <p className="p-inset text-sm text-muted-foreground">No sales in this date range.</p>}</CardContent></Card>}
    {view === 'menu' && <Card className={cardClass}><CardContent className="px-0">{summary.menu.length ? <Table>
      <TableHeader><TableRow><TableHead className="first:pl-inset">Menu item</TableHead><TableHead className="text-right">Quantity sold</TableHead><TableHead className="text-right">Net sales</TableHead><TableHead className="text-right">Ingredient cost</TableHead><TableHead className="text-right">Gross profit</TableHead><TableHead className="text-right last:pr-inset">Margin</TableHead></TableRow></TableHeader>
      <TableBody>{summary.menu.map(item => <TableRow key={item.id}><TableCell className="first:pl-inset"><button className="inline-flex items-center gap-1 font-medium text-primary-ink hover:underline" onClick={() => setMenuId(item.id)}><span translate="no">{item.name}</span><ChevronRight className="size-4" /></button></TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{money(item.revenue)}</TableCell><TableCell className="text-right">{money(item.cost)}<CostStatus cost={item.cost} estimated={item.estimated} /></TableCell><TableCell className={`text-right ${item.profit !== null && item.profit < 0 ? 'text-destructive' : ''}`}>{money(item.profit)}</TableCell><TableCell className="text-right last:pr-inset">{margin(item.profit, item.revenue)}</TableCell></TableRow>)}</TableBody>
    </Table> : <p className="p-inset text-sm text-muted-foreground">No items sold in this date range.</p>}</CardContent></Card>}
    {view === 'expenses' && <Card className={cardClass}><CardContent className="px-0">{periodExpenses.length ? <Table>
      <TableHeader><TableRow><TableHead className="first:pl-inset">Date</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="text-right last:pr-inset">Actions</TableHead></TableRow></TableHeader>
      <TableBody>{periodExpenses.map(expense => <TableRow key={expense.id}><TableCell className="whitespace-nowrap first:pl-inset">{expense.date}</TableCell><TableCell translate="no">{expense.category}</TableCell><TableCell translate="no">{expense.description || '—'}</TableCell><TableCell className="text-right">{money(expense.amount)}</TableCell><TableCell className="text-right last:pr-inset"><div className="flex justify-end gap-1"><Button variant="ghost" size="icon-sm" aria-label="Edit expense" onClick={() => startExpense(expense)}><SquarePen /></Button><Button variant="ghost" size="icon-sm" className="text-destructive" aria-label="Remove expense" onClick={() => { setError(''); setDeleting(expense) }}><Trash2 /></Button></div></TableCell></TableRow>)}</TableBody>
    </Table> : <p className="p-inset text-sm text-muted-foreground">No expenses in this date range.</p>}</CardContent></Card>}
    <Dialog open={!!order} onOpenChange={open => { if (!open) setOrderId(null) }}>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle><span>Order</span> #{order?.sale.id}</DialogTitle></DialogHeader>
        {order && <><p className="text-sm text-muted-foreground">{formatDate(order.sale.date, language)}</p><div className="overflow-x-auto"><Table className="[--table-separator-inset:0px]"><TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Net sales</TableHead><TableHead className="text-right">Ingredient cost</TableHead><TableHead className="text-right">Gross profit</TableHead></TableRow></TableHeader><TableBody>{order.lines.map((line, index) => <TableRow key={index}><TableCell><span translate="no">{line.quantity} × {line.name}</span><span className="block text-xs text-muted-foreground" translate="no">{order.sale.items[index].addons?.map(addon => addon.name).join(', ')}</span></TableCell><TableCell className="text-right">{money(line.revenue)}</TableCell><TableCell className="text-right">{money(line.cost)}<CostStatus cost={line.cost} estimated={line.estimated} /></TableCell><TableCell className="text-right">{money(line.profit)}</TableCell></TableRow>)}</TableBody></Table></div><div className="flex justify-between font-semibold"><span>Gross profit</span><span>{money(order.profit)}</span></div></>}
      </DialogContent>
    </Dialog>
    <Dialog open={!!menu} onOpenChange={open => { if (!open) setMenuId(null) }}>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle translate="no">{menu?.name}</DialogTitle></DialogHeader>
        {menu && <><div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><span><span>Net sales</span> {money(menu.revenue)}</span><span><span>Ingredient cost</span> {money(menu.cost)}</span><span><span>Gross profit</span> {money(menu.profit)}</span></div><p className="text-sm text-muted-foreground">Orders containing this menu item</p><div className="overflow-x-auto">{orderTable(summary.orders.filter(order => order.lines.some(line => line.id === menu.id)))}</div></>}
      </DialogContent>
    </Dialog>
    <Dialog open={expenseOpen} onOpenChange={open => { if (!busy) setExpenseOpen(open) }}>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-24pt)] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? 'Edit expense' : 'Add expense'}</DialogTitle></DialogHeader>
        <form className="space-y-inset" onSubmit={saveExpense}>
          <p className="text-sm text-muted-foreground">Stock purchases are reflected in recipe costs. Enter shared expenses such as gas here.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="expense-date">Date</Label>
              <Input id="expense-date" type="date" className="max-w-full appearance-none" value={date} onChange={event => setDate(event.target.value)} required />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="expense-amount">Amount (฿)</Label>
              <Input id="expense-amount" type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} required />
            </div>
          </div>
          <div className="space-y-2"><Label htmlFor="expense-category">Category</Label><Input id="expense-category" list="expense-categories" placeholder="e.g. Gas" value={category} onChange={event => setCategory(event.target.value)} maxLength={60} required /><datalist id="expense-categories">{categories.map(category => <option key={category} value={category} />)}</datalist></div>
          <div className="space-y-2"><Label htmlFor="expense-description">Description <span className="text-muted-foreground">(optional)</span></Label><Input id="expense-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={200} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setExpenseOpen(false)}>Cancel</Button><Button disabled={busy}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <AlertDialog open={!!deleting} onOpenChange={open => { if (!open && !busy) setDeleting(null) }}>
      <AlertDialogContent aria-describedby={undefined}><AlertDialogHeader><AlertDialogTitle>Remove expense?</AlertDialogTitle></AlertDialogHeader>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={busy} onClick={event => { event.preventDefault(); removeExpense() }}>Remove</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </>
}

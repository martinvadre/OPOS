import { useState, type FormEvent, type ReactNode } from 'react'
import { ChevronRight, Download, Package, Plus, Receipt, ReceiptText, SquarePen, Trash2, TrendingUp, Utensils, Wallet } from 'lucide-react'
import { summarizeFinance, financeCsv, financeDay, type CostProduct, type CostSale, type Expense, type ExpenseInput, type ProfitOrder } from '@/finance'
import { formatDate, type Language } from '@/language'
import type { StockItem } from '@/stock'
import { PillSelector } from '@/category-selector'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardGroup } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { moneyOrDash as money } from '@/money'
const margin = (profit: number | null, revenue: number) => profit === null || !revenue ? '—' : (profit / revenue * 100).toFixed(1) + '%'
const cardClass = 'gap-0 overflow-hidden py-0'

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
        <TableCell className="text-right tabular-nums">{money(order.revenue)}</TableCell>
        <TableCell className="text-right tabular-nums">{money(order.cost)}<CostStatus cost={order.cost} estimated={order.estimated} /></TableCell>
        <TableCell className={`text-right tabular-nums ${order.profit !== null && order.profit < 0 ? 'text-destructive' : ''}`}>{money(order.profit)}</TableCell>
        <TableCell className="text-right tabular-nums last:pr-inset">{margin(order.profit, order.revenue)}</TableCell>
      </TableRow>)}</TableBody>
    </Table>
  }

  return <>
    <div className="mb-inset flex min-h-[calc(var(--radius-card)*2)] flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[18pt] font-semibold leading-tight tracking-tight text-foreground sm:text-[21pt]">Dashboard</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Profit after discounts, ingredient costs, and shared expenses</p>
      </div>
      {datePicker}
    </div>
    {!validRange && <p role="alert" className="mb-inset text-sm text-destructive">Choose a date range of up to 366 days.</p>}
    <div className="mb-inset grid gap-inset sm:grid-cols-2 xl:grid-cols-4">
      {[
        { title: 'Net sales', value: summary.revenue, icon: TrendingUp, badge: 'bg-primary-soft text-primary-ink' },
        { title: 'Ingredient cost', value: summary.cost, icon: Package, badge: 'bg-[#eef1f6] text-[#475467]' },
        { title: 'Operating expenses', value: expenseTotal, icon: Receipt, badge: 'bg-[#fffaeb] text-[#b54708]' },
        { title: 'Profit after expenses', value: profit, icon: Wallet, badge: profit !== null && profit < 0 ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]' : 'bg-[#ecfdf3] text-[#067647]' },
      ].map(card => {
        const Icon = card.icon
        const marginValue = card.title === 'Profit after expenses' && summary.revenue ? margin(profit, summary.revenue) : null
        return <Card key={card.title} className="gap-0 rounded-[14pt] p-inset">
          <CardContent className="px-0">
            <div className="flex items-center gap-2"><span className={`grid size-7 place-items-center rounded-[8pt] ${card.badge}`}><Icon className="size-4" /></span><h2 className="text-sm font-medium text-muted-foreground">{card.title}</h2></div>
            <strong className={`mt-3 block text-[22pt] font-bold tracking-tight tabular-nums sm:text-[24pt] ${card.value !== null && card.value < 0 ? 'text-destructive' : ''}`}>{money(card.value)}</strong>
            <div className="mt-3 flex items-center justify-between border-t-[0.75pt] border-border/70 pt-2.5 text-xs text-muted-foreground">
              <span>{card.title === 'Ingredient cost' && summary.estimated ? <Badge variant="neutral">Estimated</Badge> : card.title === 'Ingredient cost' && summary.missing > 0 ? <Badge variant="warning">Missing costs</Badge> : card.title === 'Profit after expenses' && marginValue ? <Badge variant={profit !== null && profit >= 0 ? 'success' : 'danger'}>{marginValue}</Badge> : '\u00a0'}</span>
            </div>
          </CardContent>
        </Card>
      })}
    </div>
    <div className="mb-inset space-y-1 text-sm text-muted-foreground">
      <p>Order and menu profit is after discounts and ingredient costs. Shared expenses are deducted from the dashboard total.</p>
      {summary.estimated && <p>Older sales use current recipe costs and are marked Estimated.</p>}
      {summary.missing > 0 && <p>Some items need stock recipes, including selected add-ons. Their profit is unavailable until costs are known.</p>}
    </div>
    <div className="mb-inset flex flex-wrap items-center justify-between gap-3">
      <PillSelector
        variant="segmented"
        options={[{ value: 'orders', label: 'Orders', icon: <ReceiptText /> }, { value: 'menu', label: 'Menu', icon: <Utensils /> }, { value: 'expenses', label: 'Expenses', icon: <Wallet /> }] as const}
        value={view}
        onChange={setView}
        label="Dashboard views"
      />
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => startExpense(null)}><Plus />Add expense</Button><Button variant="outline" onClick={exportCsv} disabled={!validRange}><Download />Export CSV</Button></div>
    </div>
    {view === 'orders' && <CardGroup><div className="mb-2 flex items-center gap-2 px-1"><ReceiptText className="size-4 text-primary-ink" /><span className="text-sm font-medium">Orders</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{summary.orders.length}</span></div><Card className={cardClass}><CardContent className="px-0">{summary.orders.length ? orderTable(summary.orders) : <p className="p-inset text-sm text-muted-foreground">No sales in this date range.</p>}</CardContent></Card></CardGroup>}
    {view === 'menu' && <CardGroup><div className="mb-2 flex items-center gap-2 px-1"><Utensils className="size-4 text-primary-ink" /><span className="text-sm font-medium">Menu</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{summary.menu.length}</span></div><Card className={cardClass}><CardContent className="px-0">{summary.menu.length ? <Table>
      <TableHeader><TableRow><TableHead className="first:pl-inset">Menu item</TableHead><TableHead className="text-right">Quantity sold</TableHead><TableHead className="text-right">Net sales</TableHead><TableHead className="text-right">Ingredient cost</TableHead><TableHead className="text-right">Gross profit</TableHead><TableHead className="text-right last:pr-inset">Margin</TableHead></TableRow></TableHeader>
      <TableBody>{summary.menu.map(item => <TableRow key={item.id}><TableCell className="first:pl-inset"><button className="inline-flex items-center gap-1 font-medium text-primary-ink hover:underline" onClick={() => setMenuId(item.id)}><span translate="no">{item.name}</span><ChevronRight className="size-4" /></button></TableCell><TableCell className="text-right tabular-nums">{item.quantity}</TableCell><TableCell className="text-right tabular-nums">{money(item.revenue)}</TableCell><TableCell className="text-right tabular-nums">{money(item.cost)}<CostStatus cost={item.cost} estimated={item.estimated} /></TableCell><TableCell className={`text-right tabular-nums ${item.profit !== null && item.profit < 0 ? 'text-destructive' : ''}`}>{money(item.profit)}</TableCell><TableCell className="text-right tabular-nums last:pr-inset">{margin(item.profit, item.revenue)}</TableCell></TableRow>)}</TableBody>
    </Table> : <p className="p-inset text-sm text-muted-foreground">No items sold in this date range.</p>}</CardContent></Card></CardGroup>}
    {view === 'expenses' && <CardGroup><div className="mb-2 flex items-center gap-2 px-1"><Wallet className="size-4 text-primary-ink" /><span className="text-sm font-medium">Expenses</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{periodExpenses.length}</span></div><Card className={cardClass}><CardContent className="px-0">{periodExpenses.length ? <Table>
      <TableHeader><TableRow><TableHead className="first:pl-inset">Date</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="text-right last:pr-inset">Actions</TableHead></TableRow></TableHeader>
      <TableBody>{periodExpenses.map(expense => <TableRow key={expense.id}><TableCell className="whitespace-nowrap first:pl-inset">{expense.date}</TableCell><TableCell translate="no">{expense.category}</TableCell><TableCell translate="no">{expense.description || '—'}</TableCell><TableCell className="text-right tabular-nums">{money(expense.amount)}</TableCell><TableCell className="text-right last:pr-inset"><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" className="size-11" aria-label="Edit expense" onClick={() => startExpense(expense)}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><SquarePen /></span></Button><Button variant="ghost" size="icon" className="size-11 text-destructive" aria-label="Remove expense" onClick={() => { setError(''); setDeleting(expense) }}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><Trash2 /></span></Button></div></TableCell></TableRow>)}</TableBody>
    </Table> : <p className="p-inset text-sm text-muted-foreground">No expenses in this date range.</p>}</CardContent></Card></CardGroup>}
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

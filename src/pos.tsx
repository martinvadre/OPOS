import { platformActivityNotice } from './platform-offers'
import { BillingBanner, BillingCard, BillingLock, BillingResult, PlanPicker, type ShopBilling } from './billing-ui'
import { ShopSwitcher, type ShopProfile } from '@/shop-switcher'
import { RegisterAccess, ShopManagement, type DeviceRole } from '@/register-access'
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type shopUsage from '../shop-usage.json'
import { RefreshCw } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Ellipsis, LayoutDashboard, CircleCheck, CircleAlert, ArrowUp, ArrowDown, ArrowUpDown, Delete, Utensils, CalendarDays, ChartNoAxesColumn, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ConciergeBell, Download, Eye, EyeOff, TicketPercent, LogOut, Package, Boxes, Plus, Search, Settings, ShoppingCart, SquarePen, Trash2, Minus, Wallet, BarChart3, ReceiptText, X } from 'lucide-react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Popover from '@radix-ui/react-popover'
import cocoaImg from '@/assets/cocoa.png'
import thaiTeaImg from '@/assets/thai-tea.png'

const productImages: Record<string, string> = { 'thai tea': thaiTeaImg, cocoa: cocoaImg }
const duplicateProductMessage = 'A product with this name already exists'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { AnimatedSize } from '@/components/ui/animated-size'
import { DiningTableIcon } from '@/table-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardGroup, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Sidebar, SidebarContent, SidebarFooter, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { StockPage, RecipeEditor, type StockItem, type RecipeLine } from '@/stock'
import { TablesPage, type DiningTable, type TableGrid } from '@/tables'
import { MenuImport } from '@/menu-import'
import { StockAddonEditor } from '@/addon-editor'
import { DashboardPage } from '@/dashboard'
import type { CostSale, Expense } from '@/finance'
import { CategorySelector, PillSelector } from '@/category-selector'
import { applyLanguage, type Language } from '@/language'
import { money } from '@/money'

type Addon = { name: string; price: number; recipe?: RecipeLine[] }
type Priority = 'high' | 'medium' | 'low'
type Product = { id: number; name: string; category?: string; price: number; priority: Priority; addons: Addon[]; hidden: boolean; image?: string; recipe?: RecipeLine[] }
type Sale = CostSale & { editedAt?: string; voidedAt?: string; table?: { id: number; name: string; guests: number } | null }
type CartItem = { id: number; quantity: number; addons: number[] }
type PromotionEffect = { type: 'fixed' | 'percent'; value: number } | { type: 'free_addon'; addonName: string } | { type: 'buy_two_get_one' }
type Promotion = { usageLimit?: number | null; usedCount?: number; id: number; name: string; effects?: PromotionEffect[]; type?: 'fixed' | 'percent'; value?: number; categories?: string[] | null; productIds?: number[] | null; hidden?: boolean }
type EffectForm = { type: PromotionEffect['type'] | 'none'; value: string; addonName: string }
const emptyPromotionEffects = (): EffectForm[] => [{ type: 'fixed', value: '', addonName: '' }, { type: 'none', value: '', addonName: '' }]
const effectToForm = (effect: PromotionEffect): EffectForm => effect.type === 'buy_two_get_one' ? { type: effect.type, value: '', addonName: '' } : effect.type === 'free_addon' ? { type: effect.type, value: '', addonName: effect.addonName } : { type: effect.type, value: effect.type === 'fixed' ? (effect.value / 100).toFixed(2) : String(effect.value), addonName: '' }
const promotionTypeLabels: Record<EffectForm['type'], string> = { none: 'None', fixed: 'Baht off', percent: 'Percent off', free_addon: 'Free add-on', buy_two_get_one: 'Buy 2, get 1 free' }

function fitProductEditorToViewport(dialog: HTMLDivElement | null) {
  const viewport = window.visualViewport
  if (!dialog || !viewport || !matchMedia('(any-pointer: coarse)').matches) return

  // The mobile keyboard can shrink the visible area without resizing the layout viewport.
  const update = () => {
    dialog.style.setProperty('--editor-viewport-top', `${viewport.offsetTop}px`)
    dialog.style.setProperty('--editor-viewport-height', `${viewport.height}px`)
  }
  update()
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  return () => {
    viewport.removeEventListener('resize', update)
    viewport.removeEventListener('scroll', update)
  }
}

function centerStartupOnIPhone(screenElement: HTMLDivElement | null) {
  // In an iOS home screen app, the web viewport can start below the native status bar.
  if (!screenElement || !(navigator as Navigator & { standalone?: boolean }).standalone) return
  const update = () => {
    const topInset = window.matchMedia('(orientation: portrait)').matches
      ? Math.max(0, window.screen.height - window.innerHeight)
      : 0
    screenElement.style.setProperty('--startup-top-inset', `${topInset}px`)
  }
  update()
  window.addEventListener('resize', update)
  return () => window.removeEventListener('resize', update)
}

type Tab = 'overview' | 'dashboard' | 'pos' | 'inventory' | 'reports' | 'settings' | 'tables' | 'stock'
type Payment = 'cash' | 'promptpay' | `manual:${string}`
type ProductForm = { name: string; category: string; price: string; priority: Priority; addons: { name: string; price: string; recipe: RecipeLine[] }[]; image: string; imageName: string; recipe: RecipeLine[] }
const emptyForm = (): ProductForm => ({ name: '', category: '', price: '', priority: 'medium', addons: [], image: '', imageName: '', recipe: [] })
const productDraft = (value: ProductForm) => JSON.stringify({
  name: value.name, category: value.category, price: value.price, priority: value.priority, image: value.image, recipe: value.recipe,
  addons: value.addons.map(({ name, price, recipe }) => ({ name, price, recipe })),
})
const cartKey = (item: CartItem) => `${item.id}:${item.addons.join(',')}`
const paymentLabel = (payment: string) => payment === 'cash' ? 'Cash' : payment === 'promptpay' ? 'PromptPay' : payment.startsWith('manual:') ? payment.slice(7) : payment
const menuCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const priorityRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 }
const priorityLabel: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' }
const toCents = (value: string) => Math.round(Number(value) * 100)
function cashKeyValue(value: string, key: string) {
  if (key === 'Clear' || key === 'Delete') return ''
  if (key === 'Backspace') return value.slice(0, -1)
  if (!/^[0-9.]$/.test(key)) return value
  const next = key === '.' && !value ? '0.' : value === '0' && key !== '.' ? key : value + key
  return /^\d{1,9}(\.\d{0,2})?$/.test(next) ? next : value
}
const effectsOf = (promotion: Promotion): PromotionEffect[] => promotion.effects || (promotion.type && promotion.value !== undefined ? [{ type: promotion.type, value: promotion.value }] : [])
const effectLabel = (effect: PromotionEffect) => effect.type === 'buy_two_get_one' ? 'Buy 2, get 1 free' : effect.type === 'free_addon' ? `Free ${effect.addonName}` : effect.type === 'fixed' ? `${money(effect.value)} off` : `${effect.value}% off`
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const shiftDate = (day: string, amount: number) => { const date = new Date(`${day}T12:00:00`); date.setDate(date.getDate() + amount); return dateKey(date) }
const dayCount = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1
function savedReportRange() {
  const today = dateKey(new Date())
  const fallback = { from: today, to: today }
  try {
    const saved = JSON.parse(localStorage.getItem('opos-report-range-v2') || 'null')
    if (saved?.selectedOn !== today) return fallback
    const validDay = (day: unknown) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && dateKey(new Date(`${day}T12:00:00`)) === day
    if (validDay(saved?.from) && validDay(saved?.to) && saved.to <= today && dayCount(saved.from, saved.to) >= 1 && dayCount(saved.from, saved.to) <= 366) return { from: saved.from as string, to: saved.to as string }
  } catch { /* Use the default range if the saved preference is invalid. */ }
  return fallback
}
function requestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request<T>(route: string, method = 'GET', payload?: unknown, branch?: string, profile?: string): Promise<T> {
  const response = await fetch(`/api/${route}`, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(branch && { 'X-OPOS-Branch': branch }), ...(profile && { 'X-OPOS-Profile': profile }) }, body: payload === undefined ? undefined : JSON.stringify(payload) })
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new ApiError(result?.error || 'Request failed', response.status)
  }
  return await response.json() as T
}

export function App() {
  const registerMode = /^\/pos\/?$/.test(location.pathname)
  const pairingCode = new URLSearchParams(location.hash.slice(1)).get('pair') || ''
  const savedProfile = localStorage.getItem('opos-shop-profile') || sessionStorage.getItem('opos-shop-profile') || 'default'
  const branchId = new URLSearchParams(location.search).get('branch') || localStorage.getItem(`opos-shop-branch:${savedProfile}`) || 'main'

  const profileSelection = useRef(registerMode ? '' : savedProfile)
  const [profiles, setProfiles] = useState<ShopProfile[]>([])
  const [ownerProfileId, setOwnerProfileId] = useState<number>()

  function rememberProfile(profile: string) {
    profileSelection.current = profile
    sessionStorage.setItem('opos-shop-profile', profile)
    localStorage.setItem('opos-shop-profile', profile)
  }

  function selectProfile(id: number, openPos = false) {
    rememberProfile(String(id))
    const destination = new URL('/manage', location.origin)
    const branch = localStorage.getItem(`opos-shop-branch:${id}`)
    if (branch && branch !== 'main') destination.searchParams.set('branch', branch)
    if (openPos) destination.searchParams.set('tab', 'pos')
    destination.hash = location.hash
    history.replaceState(null, '', destination)
    location.reload()
  }

  async function refreshProfiles() {
    setProfiles((await request<{ profiles: ShopProfile[] }>('profiles')).profiles)
  }

  async function api<T>(route: string, method?: string, payload?: unknown) {
    try {
      return await request<T>(registerMode ? `register/${route}` : route, method, payload, registerMode ? undefined : branchId, registerMode ? undefined : profileSelection.current)
    } catch (cause) {
      if (authenticated && route !== 'login' && cause instanceof ApiError && cause.status === 401) {
        window.location.reload()
      }
      throw cause
    }
  }

  const [language, setLanguage] = useState<Language>(() => localStorage.getItem('opos-language') === 'th' ? 'th' : 'en')
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [startupFailed, setStartupFailed] = useState(false)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [branchName, setBranchName] = useState('')
  const [registerName, setRegisterName] = useState('')
  const [deviceRole, setDeviceRole] = useState<DeviceRole>('cashier')
  const [deviceBranchId, setDeviceBranchId] = useState('main')
  const ownerAccess = !registerMode || deviceRole === 'owner'
  const currentBranchId = registerMode ? deviceBranchId : branchId
  const canEditCatalog = ownerAccess && currentBranchId === 'main'
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(() => new URLSearchParams(location.search).has('new-store') ? 'signup' : 'signin')
  const [password, setPassword] = useState('')
  const [signupConfirm, setSignupConfirm] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [legacyLogin, setLegacyLogin] = useState(false)
  const [loginEmail, setLoginEmail] = useState('')
  const [settingsEmail, setSettingsEmail] = useState('')
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null)
  const [editingEmail, setEditingEmail] = useState(false)
  const [emailPassword, setEmailPassword] = useState('')
  const emailBeforeEdit = useRef('')
  const [promptpayId, setPromptpayId] = useState('')
  const [promptpayEnabled, setPromptpayEnabled] = useState(false)
  const [editingPromptpay, setEditingPromptpay] = useState(false)
  const promptpayBeforeEdit = useRef('')
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [billing, setBilling] = useState<ShopBilling | null>(null)
  const [billingPanel, setBillingPanel] = useState<'settings' | 'plans' | 'success' | 'confirming' | 'cancelled'>('settings')
  const [promptpayConfigured, setPromptpayConfigured] = useState(false)
  const [manualPayments, setManualPayments] = useState<string[]>([])
  const [manualPaymentDraft, setManualPaymentDraft] = useState<string[]>([])
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [stock, setStock] = useState<StockItem[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [savedPromotions, setPromotions] = useState<Promotion[]>([])
  const [removedPromotionIds, setRemovedPromotionIds] = useState<Set<number>>(() => new Set())
  const promotions = savedPromotions.filter(promotion => !removedPromotionIds.has(promotion.id))
  const [cart, setCart] = useState<CartItem[]>([])
  const [restaurantEnabled, setRestaurantEnabled] = useState(false)
  const [tableGrid, setTableGrid] = useState<TableGrid>({ columns: 4, rows: 4 })
  const [tables, setTables] = useState<DiningTable[]>([])
  const [activeTableId, setActiveTableId] = useState<number | null>(null)
  const [activeTableVersion, setActiveTableVersion] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>(() => {
    if (registerMode) return 'pos'
    if (pairingCode) return 'settings'
    if (new URLSearchParams(location.search).get('tab') === 'pos') return 'pos'
    const saved = localStorage.getItem('iaun-tab')
    if (branchId !== 'main' && (saved === 'inventory' || saved === 'dashboard')) return 'settings'
    return saved === 'overview' || saved === 'dashboard' || saved === 'inventory' || saved === 'stock' || saved === 'tables' || saved === 'reports' || saved === 'settings' ? saved : 'pos'
  })
  const [reportView, setReportView] = useState<'sales' | 'menu' | null>(() => { const saved = localStorage.getItem('iaun-report-view'); return saved === 'sales' || saved === 'menu' ? saved : null })
  const lastUsageScreen = useRef<string | null>(null)
  const recordUsage = useCallback((event: keyof typeof shopUsage) => {
    const route = registerMode ? 'register/usage' : 'usage'
    void request(route, 'POST', { event }, registerMode ? undefined : branchId, registerMode ? undefined : profileSelection.current)
      .catch(() => {})
  }, [branchId, registerMode])

  useEffect(() => {
    if (!authenticated || accountId === null) {
      lastUsageScreen.current = null
      return
    }
    const screen = `${accountId}:${tab}`
    if (lastUsageScreen.current === screen) return
    lastUsageScreen.current = screen
    recordUsage(`screen:${tab}`)
  }, [accountId, authenticated, recordUsage, tab])
  const [search, setSearch] = useState('')
  const [menuSearch, setMenuSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [menuSort, setMenuSort] = useState<{ key: 'name' | 'category' | 'priority'; direction: 'asc' | 'desc' }>({ key: 'priority', direction: 'asc' })
  const [reportSearch, setReportSearch] = useState('')
  const [reportUpdatedAt, setReportUpdatedAt] = useState<Date | null>(null)
  const [reportRefreshing, setReportRefreshing] = useState(false)
  const [reportRefreshFailed, setReportRefreshFailed] = useState(false)
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [paymentSort, setPaymentSort] = useState<'asc' | 'desc' | null>(null)
  const [saleEdit, setSaleEdit] = useState<{ sale: Sale; payment: string; voidSale: boolean } | null>(null)
  const [expandedSaleId, setExpandedSaleId] = useState<number | null>(null)
  const [renderedSaleId, setRenderedSaleId] = useState<number | null>(null)
  const collapseSaleTimer = useRef<number | null>(null)
  const [today, setToday] = useState(() => dateKey(new Date()))
  const [reportRange, setReportRange] = useState(savedReportRange)
  const { from: reportFrom, to: reportTo } = reportRange
  const [draftFrom, setDraftFrom] = useState(reportFrom)
  const [draftTo, setDraftTo] = useState(reportTo)
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [dateAnchor, setDateAnchor] = useState<string | null>(null)
  const [calendarMonth, setCalendarMonth] = useState(() => `${dateKey(new Date()).slice(0, 7)}-01`)
  const [notice, setNotice] = useState<{ text: string; error: boolean; action?: 'undo-clear' } | null>(null)
  const clearedBasket = useRef<{ cart: CartItem[]; selectedPromotionId: number | null } | null>(null)
  const [productDialog, setProductDialog] = useState(false)
  const [productError, setProductError] = useState('')
  const [selectingProduct, setSelectingProduct] = useState<Product | null>(null)
  const [selectedAddons, setSelectedAddons] = useState<number[]>([])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<ProductForm>(emptyForm)
  const productBaseline = useRef(productDraft(emptyForm()))
  const [confirmLeaveProduct, setConfirmLeaveProduct] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [checkoutDrag, setCheckoutDrag] = useState({ x: 0, y: 0, active: false })
  const checkoutDragStart = useRef({ x: 0, y: 0, moved: false })

  function finishCheckoutDrag() {
    setCheckoutDrag({ x: 0, y: 0, active: false })
  }
  const [payment, setPayment] = useState<Payment>('cash')
  const [received, setReceived] = useState('')
  const [selectedPromotionId, setSelectedPromotionId] = useState<number | null>(null)
  const [promotionName, setPromotionName] = useState('')
  const [promotionUsageLimit, setPromotionUsageLimit] = useState('')
  const [promotionEffectsForm, setPromotionEffectsForm] = useState<EffectForm[]>(emptyPromotionEffects)
  const [promotionCategories, setPromotionCategories] = useState<string[] | null>(null)
  const [editingPromotionId, setEditingPromotionId] = useState<number | null>(null)
  const [deletingPromotionId, setDeletingPromotionId] = useState<number | null>(null)
  const [promptpayQr, setPromptpayQr] = useState('')
  const [qrImageLoaded, setQrImageLoaded] = useState(false)
  const [qrError, setQrError] = useState('')
  const [busy, setBusy] = useState(false)
  const saleRequestId = useRef(requestId())

  useEffect(() => {
    if (renderedSaleId === null) return
    const frame = window.requestAnimationFrame(() => setExpandedSaleId(renderedSaleId))
    return () => window.cancelAnimationFrame(frame)
  }, [renderedSaleId])

  function toggleSaleDetails(id: number) {
    if (collapseSaleTimer.current !== null) window.clearTimeout(collapseSaleTimer.current)
    if (renderedSaleId === id) {
      if (expandedSaleId !== id) { setExpandedSaleId(id); return }
      setExpandedSaleId(null)
      collapseSaleTimer.current = window.setTimeout(() => setRenderedSaleId(current => current === id ? null : current), 250)
    } else {
      setExpandedSaleId(null)
      setRenderedSaleId(id)
    }
  }

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), notice.action === 'undo-clear' ? 6000 : notice.error ? 7000 : 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => { if (!registerMode) localStorage.setItem('iaun-tab', tab) }, [registerMode, tab])
  useEffect(() => { localStorage.setItem('opos-language', language); return applyLanguage(language) }, [language])
  useEffect(() => { if (reportView) localStorage.setItem('iaun-report-view', reportView); else localStorage.removeItem('iaun-report-view') }, [reportView])
  useEffect(() => {
    localStorage.setItem('opos-report-range-v2', JSON.stringify({ ...reportRange, selectedOn: today }))
  }, [reportRange, today])
  useEffect(() => {
    let timer: number
    function checkDay() {
      window.clearTimeout(timer)
      const now = new Date()
      const day = dateKey(now)
      if (day !== today) {
        setToday(day)
        setReportRange({ from: day, to: day })
        setDraftFrom(day)
        setDraftTo(day)
        setDateAnchor(null)
        setCalendarMonth(`${day.slice(0, 7)}-01`)
      }
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(checkDay, midnight.getTime() - now.getTime())
    }
    checkDay()
    document.addEventListener('visibilitychange', checkDay)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', checkDay)
    }
  }, [today])
  useEffect(() => { if (accountId !== null && activeTableId === null) localStorage.setItem(`iaun-cart:${accountId}`, JSON.stringify(cart)) }, [cart, accountId, activeTableId])
  async function refresh() {
    const state = await api<{ accountId?: number; branchId?: string; branchName?: string; registerName?: string; registerId?: string; registerRole?: DeviceRole; promptpayEnabled?: boolean; promptpayConfigured?: boolean; manualPayments?: string[]; restaurantEnabled?: boolean; tables?: DiningTable[]; tableGrid?: TableGrid; stock?: StockItem[]; expenses?: Expense[]; products: Product[]; sales: Sale[]; promotions: Promotion[]; billing?: ShopBilling }>('state')
    const ownerId = state.accountId ?? 1
    if (!registerMode) {
      rememberProfile(String(ownerId))
      localStorage.setItem(`opos-shop-branch:${ownerId}`, state.branchId || branchId)
    }
    setOwnerProfileId(ownerId)
    setDeviceRole(state.registerRole ?? 'cashier')
    setDeviceBranchId(state.branchId ?? 'main')
    const nextAccountId = registerMode ? `register:${state.registerId}` : state.branchId && state.branchId !== 'main' ? `${ownerId}:${state.branchId}` : String(ownerId)
    setBranchName(state.branchName || '')
    setRegisterName(state.registerName || '')
    setProducts(state.products)
    setStock(state.stock || [])
    setExpenses(state.expenses || [])
    setSales(state.sales || [])
    setPromotions(state.promotions)
    setRestaurantEnabled(!!state.restaurantEnabled)
    setTables(state.tables || [])
    setTableGrid(state.tableGrid || { columns: 4, rows: 4 })
    if (tab === 'tables' && !state.restaurantEnabled) setTab('pos')
    setPromptpayEnabled(!!state.promptpayEnabled)
    setPromptpayConfigured(!!state.promptpayConfigured)
    setManualPayments(state.manualPayments || ['Scan', 'EDC'])
    setBilling(state.billing?.enabled ? state.billing : null)
    setSelectedPromotionId(current => current !== null && !state.promotions.some(p => p.id === current) ? null : current)
    setCart(current => {
      if (activeTableId !== null) return current
      let next = current
      if (accountId !== nextAccountId) {
        try { const saved: unknown = JSON.parse(localStorage.getItem(`iaun-cart:${nextAccountId}`) || '[]'); next = Array.isArray(saved) ? saved.filter((item): item is CartItem => item && Number.isSafeInteger(item.id) && Number.isSafeInteger(item.quantity) && item.quantity > 0 && Array.isArray(item.addons)) : [] } catch { next = [] }
      }
      return next.filter(item => { const product = state.products.find(p => p.id === item.id); return product && !product.hidden && item.addons.every(index => index >= 0 && index < product.addons.length) })
    })
    setAccountId(nextAccountId)
    setReportUpdatedAt(new Date())
    setReportRefreshFailed(false)
    setAuthenticated(true)
  }
  async function refreshReport() {
    recordUsage('button:refresh-report')
    setReportRefreshing(true)
    setReportRefreshFailed(false)
    try {
      await refresh()
    } catch {
      setReportRefreshFailed(true)
    } finally {
      setReportRefreshing(false)
    }
  }
  async function checkStartupSession() {
    setStartupFailed(false)
    if (!registerMode && new URLSearchParams(location.search).has('new-store')) { setAuthenticated(false); return }
    try {
      await refresh().catch(async cause => {
        if (!registerMode && cause instanceof ApiError && cause.status === 404 && branchId !== 'main') {
          localStorage.removeItem(`opos-shop-branch:${profileSelection.current}`)
          const destination = new URL(location.href)
          destination.searchParams.delete('branch')
          location.replace(destination)
          return
        }
        if (!(cause instanceof ApiError) || cause.status !== 401) throw cause

        if (registerMode && !new URLSearchParams(location.search).has('setup')) {
          const { paired } = await api<{ paired: boolean }>('status')
          if (!paired) {
            const { profiles } = await request<{ profiles: ShopProfile[] }>('profiles')
            const profile = profiles.find(profile => String(profile.id) === savedProfile) ?? profiles[0]
            if (profile) {
              selectProfile(profile.id, true)
              return
            }
          }
        }

        setAuthenticated(false)
      })
    } catch {
      setStartupFailed(true)
    }
  }

  useEffect(() => { void checkStartupSession() }, [])
  useEffect(() => {
    if (!registerMode && authenticated !== null) void refreshProfiles().catch(() => {})
  }, [authenticated])
  useEffect(() => {
    if (!authenticated) return
    const intervalMs = 24 * 60 * 60 * 1000
    let lastCheck = Date.now()
    let checking = false

    async function keepSessionAlive() {
      if (checking || Date.now() - lastCheck < intervalMs) return
      checking = true
      try {
        await api('session')
        lastCheck = Date.now()
      } catch {
        // Retry on the next timer tick or when the tab reconnects.
      } finally {
        checking = false
      }
    }

    const timer = window.setInterval(keepSessionAlive, intervalMs)
    window.addEventListener('online', keepSessionAlive)
    document.addEventListener('visibilitychange', keepSessionAlive)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', keepSessionAlive)
      document.removeEventListener('visibilitychange', keepSessionAlive)
    }
  }, [authenticated])
  function error(message: unknown) { setNotice({ text: message instanceof Error ? message.message : String(message), error: true }) }
  async function login(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const { accountId } = await api<{ accountId: number }>('login', 'POST', { ...(legacyLogin ? { username: loginEmail } : { email: loginEmail }), password })
      if (branchId !== 'main' || new URLSearchParams(location.search).has('new-store')) return selectProfile(accountId)
      rememberProfile(String(accountId))
      setPassword('')
      setNotice(null)
      setTab(location.pathname.startsWith('/manage') ? 'settings' : 'pos')
      await refresh()
    }
    catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function signup(event: FormEvent) {
    event.preventDefault()
    if (!acceptedTerms) return error('Accept the OPOS terms of use to sign up')
    if (password !== signupConfirm) return error('Passwords do not match')
    setBusy(true)
    try {
      const { accountId } = await api<{ accountId: number }>('signup', 'POST', { email: loginEmail, password, acceptedTerms })
      if (branchId !== 'main' || new URLSearchParams(location.search).has('new-store')) return selectProfile(accountId)
      rememberProfile(String(accountId))
      setPassword('')
      setSignupConfirm('')
      setAcceptedTerms(false)
      setNotice(null)
      setTab('settings')
      await refresh()
    }
    catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function addShopProfile(email: string, password: string) {
    const { accountId } = await api<{ accountId: number }>('login', 'POST', { email, password, addProfile: true })
    selectProfile(accountId, true)
  }

  async function logout() {
    try { await api('logout', 'POST'); if (accountId !== null) localStorage.removeItem(`iaun-cart:${accountId}`); window.location.reload() } catch (cause) { error(cause) }
  }
  async function lockDevice() {
    setBusy(true)
    try {
      await api('lock', 'POST')
      window.location.reload()
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (registerMode || !authenticated || tab !== 'settings') return
    setSettingsLoaded(false); setEmailVerified(null); setEditingPromptpay(false); setEditingEmail(false); setEmailPassword('')
    api<{ email?: string; emailVerified?: boolean; promptpayId?: string; promptpayEnabled?: boolean; manualPayments?: string[] }>('settings').then(result => { setSettingsEmail(result.email || ''); setEmailVerified(result.emailVerified === true); setPromptpayId(result.promptpayId || ''); setPromptpayEnabled(!!result.promptpayEnabled); setManualPayments(result.manualPayments || ['Scan', 'EDC']); setManualPaymentDraft(result.manualPayments || ['Scan', 'EDC']); setSettingsLoaded(true) }).catch(error)
  }, [registerMode, authenticated, tab])
  useEffect(() => {
    if (!authenticated || !billing?.enabled) return
    const flag = new URLSearchParams(location.search).get('billing')
    if (flag !== 'success' && flag !== 'cancelled' && flag !== 'cancel') return
    const destination = new URL(location.href)
    destination.searchParams.delete('billing')
    history.replaceState(null, '', destination)
    setTab('settings')
    if (flag === 'success') setBillingPanel(billing.state === 'active' || billing.state === 'trial' || billing.state === 'ending' ? 'success' : 'confirming')
    else setBillingPanel('cancelled')
  }, [authenticated, billing])
  useEffect(() => {
    if (billingPanel !== 'confirming') return
    let stopped = false
    let tries = 0
    const timer = window.setInterval(() => {
      tries += 1
      api<ShopBilling>('billing').then(next => {
        if (stopped) return
        if (next.enabled) setBilling(next)
        if (!next.enabled || next.state === 'active' || next.state === 'trial' || next.state === 'ending' || tries >= 15) setBillingPanel('success')
      }).catch(() => { if (!stopped && tries >= 15) setBillingPanel('success') })
    }, 2000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [billingPanel])
  useEffect(() => {
    const openPlans = () => { setTab('settings'); setBillingPanel('plans') }
    window.addEventListener('opos-billing-plans', openPlans)
    return () => window.removeEventListener('opos-billing-plans', openPlans)
  }, [])
  function selectTab(next: Tab) {
    const destination = new URL(location.href)
    destination.searchParams.delete('tab')
    history.replaceState(null, '', destination)
    setMobileCartOpen(false)
    setTab(next)
    setNotice(null)
    if (next === 'reports') setReportView(null)
    if (next !== 'pos' && next !== 'settings') refresh().catch(error)
  }
  async function toggleRestaurant(enabled: boolean) {
    setBusy(true)
    try { await api('restaurant', 'PUT', { enabled }); await refresh() }
    catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function saveEmail(event: FormEvent) {
    event.preventDefault()
    if (!editingEmail) {
      emailBeforeEdit.current = settingsEmail
      setEditingEmail(true)
      return
    }
    setBusy(true)
    try {
      const result = await api<{ email: string; emailVerified?: boolean }>('settings', 'PUT', { email: settingsEmail, currentPassword: emailPassword })
      setSettingsEmail(result.email)
      setEmailVerified(result.emailVerified === true)
      setEditingEmail(false)
      setEmailPassword('')
      setNotice({ text: 'Email updated', error: false })
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function resendVerification() {
    setBusy(true)
    try {
      await api('email/resend', 'POST')
      setNotice({ text: 'Verification email sent. Open the link in that message. It works once and expires in 24 hours.', error: false })
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function changePassword(event: FormEvent) {
    event.preventDefault()
    if (newPassword !== confirmPassword) return error('New passwords do not match')
    setBusy(true)
    try {
      await api('settings', 'PUT', { currentPassword, newPassword })
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
      setNotice({ text: 'Password changed', error: false })
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function savePromptpay(event: FormEvent) {
    event.preventDefault()
    if (!promptpayEnabled) return
    if (!editingPromptpay) { promptpayBeforeEdit.current = promptpayId; setEditingPromptpay(true); return }
    setBusy(true)
    try { const result = await api<{ promptpayId: string }>('settings', 'PUT', { promptpayId: promptpayId.trim() }); setPromptpayId(result.promptpayId); setEditingPromptpay(false); setPromptpayConfigured(!!result.promptpayId); setNotice({ text: 'PromptPay ID updated', error: false }) }
    catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function togglePromptpay(enabled: boolean) {
    setBusy(true)
    try {
      await api('settings', 'PUT', { promptpayEnabled: enabled })
      setPromptpayEnabled(enabled)
      setPromptpayConfigured(enabled && !!promptpayId)
      setEditingPromptpay(false)
      setNotice({ text: enabled ? 'PromptPay enabled' : 'PromptPay disabled', error: false })
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function saveManualPayments(event: FormEvent) {
    event.preventDefault()
    const names = manualPaymentDraft.map(name => name.trim())
    if (names.some(name => !name || name.length > 30 || ['cash', 'promptpay'].includes(name.toLowerCase())) || new Set(names.map(name => name.toLowerCase())).size !== names.length) return error('Use unique payment names of 1–30 characters, excluding Cash and PromptPay')
    setBusy(true)
    try {
      const result = await api<{ manualPayments: string[] }>('settings', 'PUT', { manualPayments: names })
      setManualPayments(result.manualPayments)
      setManualPaymentDraft(result.manualPayments)
      setNotice({ text: 'Payment methods updated', error: false })
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  function addToCart(product: Product, addons: number[] = []) {
    const next = { id: product.id, addons: addons.slice().sort((a, b) => a - b), quantity: 1 }
    setCart(current => {
      const item = current.find(item => cartKey(item) === cartKey(next))
      return item ? current.map(entry => cartKey(entry) === cartKey(next) ? { ...entry, quantity: entry.quantity + 1 } : entry) : [...current, next]
    })
  }
  function changeQuantity(key: string, amount: number) {
    setCart(current => current.map(item => cartKey(item) === key ? { ...item, quantity: item.quantity + amount } : item).filter(item => item.quantity > 0))
  }
  const lineTotal = (item: CartItem) => { const product = products.find(p => p.id === item.id); return product ? (product.price + item.addons.reduce((total, index) => total + (product.addons[index]?.price || 0), 0)) * item.quantity : 0 }
  const activeTable = tables.find(table => table.id === activeTableId)
  const activeTableName = activeTable && [activeTable, ...tables.filter(table => activeTable.combinedTableIds?.includes(table.id))]
    .map(table => table.name).join(' + ')
  const tableOrderChanged = !!activeTable && JSON.stringify(cart.map(item => [item.id, item.quantity, item.addons])) !== JSON.stringify(activeTable.order.map(item => [item.id, item.quantity, item.addons]))
  function canOpenTableOrder() {
    if (activeTableId === null && cart.length) {
      error('Finish or clear the current sale before opening a table order')
      return false
    }
    if (tableOrderChanged) {
      error('Save the current table order before switching tables')
      return false
    }
    return true
  }
  function openTableOrder(table: DiningTable) {
    if (!canOpenTableOrder()) return
    setActiveTableId(table.id); setActiveTableVersion(table.version); setCart(structuredClone(table.order)); setSelectedPromotionId(null); setTab('pos'); setCheckout(false); saleRequestId.current = requestId(); setNotice(null)
  }
  async function transferTableOrder(source: DiningTable, destination: DiningTable, action: 'move' | 'combine', guests: number) {
    const affectsCart = activeTableId === source.id || activeTableId === destination.id
    if (affectsCart && tableOrderChanged) throw new Error('Save the current table order first')
    const table = await api<DiningTable>(`tables/${source.id}`, 'PATCH', {
      action, guests, version: source.version, destinationId: destination.id, destinationVersion: destination.version,
    })
    if (affectsCart) {
      setActiveTableId(table.id)
      setActiveTableVersion(table.version)
      setCart(structuredClone(table.order))
      setSelectedPromotionId(null)
      setCheckout(false)
    }
    return table
  }
  function leaveTableOrder() {
    if (tableOrderChanged) return error('Save the table order before leaving it')
    setActiveTableId(null); setActiveTableVersion(null); setCart([]); setSelectedPromotionId(null); setTab('tables')
  }
  async function saveTableOrder() {
    if (activeTableId === null) return
    const table = await api<DiningTable>(`tables/${activeTableId}`, 'PATCH', { action: 'order', version: activeTableVersion, items: cart })
    setActiveTableVersion(table.version)
    await refresh()
  }
  async function saveCurrentTable() {
    setBusy(true)
    try { await saveTableOrder(); setNotice({ text: 'Table order saved', error: false }) }
    catch (cause) { error(cause); await refresh().catch(() => {}) }
    finally { setBusy(false) }
  }
  async function prepareCheckout() {
    recordUsage('button:checkout')
    setBusy(true)
    try { if (activeTableId !== null) await saveTableOrder(); setPayment('cash'); setReceived(''); setCheckout(true) }
    catch (cause) { error(cause); await refresh().catch(() => {}) }
    finally { setBusy(false) }
  }
  const subtotal = cart.reduce((sum, item) => sum + lineTotal(item), 0)
  const addonStock = stock.filter(item => item.category?.trim().toLowerCase() === 'add-on')
  const availableAddonNames = Array.from(new Set(products.filter(product => !product.hidden && (!promotionCategories || promotionCategories.includes(product.category || ''))).flatMap(product => product.addons.map(addon => addon.name))))
  const promotionDiscount = (promotion: Promotion) => {
    if (promotion.usageLimit != null && (promotion.usedCount || 0) >= promotion.usageLimit) return 0
    const eligibleItems = cart.filter(item => promotion.categories != null ? promotion.categories.includes(products.find(product => product.id === item.id)?.category || '') : !promotion.productIds || promotion.productIds.includes(item.id))
    const eligible = eligibleItems.reduce((sum, item) => sum + lineTotal(item), 0)
    const effects = effectsOf(promotion)
    const freeNames = new Set(effects.filter(effect => effect.type === 'free_addon').map(effect => effect.addonName.trim().toLowerCase()))
    let discount = eligibleItems.flatMap(item => { const product = products.find(p => p.id === item.id); return item.addons.map(index => product?.addons[index]) }).find(addon => addon && freeNames.has(addon.name.toLowerCase()))?.price || 0
    let remaining = Math.max(0, eligible - discount)
    for (const effect of effects) {
      if (effect.type === 'free_addon') continue
      if (effect.type === 'buy_two_get_one') {
        if (eligibleItems.reduce((sum, item) => sum + item.quantity, 0) < 3) return 0
        const amount = Math.min(remaining, ...eligibleItems.map(item => products.find(product => product.id === item.id)?.price || 0))
        discount += amount
        remaining -= amount
        continue
      }
      const amount = Math.min(remaining, effect.type === 'percent' ? Math.round(remaining * effect.value / 100) : effect.value)
      discount += amount
      remaining -= amount
    }
    return Math.min(eligible, discount)
  }
  const visiblePromotions = promotions.filter(promotion => !promotion.hidden)
  const availablePromotions = visiblePromotions.filter(promotion => promotionDiscount(promotion) > 0)
  const selectedPromotion = availablePromotions.find(p => p.id === selectedPromotionId)
  const discountAmount = selectedPromotion ? promotionDiscount(selectedPromotion) : 0
  const cartTotal = subtotal - discountAmount
  useEffect(() => { if (selectedPromotionId !== null && !selectedPromotion) setSelectedPromotionId(null) }, [selectedPromotionId, selectedPromotion])
  useEffect(() => {
    if (!checkout || payment !== 'promptpay') { setPromptpayQr(''); setQrImageLoaded(false); setQrError(''); return }
    if (cartTotal < 1) { setPromptpayQr(''); setQrError('PromptPay requires an amount above ฿0.'); return }
    let active = true
    setPromptpayQr('')
    setQrImageLoaded(false)
    setQrError('')
    api<{ qr: string }>(`promptpay?amount=${cartTotal}`).then(result => { if (active) setPromptpayQr(result.qr) }).catch(cause => { if (active) setQrError(cause instanceof Error ? cause.message : 'Could not generate QR code') })
    return () => { active = false }
  }, [checkout, payment, cartTotal])
  const menuCategories = Array.from(new Set(products.map(product => product.category || '').filter(Boolean))).sort((a, b) => a.localeCompare(b))
  const suggestedCategories = menuCategories.filter(category => category.toLowerCase().includes(form.category.trim().toLowerCase())).slice(0, 6)
  const visibleCategories = Array.from(new Set(products.filter(product => !product.hidden).map(product => product.category || ''))).sort((a, b) => a.localeCompare(b))
  useEffect(() => { if (selectedCategory !== null && !visibleCategories.includes(selectedCategory)) setSelectedCategory(null) }, [products, selectedCategory])
  const matching = products.filter(p => !p.hidden && (selectedCategory === null || (p.category || '') === selectedCategory) && p.name.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || menuCollator.compare(a.name, b.name))
  const sortedMenu = [...products].filter(product => product.name.toLowerCase().includes(menuSearch.trim().toLowerCase()) || (product.category || '').toLowerCase().includes(menuSearch.trim().toLowerCase())).sort((a, b) => {
    const comparison = menuSort.key === 'priority' ? priorityRank[a.priority] - priorityRank[b.priority] : menuCollator.compare(a[menuSort.key] || '', b[menuSort.key] || '')
    return comparison ? comparison * (menuSort.direction === 'asc' ? 1 : -1) : menuCollator.compare(a.name, b.name)
  })
  function sortMenu(key: 'name' | 'category' | 'priority') {
    setMenuSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }))
  }
  const paymentTypes = Array.from(new Set(['cash', ...(promptpayEnabled ? ['promptpay'] : manualPayments.map(name => `manual:${name}`)), ...sales.map(sale => sale.payment)]))
  const validReportRange = !!reportFrom && !!reportTo && dayCount(reportFrom, reportTo) > 0 && dayCount(reportFrom, reportTo) <= 366
  const reportDays = validReportRange ? dayCount(reportFrom, reportTo) : 0
  const priorFrom = validReportRange ? shiftDate(reportFrom, -reportDays) : ''
  const priorTo = validReportRange ? shiftDate(reportFrom, -1) : ''
  const matchesReport = (sale: Sale) => (paymentFilter === 'all' || sale.payment === paymentFilter) && (`${sale.id} ${sale.items.map(item => `${item.name} ${(item.addons || []).map(addon => addon.name).join(' ')}`).join(' ')}`).toLowerCase().includes(reportSearch.trim().toLowerCase())
  const activeSales = sales.filter(sale => !sale.voidedAt)
  const matchingSales = validReportRange ? sales.filter(sale => { const day = dateKey(new Date(sale.date)); return day >= reportFrom && day <= reportTo && matchesReport(sale) }) : []
  const filteredSales = matchingSales.filter(sale => !sale.voidedAt)
  const sortedSales = paymentSort ? [...matchingSales].sort((a, b) => paymentLabel(a.payment).localeCompare(paymentLabel(b.payment)) * (paymentSort === 'asc' ? 1 : -1)) : matchingSales
  const priorSales = validReportRange ? activeSales.filter(sale => { const day = dateKey(new Date(sale.date)); return day >= priorFrom && day <= priorTo && matchesReport(sale) }) : []
  const saleSum = filteredSales.reduce((sum, sale) => sum + sale.total, 0)
  const priorSum = priorSales.reduce((sum, sale) => sum + sale.total, 0)
  const discountSum = filteredSales.reduce((sum, sale) => sum + (sale.discount || 0), 0)
  const itemCount = filteredSales.reduce((sum, sale) => sum + sale.items.reduce((count, item) => count + item.quantity, 0), 0)
  const dineInSales = filteredSales.filter(sale => sale.table?.guests)
  const dineInGuests = dineInSales.reduce((sum, sale) => sum + sale.table!.guests, 0)
  const dineInTotal = dineInSales.reduce((sum, sale) => sum + sale.total, 0)
  const dailySales = Array.from({ length: reportDays }, (_, index) => { const day = shiftDate(reportFrom, index); const bills = filteredSales.filter(sale => dateKey(new Date(sale.date)) === day); return { day, total: bills.reduce((sum, sale) => sum + sale.total, 0), bills: bills.length } })
  const chartSales = reportDays === 1 ? Array.from({ length: 24 }, (_, hour) => { const bills = filteredSales.filter(sale => new Date(sale.date).getHours() === hour); return { day: `${String(hour).padStart(2, '0')}:00`, total: bills.reduce((sum, sale) => sum + sale.total, 0), bills: bills.length } }) : dailySales
  const changePercent = priorSum ? ((saleSum - priorSum) / priorSum) * 100 : null
  const menuRows = Array.from(activeSales.filter(sale => { const day = dateKey(new Date(sale.date)); return validReportRange && day >= reportFrom && day <= reportTo }).flatMap(sale => sale.items).reduce((rows, item) => { const row = rows.get(item.id) || { id: item.id, name: item.name, quantity: 0, gross: 0 }; row.quantity += item.quantity; row.gross += item.price * item.quantity; rows.set(item.id, row); return rows }, new Map<number, { id: number; name: string; quantity: number; gross: number }>()).values()).sort((a, b) => b.quantity - a.quantity || b.gross - a.gross)
  const monthDate = new Date(`${calendarMonth}T12:00:00`)
  const monthLength = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()
  function selectReportDay(day: string) {
    if (!dateAnchor) { setDateAnchor(day); setDraftFrom(day); setDraftTo(day) }
    else { setDraftFrom(day < dateAnchor ? day : dateAnchor); setDraftTo(day > dateAnchor ? day : dateAnchor); setDateAnchor(null) }
  }
  const reportPresets = [
    { label: 'Today', from: today, to: today },
    { label: 'Yesterday', from: shiftDate(today, -1), to: shiftDate(today, -1) },
    { label: '7 days', from: shiftDate(today, -6), to: today },
    { label: '14 days', from: shiftDate(today, -13), to: today },
  ]
  function exportReport() {
    recordUsage('button:export-sales')
    const escape = (value: string | number) => { const text = String(value); const safe = /^[=+\-@]/.test(text) ? `'${text}` : text; return `"${safe.replaceAll('"', '""')}"` }
    const rows = [['Date', 'Sale', 'Items', 'Subtotal (THB)', 'Discount (THB)', 'Total (THB)', 'Payment', 'Status'], ...sortedSales.filter(sale => !sale.voidedAt).map(sale => [sale.date, sale.id, sale.items.map(item => `${item.quantity} × ${item.name}${item.addons?.length ? ` (${item.addons.map(addon => addon.name).join(', ')})` : ''}`).join('; '), ((sale.total + (sale.discount || 0)) / 100).toFixed(2), ((sale.discount || 0) / 100).toFixed(2), (sale.total / 100).toFixed(2), paymentLabel(sale.payment), sale.editedAt ? 'Edited' : ''])]
    const blob = new Blob(['\uFEFF', rows.map(row => row.map(escape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `opos-sales-${reportFrom}-to-${reportTo}.csv`; link.click(); URL.revokeObjectURL(link.href)
  }
  function openProduct(product?: Product) {
    recordUsage(product ? 'button:edit-product' : 'button:add-product')
    setProductError('')
    setConfirmLeaveProduct(false)
    setEditingId(product?.id ?? null)
    const initialImage = product ? (product.image ?? productImages[product.name.trim().toLowerCase()] ?? '') : ''
    const next = product ? { name: product.name, category: product.category || '', price: (product.price / 100).toFixed(2), priority: product.priority, addons: product.addons.map(addon => ({ name: addon.name, price: (addon.price / 100).toFixed(2), recipe: addon.recipe || [] })), image: initialImage, imageName: '', recipe: product.recipe || [] } : emptyForm()
    productBaseline.current = productDraft(next)
    setForm(next)
    setProductDialog(true)
  }
  function leaveProductForStock() {
    setConfirmLeaveProduct(false)
    setProductDialog(false)
    selectTab('stock')
  }
  function goToStock() {
    if (productDraft(form) !== productBaseline.current) setConfirmLeaveProduct(true)
    else leaveProductForStock()
  }
  function selectImage(file?: File) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const size = 512
        const scale = Math.min(1, size / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        setForm(current => ({ ...current, image: canvas.toDataURL('image/webp', 0.85), imageName: file.name }))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }
  async function saveProduct(event: FormEvent) {
    event.preventDefault()
    setProductError('')
    if (!form.name.trim() || !/^\d+(\.\d{1,2})?$/.test(form.price)) return setProductError('Enter a product name and valid price')
    if (products.some(product => product.id !== editingId && product.name.trim().toLowerCase() === form.name.trim().toLowerCase())) {
      setProductError(duplicateProductMessage)
      document.getElementById('product-name')?.focus()
      return
    }
    if (form.addons.some(addon => !addon.recipe.length || addon.recipe.some(line => !addonStock.some(item => item.id === line.stockId)))) return setProductError('Choose stock items from the Add-on category for add-ons')
    if (form.addons.some(addon => !addon.name.trim() || !/^\d+(\.\d{1,2})?$/.test(addon.price))) return setProductError('Enter a name and valid price for each add-on')
    setBusy(true)
    try {
      const categoryName = form.category.trim()
      const payload = { name: form.name.trim(), category: menuCategories.find(category => category.toLowerCase() === categoryName.toLowerCase()) || categoryName, price: toCents(form.price), priority: form.priority, addons: form.addons.map(addon => ({ name: addon.name.trim(), price: toCents(addon.price), recipe: addon.recipe })), image: form.image, recipe: form.recipe }
      await api(editingId ? `products/${editingId}` : 'products', editingId ? 'PUT' : 'POST', payload)
      setProductDialog(false)
      await refresh()
      setNotice({ text: editingId ? 'Product updated' : 'Product added', error: false })
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      setProductError(message)
      if (message === duplicateProductMessage) document.getElementById('product-name')?.focus()
    }
    finally { setBusy(false) }
  }
  async function deleteProduct() {
    if (deletingId === null) return
    try { await api(`products/${deletingId}`, 'DELETE'); setDeletingId(null); await refresh(); setNotice({ text: 'Product removed', error: false }) }
    catch (cause) { error(cause) }
  }
  function resetPromotionForm() {
    setEditingPromotionId(null)
    setPromotionName('')
    setPromotionUsageLimit('')
    setPromotionEffectsForm(emptyPromotionEffects())
    setPromotionCategories(null)
  }
  function editPromotion(promotion: Promotion) {
    const effects = effectsOf(promotion).map(effectToForm)
    setEditingPromotionId(promotion.id)
    setPromotionName(promotion.name)
    setPromotionUsageLimit(promotion.usageLimit == null ? '' : String(promotion.usageLimit))
    setPromotionEffectsForm([effects[0] || emptyPromotionEffects()[0], effects[1] || emptyPromotionEffects()[1]])
    setPromotionCategories(promotion.categories ?? (promotion.productIds ? Array.from(new Set(products.filter(product => promotion.productIds!.includes(product.id)).map(product => product.category || ''))) : null))
    document.getElementById('promotion-name')?.focus()
  }
  async function savePromotion(event: FormEvent) {
    event.preventDefault()
    if (!promotionName.trim()) return error('Enter a promotion name')
    const usageLimit = promotionUsageLimit.trim() === '' ? null : Number(promotionUsageLimit)
    if (usageLimit !== null && (!Number.isSafeInteger(usageLimit) || usageLimit < 1 || usageLimit > 1000000)) return error('Enter a total use limit from 1 to 1,000,000')
    const effects: PromotionEffect[] = []
    for (const effect of promotionEffectsForm) {
      if (effect.type === 'none') continue
      if (effect.type === 'buy_two_get_one') {
        effects.push({ type: 'buy_two_get_one' })
      } else if (effect.type === 'free_addon') {
        if (!availableAddonNames.includes(effect.addonName)) return error('Choose an available add-on')
        effects.push({ type: 'free_addon', addonName: effect.addonName })
      } else {
        if (!/^\d+(\.\d{1,2})?$/.test(effect.value) || Number(effect.value) <= 0 || (effect.type === 'percent' && (!Number.isInteger(Number(effect.value)) || Number(effect.value) > 100))) return error('Enter a valid promotion value')
        effects.push({ type: effect.type, value: effect.type === 'fixed' ? toCents(effect.value) : Number(effect.value) })
      }
    }
    if (promotionCategories !== null && !promotionCategories.length) return error('Select at least one category for this promotion')
    setBusy(true)
    try {
      await api(editingPromotionId === null ? 'promotions' : `promotions/${editingPromotionId}`, editingPromotionId === null ? 'POST' : 'PUT', { name: promotionName.trim(), effects, categories: promotionCategories, usageLimit })
      resetPromotionForm()
      await refresh()
      setNotice({ text: editingPromotionId === null ? 'Promotion added' : 'Promotion updated', error: false })
    } catch (cause) { error(cause) }
    finally { setBusy(false) }
  }
  async function deletePromotion() {
    if (deletingPromotionId === null || removedPromotionIds.has(deletingPromotionId)) return
    const id = deletingPromotionId
    setRemovedPromotionIds(current => new Set(current).add(id))
    setDeletingPromotionId(null)
    if (editingPromotionId === id) resetPromotionForm()

    try {
      await api(`promotions/${id}`, 'DELETE')
      setNotice({ text: 'Promotion removed', error: false })
    } catch (cause) {
      setRemovedPromotionIds(current => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
      error(cause)
    }
  }
  async function togglePromotion(promotion: Promotion) {
    try { await api(`promotions/${promotion.id}`, 'PATCH', { hidden: !promotion.hidden }); await refresh(); setNotice({ text: promotion.hidden ? 'Promotion shown' : 'Promotion hidden', error: false }) }
    catch (cause) { error(cause) }
  }
  async function saveSaleEdit(event: FormEvent) {
    event.preventDefault()
    if (!saleEdit || busy) return
    const { sale, payment, voidSale } = saleEdit
    setBusy(true)
    try {
      await api(`sales/${sale.id}`, 'PATCH', { editedAt: sale.editedAt ?? null, action: voidSale ? 'void' : 'payment', payment })
      setSaleEdit(null)
      await refresh()
      setNotice({ text: voidSale ? 'Sale voided' : 'Sale updated', error: false })
    } catch (message) { error(message) }
    finally { setBusy(false) }
  }

  async function completeSale() {
    if (selectedPromotionId !== null && !selectedPromotion) return error('Promotion unavailable. Refresh and try again.')
    const cash = toCents(received)
    if (payment === 'cash' && (!Number.isSafeInteger(cash) || cash < cartTotal)) return error('Insufficient cash received')
    if (payment === 'promptpay' && !promptpayQr) return error('Wait for the PromptPay QR code')
    setBusy(true)
    try {
      const result = await api<{ id: number; total: number }>('sales', 'POST', { requestId: saleRequestId.current, payment, received: payment === 'cash' ? cash : null, promotionId: selectedPromotionId, items: cart, ...(activeTableId !== null ? { tableId: activeTableId, tableVersion: activeTableVersion } : {}) })
      saleRequestId.current = requestId()
      setCart([])
      setSelectedPromotionId(null)
      setCheckout(false)
      setReceived('')
      if (activeTableId !== null) { setActiveTableId(null); setActiveTableVersion(null); setTab('tables') }
      await refresh()
      setNotice({ text: `Sale #${result.id} recorded: ${money(result.total)}`, error: false })
    } catch (cause) { error(cause); await refresh().catch(() => {}) }
    finally { setBusy(false) }
  }

  const reportDatePicker = (
    <Popover.Root open={datePickerOpen} onOpenChange={open => { setDatePickerOpen(open); if (open) { setDraftFrom(reportFrom); setDraftTo(reportTo); setDateAnchor(null); setCalendarMonth(`${reportTo.slice(0, 7)}-01`) } }}>
                    <Popover.Trigger asChild><Button variant="outline" className="h-[calc(var(--radius-card)*2)] w-full justify-start gap-3 rounded-full border-0 bg-background text-foreground shadow-sm sm:w-auto"><CalendarDays className="text-primary-ink" />{new Date(`${reportFrom}T12:00:00`).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}{reportFrom !== reportTo && ` – ${new Date(`${reportTo}T12:00:00`).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`}</Button></Popover.Trigger>
                    <Popover.Portal><Popover.Content align="end" sideOffset={8} className="z-50 w-[min(330pt,calc(100vw-24pt))] rounded-card bg-background p-inset shadow-xl outline-none">
                      <div className="mb-4 grid grid-cols-4 gap-2">{reportPresets.map(({ label, from, to }) => {
                        const selected = draftFrom === from && draftTo === to
                        return <Button key={label} variant={selected ? 'default' : 'outline'} aria-pressed={selected} size="sm" className="min-w-0 px-1 text-xs" onClick={() => {
                          setDraftFrom(from)
                          setDraftTo(to)
                          setDateAnchor(null)
                          setCalendarMonth(`${to.slice(0, 7)}-01`)
                        }}>{label}</Button>
                      })}</div>
                      <div className="mb-3 flex items-center justify-between"><Button variant="ghost" size="icon" className="size-11" aria-label="Previous month" onClick={() => setCalendarMonth(dateKey(new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1)))}><ChevronLeft /></Button><strong className="text-sm">{monthDate.toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { month: 'long', year: 'numeric' })}</strong><Button variant="ghost" size="icon" className="size-11" aria-label="Next month" onClick={() => setCalendarMonth(dateKey(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1)))}><ChevronRight /></Button></div>
                      <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day} className="py-1">{day}</span>)}</div>
                      <div className="grid grid-cols-7 gap-y-1">{Array.from({ length: monthDate.getDay() + monthLength }, (_, index) => { const number = index - monthDate.getDay() + 1; if (number < 1) return <span key={index} />; const day = `${calendarMonth.slice(0, 7)}-${String(number).padStart(2, '0')}`; const start = day === draftFrom; const end = day === draftTo; const middle = day > draftFrom && day < draftTo; return <button key={day} type="button" disabled={day > today} aria-label={new Date(`${day}T12:00:00`).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} aria-pressed={day >= draftFrom && day <= draftTo} onClick={() => selectReportDay(day)} className={`relative flex h-8 items-center justify-center text-sm transition-colors disabled:text-muted-foreground/40 ${middle ? 'bg-primary/10 text-primary-ink' : 'hover:bg-muted'} ${start && !end ? 'before:absolute before:inset-y-0 before:right-0 before:w-1/2 before:bg-primary/10' : ''} ${end && !start ? 'before:absolute before:inset-y-0 before:left-0 before:w-1/2 before:bg-primary/10' : ''}`}><span className={`relative z-10 flex size-8 items-center justify-center rounded-full ${start || end ? 'bg-primary text-primary-foreground' : ''}`}>{number}</span></button> })}</div>
                      <div className="mt-4 flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setDatePickerOpen(false)}>Cancel</Button><Button size="sm" disabled={dayCount(draftFrom, draftTo) > 366} onClick={() => { setReportRange({ from: draftFrom, to: draftTo }); setDatePickerOpen(false) }}>Select</Button></div>
                    </Popover.Content></Popover.Portal>
                  </Popover.Root>
  )

  const notification = notice && createPortal(
    notice.action === 'undo-clear' ? <div role="status" className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-foreground px-3 py-1 text-white shadow-xl md:bottom-6">
      <p className="min-w-0 px-2 text-sm font-medium">{notice.text}</p>
      <Button variant="ghost" className="h-11 shrink-0 px-3 font-semibold text-white hover:bg-white/10 hover:text-white" onClick={() => { if (clearedBasket.current) { setCart(clearedBasket.current.cart); setSelectedPromotionId(clearedBasket.current.selectedPromotionId) } setNotice(null) }}>Undo</Button>
      <Button variant="ghost" size="icon" className="size-11 shrink-0 rounded-full text-white hover:bg-white/10 hover:text-white" aria-label="Dismiss message" onClick={() => setNotice(null)}><X className="size-4" /></Button>
    </div> : <div role={notice.error ? 'alert' : 'status'} className="fixed top-[max(16px,env(safe-area-inset-top))] right-4 left-4 z-[100] flex items-start gap-3 rounded-2xl bg-background p-4 shadow-xl animate-in fade-in slide-in-from-top-2 duration-200 sm:left-auto sm:w-[360px]">
      {notice.error ? <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" />}
      <p className="min-w-0 flex-1 self-center text-sm leading-5 break-words text-foreground">{notice.text}</p>
      <Button variant="ghost" size="icon" className="size-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground" aria-label="Dismiss message" onClick={() => setNotice(null)}><X className="size-4" /></Button>
    </div>, document.body,
  )

  if (authenticated === null) return (
    <div ref={centerStartupOnIPhone} className="opos-startup-screen fixed inset-x-0 top-0 grid h-dvh place-items-center overflow-hidden bg-background p-inset pb-[calc(12pt+var(--startup-top-inset,0px))] text-center text-sm text-muted-foreground">
      {startupFailed ? (
        <div className="space-y-3">
          <p role="alert">Couldn’t connect to OPOS.</p>
          <Button type="button" onClick={checkStartupSession}>Retry</Button>
        </div>
      ) : <div role="status">
        <span className="sr-only">Loading OPOS…</span>
        <div aria-hidden="true" className="relative size-28 overflow-hidden bg-primary/20 mask-[url(/assets/opos-sidebar.png)] mask-contain mask-center mask-no-repeat">
          <div className="opos-loading-wave absolute inset-x-[-35%] top-0 bottom-[-20%] bg-primary" />
        </div>
      </div>}
    </div>
  )
  if (!authenticated && registerMode) return <RegisterAccess request={api} onUnlock={refresh} />
  if (!authenticated) return (
    <div className="grid min-h-svh place-items-center bg-app-background p-5">
      <Card className="w-full max-w-sm border-0 bg-background shadow-sm">
        <CardHeader className="items-center text-center">
          <span role="img" aria-label="OPOS" className="mx-auto mb-3 size-16 bg-primary mask-[url(/assets/opos-sidebar.png)] mask-contain mask-center mask-no-repeat" />
          <h1 className="text-2xl leading-none font-semibold tracking-tight">{authMode === 'signin' ? 'Welcome back' : 'Create an account'}</h1>
        </CardHeader>
        <CardContent>
          <form onSubmit={authMode === 'signin' ? login : signup} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="login-email">{legacyLogin && authMode === 'signin' ? 'Legacy username' : 'Email'}</Label><Input id="login-email" type={legacyLogin && authMode === 'signin' ? 'text' : 'email'} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} value={loginEmail} onChange={event => setLoginEmail(event.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} minLength={authMode === 'signup' ? 12 : undefined} required /></div>
            {authMode === 'signup' && <p className="text-sm text-muted-foreground">To create another store with the same email, use your existing store password.</p>}
            {authMode === 'signup' && <div className="space-y-2"><Label htmlFor="signup-confirm">Confirm password</Label><Input id="signup-confirm" type="password" autoComplete="new-password" value={signupConfirm} onChange={event => setSignupConfirm(event.target.value)} minLength={12} required /></div>}
            {authMode === 'signup' && <div className="flex items-start gap-2 text-sm leading-5">
              <input id="accept-terms" type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={acceptedTerms} onChange={event => setAcceptedTerms(event.target.checked)} aria-label="I agree to the Terms and conditions" required />
              <div>
                <label htmlFor="accept-terms" className="cursor-pointer">I agree to the</label>{' '}
                <Dialog>
                  <DialogTrigger asChild><button type="button" className="inline-flex min-h-[44pt] items-center text-left font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-primary-ink">Terms and conditions</button></DialogTrigger>
                  <DialogContent className="max-w-[min(22rem,calc(100%-24pt))] sm:max-w-[22rem]">
                    <DialogHeader className="text-left">
                      <DialogTitle className="pr-9 text-base leading-7">Terms and conditions</DialogTitle>
                      <DialogDescription>Use OPOS only for registers you’re authorized to manage. Keep your sign-in details private. OPOS uses a session cookie to keep you signed in. {platformActivityNotice}</DialogDescription>
                    </DialogHeader>
                  </DialogContent>
                </Dialog>
              </div>
            </div>}
            {notification}
            <Button className="min-h-[44pt] w-full" disabled={busy || (authMode === 'signup' && !acceptedTerms)}>{authMode === 'signin' ? 'Sign in' : 'Sign up'}</Button>
            <p className="text-center text-sm text-muted-foreground">{authMode === 'signin' ? "Don't have an account?" : 'Have an account?'} <button type="button" className="inline-flex min-h-[44pt] items-center px-2 font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-primary-ink" onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setPassword(''); setSignupConfirm(''); setAcceptedTerms(false); setNotice(null) }}>{authMode === 'signin' ? 'Sign up' : 'Sign in'}</button></p>
          </form>
          {authMode === 'signin' && <div className="mt-1 flex flex-wrap items-center justify-center">
            <button type="button" className="inline-flex min-h-[44pt] items-center px-3 text-sm font-medium text-muted-foreground underline underline-offset-2" onClick={() => { setLegacyLogin(!legacyLogin); setLoginEmail('') }}>{legacyLogin ? 'Sign in with email' : 'Sign in to a legacy account'}</button>
            <a href="/pos?setup" className="inline-flex min-h-[44pt] items-center px-3 text-sm font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-primary-ink">Set up POS</a>
          </div>}
          {profiles.length > 0 && <div className="mt-inset grid gap-2 border-t border-border pt-inset">
            {profiles.map(profile => <Button key={profile.id} type="button" variant="outline" onClick={() => selectProfile(profile.id)}><span>Continue as</span><span className="truncate" translate="no">{profile.name || `Store #${profile.id}`}</span></Button>)}
          </div>}
        </CardContent>
      </Card>
    </div>
  )

  const navigationItems = ([{ key: 'pos', label: 'POS', icon: ShoppingCart }, ...(restaurantEnabled ? [{ key: 'tables' as const, label: 'Tables', icon: DiningTableIcon }] : []), { key: 'reports', label: 'Reports', icon: ChartNoAxesColumn }, { key: 'inventory', label: 'Menu', icon: Utensils }, { key: 'stock', label: 'Stock', icon: Boxes }, { key: 'dashboard', label: 'Promotions', icon: TicketPercent }, { key: 'overview', label: 'Dashboard', icon: LayoutDashboard }] as const).filter(({ key }) => {
              if (key === 'inventory' || key === 'dashboard') return canEditCatalog
              if (key === 'reports' || key === 'stock') return ownerAccess || deviceRole === 'manager'
              if (key === 'overview') return ownerAccess
              return true
            })

  const mobileNavigationItems = navigationItems.filter(item => ['pos', 'tables', 'reports', 'inventory'].includes(item.key))
  const mobileNavigationIndex = mobileNavigationItems.findIndex(item => item.key === tab)
  const mobileActiveIndex = mobileNavigationIndex < 0 ? mobileNavigationItems.length : mobileNavigationIndex
  const billingLocked = !!billing?.locked && !registerMode && tab !== 'settings'

  return (
    <SidebarProvider defaultOpen={false} className="min-h-dvh" style={{ '--sidebar-width': '156pt', '--sidebar-width-icon': '48pt' } as React.CSSProperties}>
      <header className="pointer-events-auto fixed inset-x-0 top-0 z-40 flex h-14 items-center border-b-[0.75pt] border-border bg-white/95 pl-2 pr-inset text-foreground backdrop-blur-sm md:hidden">
        <SidebarTrigger className="size-11 shrink-0 rounded-lg text-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&_svg]:!size-6" />
        <span className="ml-2 text-xl font-extrabold tracking-[-.04em] text-foreground">OPOS</span>
        <span aria-hidden="true" className="ml-2 size-2 rounded-full bg-emerald-500" />
      </header>
      <Sidebar className="!top-16 !bottom-0 !h-auto border-sidebar-border bg-sidebar text-sidebar-foreground md:!top-0">
        <SidebarContent className="pt-4 md:pt-3">
          <div className="hidden h-10 shrink-0 items-center gap-2 overflow-hidden pl-3 pr-2 md:flex">
            <span role="img" aria-label="OPOS" className="size-10 flex-none bg-primary mask-[url(/assets/opos-sidebar.png)] mask-contain mask-center mask-no-repeat" />
            <span aria-hidden="true" className="min-w-0 max-w-[96pt] overflow-hidden text-xl font-extrabold tracking-[-.04em] whitespace-nowrap text-foreground transition-[max-width,opacity] duration-200 ease-in-out group-data-[collapsible=icon]:max-w-0 group-data-[collapsible=icon]:opacity-0">OPOS</span>
            <SidebarTrigger className="ml-auto hidden size-8 rounded-[8pt] border-[0.75pt] border-border bg-white text-muted-foreground shadow-[var(--shadow-control)] hover:text-foreground md:inline-flex group-data-[collapsible=icon]:hidden">
              <ChevronsLeft className="size-4" />
            </SidebarTrigger>
          </div>
          <SidebarMenu className="gap-2 px-3">
            {(['Operations', 'Management'] as const).map(section => {
              const items = navigationItems.filter(item => section === 'Operations' ? item.key === 'pos' || item.key === 'tables' : item.key !== 'pos' && item.key !== 'tables')
              if (!items.length) return null
              return <div key={section} className="contents">
                <p className="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground group-data-[collapsible=icon]:hidden">{section}</p>
                {items.map(({ key, label, icon: Icon }) => (
                  <SidebarMenuItem key={key}>
                    <SidebarMenuButton closeOnSelect className="h-10 px-3 !transition-none group-data-[collapsible=icon]:!h-10 group-data-[collapsible=icon]:!w-full group-data-[collapsible=icon]:!p-3" isActive={tab === key} onClick={() => selectTab(key)} aria-label={label}>
                      <Icon /><span className="transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0">{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </div>
            })}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="border-t-[0.75pt] border-sidebar-border/80 px-3 py-4 pt-3 md:py-3">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton closeOnSelect className="h-10 px-3 !transition-none group-data-[collapsible=icon]:!h-10 group-data-[collapsible=icon]:!w-full group-data-[collapsible=icon]:!p-3" isActive={tab === 'settings'} onClick={() => selectTab('settings')} aria-label="Settings">
                <Settings /><span className="transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0">Settings</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <div className="flex items-center gap-2">
              {!registerMode && <ShopSwitcher profiles={profiles} active={profiles.find(profile => profile.id === ownerProfileId)} refresh={refreshProfiles} select={profile => selectProfile(profile.id, true)} signIn={addShopProfile} />}
            <SidebarTrigger className="hidden size-9 shrink-0 p-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:inline-flex group-data-[collapsible=icon]:inline-flex md:group-data-[state=expanded]:hidden">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 7v10" />
              </svg>
            </SidebarTrigger>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className={`min-h-dvh min-w-0 bg-canvas pt-14 ${tab === 'pos' ? 'pb-[calc(152px+env(safe-area-inset-bottom))]' : 'pb-[calc(64px+env(safe-area-inset-bottom))]'} md:py-0 md:pt-0`}>
        {billing?.enabled && !registerMode && <BillingBanner billing={billing} request={api} />}
        <div className="mx-auto w-full max-w-[1080pt] p-inset">
          {notification}
          {(registerMode || branchId !== 'main') && <p className="mb-2 text-sm text-muted-foreground" translate="no">{branchName}{registerName && ` · ${registerName}`}</p>}
          <div className={tab === 'pos' ? 'grid items-start gap-inset lg:grid-cols-[minmax(0,1fr)_255pt] xl:grid-cols-[minmax(0,1fr)_270pt]' : 'block'}>
            <section className="min-w-0">
              {billingLocked ? <BillingLock request={api} onSignOut={logout} /> : <>
              {tab === 'tables' && restaurantEnabled && <TablesPage registerMode={!ownerAccess} tables={tables} grid={tableGrid} request={api} refresh={refresh} openOrder={openTableOrder} canOpenOrder={canOpenTableOrder} transferOrder={transferTableOrder} onGuestUpdated={(table, previousVersion) => { if (activeTableId === table.id && activeTableVersion === previousVersion) setActiveTableVersion(table.version) }} itemName={id => products.find(product => product.id === id)?.name || `Product #${id}`} lineTotal={lineTotal} onError={error} />}
              {tab === 'overview' && <DashboardPage language={language} sales={activeSales} products={products} stock={stock} expenses={expenses} from={reportFrom} to={reportTo} datePicker={reportDatePicker}
                onSaveExpense={async (id, input) => {
                  await api(id === null ? 'expenses' : `expenses/${id}`, id === null ? 'POST' : 'PUT', input)
                  await refresh()
                  setNotice({ text: id === null ? 'Expense added' : 'Expense updated', error: false })
                }}
                onDeleteExpense={async id => {
                  await api(`expenses/${id}`, 'DELETE')
                  await refresh()
                  setNotice({ text: 'Expense removed', error: false })
                }}
              />}
              {tab === 'dashboard' && <>
                <div className="mb-inset flex min-h-[calc(var(--radius-card)*2)] items-center"><PageHeading title="Promotions" subtitle="Discounts and bundle offers applied at checkout" /></div>
                <Card className="mb-inset gap-inset rounded-[14pt] p-inset">
                  <CardContent className="px-0">
                    <form onSubmit={savePromotion} className="grid gap-4 lg:grid-cols-3 lg:items-start">
                      <div className="space-y-2"><Label htmlFor="promotion-name">Name</Label><Input id="promotion-name" placeholder="Weekend special" value={promotionName} onChange={event => setPromotionName(event.target.value)} required maxLength={80} /></div>
                      {promotionEffectsForm.map((effect, index) => <div key={index} className="grid min-w-0 grid-cols-2 items-end gap-2">
                        <div className="min-w-0 space-y-2"><Label>Type {index + 1}{index === 1 && ' (optional)'}</Label><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button type="button" variant="outline" className="w-full justify-between border-input"><span className="truncate">{promotionTypeLabels[effect.type]}</span><ChevronDown /></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content align="start" sideOffset={5} className="z-50 min-w-36 rounded-md bg-background p-1 shadow-md">{(index === 0 ? ['fixed', 'percent', 'free_addon', 'buy_two_get_one'] : ['none', 'fixed', 'percent', 'free_addon', 'buy_two_get_one']).map(type => <DropdownMenu.Item key={type} disabled={type !== 'none' && promotionEffectsForm.some((other, i) => i !== index && other.type === type)} onSelect={() => setPromotionEffectsForm(current => current.map((entry, i) => i === index ? { type: type as EffectForm['type'], value: '', addonName: '' } : entry))} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-accent data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40">{promotionTypeLabels[type as EffectForm['type']]}</DropdownMenu.Item>)}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div>
                        {(effect.type === 'fixed' || effect.type === 'percent') && <div className="min-w-0 space-y-2"><Label htmlFor={`promotion-value-${index}`}>{effect.type === 'fixed' ? 'Amount (฿)' : 'Percent (%)'}</Label><Input id={`promotion-value-${index}`} type="number" min={effect.type === 'fixed' ? '0.01' : '1'} max={effect.type === 'percent' ? '100' : undefined} step={effect.type === 'fixed' ? '0.01' : '1'} value={effect.value} onChange={event => setPromotionEffectsForm(current => current.map((entry, i) => i === index ? { ...entry, value: event.target.value } : entry))} required /></div>}
                        {effect.type === 'free_addon' && <div className="min-w-0 space-y-2"><Label>Free add-on</Label><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button type="button" variant="outline" disabled={!availableAddonNames.length} className="w-full justify-between border-input"><span className="truncate">{effect.addonName || 'Choose add-on'}</span><ChevronDown /></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content align="start" sideOffset={5} className="z-50 max-h-[200pt] min-w-36 overflow-y-auto rounded-md bg-background p-1 shadow-md">{availableAddonNames.map(name => <DropdownMenu.Item key={name} onSelect={() => setPromotionEffectsForm(current => current.map((entry, i) => i === index ? { ...entry, addonName: name } : entry))} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-accent">{name}</DropdownMenu.Item>)}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div>}
                      </div>)}
                      <div className="space-y-2 lg:col-span-3">
                        <Label htmlFor="promotion-usage-limit">Total uses <span className="text-muted-foreground">(optional)</span></Label>
                        <Input id="promotion-usage-limit" className="max-w-48" type="number" min="1" max="1000000" step="1" placeholder="Unlimited" value={promotionUsageLimit} onChange={event => setPromotionUsageLimit(event.target.value)} />
                      </div>
                      <div className="flex min-w-0 items-end gap-3 lg:col-span-3">
                        <div className="min-w-0 flex-1 space-y-2"><Label htmlFor="promotion-categories">Applies to</Label><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button id="promotion-categories" type="button" variant="outline" className="w-full justify-between border-input"><span className="truncate">{promotionCategories === null ? 'All categories' : promotionCategories.length ? promotionCategories.map(category => category || 'Uncategorized').join(', ') : 'Choose categories'}</span><ChevronDown className="shrink-0" /></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content align="start" sideOffset={5} className="z-50 max-h-[200pt] min-w-48 max-w-[calc(100vw-32px)] overflow-y-auto rounded-md bg-background p-1 shadow-md"><DropdownMenu.CheckboxItem checked={promotionCategories === null} onCheckedChange={() => setPromotionCategories(null)} onSelect={event => event.preventDefault()} className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none focus:bg-accent"><span className="w-4 text-primary-ink"><DropdownMenu.ItemIndicator>✓</DropdownMenu.ItemIndicator></span>All categories</DropdownMenu.CheckboxItem><DropdownMenu.Separator className="my-1 h-px bg-border" />{visibleCategories.map(category => <DropdownMenu.CheckboxItem key={category} checked={promotionCategories?.includes(category) ?? false} onCheckedChange={checked => setPromotionCategories(current => checked ? [...(current || []), category] : (current || []).filter(value => value !== category))} onSelect={event => event.preventDefault()} className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none focus:bg-accent"><span className="w-4 text-primary-ink"><DropdownMenu.ItemIndicator>✓</DropdownMenu.ItemIndicator></span>{category || 'Uncategorized'}</DropdownMenu.CheckboxItem>)}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div>
                        <div className="flex shrink-0 gap-2">{editingPromotionId !== null && <Button type="button" variant="outline" onClick={resetPromotionForm}>Cancel</Button>}<Button type="submit" disabled={busy}>{editingPromotionId === null ? <><Plus /> Add</> : <><SquarePen /> Save promotion</>}</Button></div>
                      </div>
                      {promotions.some(promotion => promotion.id === editingPromotionId && promotion.productIds && promotion.categories == null) && <p className="text-xs text-muted-foreground lg:col-span-3">Saving switches this promotion from selected items to the selected categories.</p>}
                </form></CardContent></Card>
                <CardGroup><div className="mb-2 flex items-center gap-2 px-1"><TicketPercent className="size-4 text-primary-ink" /><span className="text-sm font-medium">Saved promotions</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{promotions.length}</span></div><Card className="gap-0 overflow-hidden py-0"><CardContent className="px-0">{promotions.length ? <Table><TableHeader><TableRow><TableHead className="first:pl-inset">Promotion</TableHead><TableHead>Discount</TableHead><TableHead>Uses</TableHead><TableHead>Applies to</TableHead><TableHead className="text-right last:pr-inset">Actions</TableHead></TableRow></TableHeader><TableBody>{promotions.map(promotion => <TableRow key={promotion.id}><TableCell className="font-medium first:pl-inset"><span translate="no">{promotion.name}</span><span className="ml-2 inline-flex gap-1">{promotion.hidden ? <Badge variant="neutral">Hidden</Badge> : <Badge variant="success">Active</Badge>}{promotion.usageLimit != null && <Badge variant="brand">{Math.max(0, promotion.usageLimit - (promotion.usedCount || 0))} remaining</Badge>}</span></TableCell><TableCell>{effectsOf(promotion).map(effectLabel).join(' + ')}</TableCell><TableCell className="tabular-nums"><div className="whitespace-nowrap"><span>{promotion.usedCount || 0}</span><span className="text-muted-foreground"> / {promotion.usageLimit ?? 'Unlimited'}</span></div></TableCell><TableCell>{promotion.categories ? promotion.categories.map(category => category || 'Uncategorized').join(', ') : promotion.productIds ? 'Selected items (previous scope)' : 'All categories'}</TableCell><TableCell className="text-right last:pr-inset"><div className="flex justify-end gap-2"><Button variant="ghost" size="icon" className={`size-11 rounded-full ${promotion.hidden ? "text-muted-foreground hover:text-muted-foreground" : "text-primary-ink hover:text-primary-ink"}`} aria-label={`${promotion.hidden ? "Show" : "Hide"} ${promotion.name}`} onClick={() => togglePromotion(promotion)}>{promotion.hidden ? <EyeOff /> : <Eye />}</Button><Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`Edit ${promotion.name}`} onClick={() => editPromotion(promotion)}><SquarePen /></Button><Button variant="ghost" size="icon" className="size-11 rounded-full text-destructive hover:text-destructive" aria-label={`Remove ${promotion.name}`} onClick={() => setDeletingPromotionId(promotion.id)}><Trash2 /></Button></div></TableCell></TableRow>)}</TableBody></Table> : <p className="p-inset text-sm text-muted-foreground">No promotions yet.</p>}</CardContent></Card></CardGroup>
              </>}
              {tab === 'pos' && <>
                <div className="mb-inset flex min-h-[calc(var(--radius-card)*2)] flex-wrap items-center gap-inset"><PageHeading title="POS" />{menuCategories.length > 0 && <CategorySelector categories={visibleCategories} value={selectedCategory} onChange={setSelectedCategory} />}<div className="relative min-w-[180pt] flex-1 sm:ml-auto sm:max-w-xs"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search products" placeholder="Search your catalog..." value={search} onChange={event => setSearch(event.target.value)} className="h-11 w-full rounded-full border-[0.75pt] border-border bg-white ps-9 pe-4 shadow-[var(--shadow-control)]" /></div></div>
                {activeTableId !== null && <Card className="mb-inset gap-0 border-0 bg-background p-inset shadow-sm"><CardContent className="flex flex-wrap items-center justify-between gap-3 px-0"><div className="flex items-center gap-2 font-semibold"><DiningTableIcon className="size-5 text-primary-ink" />{activeTableName || `Table ${activeTableId}`}{activeTable?.openedAt && <span className="text-xs font-normal text-muted-foreground">{activeTable.guests} guests</span>}</div><div className="flex flex-wrap gap-2">{activeTable && activeTable.version !== activeTableVersion && <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (activeTable.openedAt) { setCart(structuredClone(activeTable.order)); setActiveTableVersion(activeTable.version) } else { setCart([]); setActiveTableId(null); setActiveTableVersion(null); setTab('tables') } }}>Reload saved order</Button>}<Button variant="outline" size="sm" disabled={busy} onClick={leaveTableOrder}>Tables</Button></div></CardContent></Card>}
                {matching.length ? <div className="grid grid-cols-2 content-start gap-inset sm:grid-cols-3 lg:grid-cols-4">
                  {matching.map(product => { const img = product.image || productImages[product.name.trim().toLowerCase()]; const inCart = cart.filter(item => item.id === product.id).reduce((sum, item) => sum + item.quantity, 0); return <Card key={product.id} className="gap-0 rounded-[14pt] border-[0.75pt] border-border bg-white py-0 shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[#cfd6e2] hover:shadow-md">
                    <Button variant="ghost" className="relative h-full w-full flex-col items-start justify-start gap-2.5 rounded-[14pt] p-3 text-left whitespace-normal text-foreground hover:bg-surface-subtle/60 hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100" onClick={() => { if (product.addons.length) { setSelectingProduct(product); setSelectedAddons([]) } else addToCart(product) }}>
                      {inCart > 0 && <span aria-hidden="true" className="absolute top-2 right-2 grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-white shadow-xs">{inCart}</span>}
                      {inCart > 0 && <span className="sr-only">{inCart} in basket</span>}
                      {img ? <img src={img} alt={product.name} className="mb-auto aspect-square w-full rounded-[10pt] object-cover" /> : <span className="mb-auto grid aspect-square w-full place-items-center rounded-[10pt] bg-primary-soft text-primary-ink"><Package className="size-8" /></span>}
                      <div className="flex w-full flex-col gap-0.5">
                        <span className="line-clamp-1 text-lg leading-tight font-semibold tracking-tight text-foreground" translate="no">{product.name}</span>
                        <span className="text-sm leading-tight font-semibold tabular-nums text-primary-ink">{money(product.price)}</span>
                      </div>
                    </Button>
                  </Card> })}
                </div> : search || selectedCategory !== null ? <Card className="min-h-52 items-center justify-center border-0 bg-background shadow-sm"><CardContent className="text-center"><h2 className="font-semibold">No matching products</h2><p className="mt-1 text-sm text-muted-foreground">Try another search or category.</p></CardContent></Card> : <Card className="relative min-h-[300pt] justify-center overflow-hidden border-0 bg-primary text-primary-foreground shadow-lg shadow-primary/10"><div aria-hidden="true" className="absolute -right-20 -top-28 size-80 rounded-full bg-white/15 blur-3xl" /><CardContent className="relative z-10 max-w-[315pt]"><span className="mb-7 grid size-12 place-items-center rounded-lg bg-white/10 text-primary-foreground"><Package className="size-6" /></span><p className="mb-2 text-xs font-semibold tracking-[.18em] text-primary-foreground">READY WHEN YOU ARE</p><h2 className="text-3xl font-semibold leading-tight tracking-tight">{canEditCatalog ? 'Start with your first product.' : 'No products available'}</h2>{canEditCatalog && <>
                  <p className="mt-3 max-w-sm text-sm leading-6 text-primary-foreground">Add products to your catalog, then tap any item here to ring it up.</p><Button variant="secondary" className="mt-7 bg-white text-primary-ink hover:bg-sidebar-accent" onClick={() => { setTab('inventory'); openProduct() }}><Plus /> Add a product</Button>
                </>}</CardContent><div aria-hidden="true" className="absolute right-8 top-20 hidden h-56 w-44 rotate-[-10deg] rounded-lg border-[0.75pt] border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-sm sm:block"><div className="mb-5 grid size-12 place-items-center rounded-lg bg-white/15"><Package className="size-6 text-white" /></div><div className="h-2 w-28 rounded-[3pt] bg-white/40" /><div className="mt-3 h-2 w-20 rounded-[3pt] bg-white/20" /><div className="mt-10 h-[0.75pt] bg-white/20" /><div className="mt-5 h-3 w-16 rounded-[3pt] bg-white/60" /></div></Card>}
              </>}
              {tab === 'stock' && <StockPage sharedItems={!ownerAccess || currentBranchId !== "main"} stock={stock} removeItem={ownerAccess && currentBranchId === 'main' ? async id => {
                await api(`stock/${id}`, 'DELETE')
                await refresh()
              } : undefined} saveEdit={async (id, input) => {
                try {
                  const item = await api<StockItem>(`stock/${id}`, 'PATCH', input)
                  setStock(current => current.map(entry => entry.id === id ? item : entry))
                } catch (cause) {
                  await refresh().catch(() => {})
                  throw cause
                }
              }} savePurchase={async (id, input) => {
                const item = await api<StockItem>(id === null ? 'stock' : `stock/${id}/restock`, 'POST', input)
                setStock(current => current.some(entry => entry.id === item.id)
                  ? current.map(entry => entry.id === item.id ? item : entry)
                  : [...current, item])
              }} />}
              {tab === 'inventory' && <>
                <div className="mb-inset flex min-h-[calc(var(--radius-card)*2)] flex-wrap items-center justify-between gap-3"><PageHeading title="Menu" subtitle={`${products.length} products`} /><div className="flex flex-wrap items-center gap-2"><Input aria-label="Search menu" placeholder="Search menu…" value={menuSearch} onChange={event => setMenuSearch(event.target.value)} className="h-10 w-full rounded-[9pt] sm:w-52" /><MenuImport names={products.map(product => product.name)} onError={error} onImport={async csv => { const result = await api<{ added: number; skipped: number }>('products/import', 'POST', { csv }); await refresh(); setNotice({ text: `${result.added} menu ${result.added === 1 ? 'item' : 'items'} added${result.skipped ? ` · ${result.skipped} skipped` : ''}`, error: false }) }} /><Button className="h-10 rounded-[9pt] has-[>svg]:px-inset" onClick={() => openProduct()}><Plus /> Add product</Button></div></div>
                {products.length ? <Card className="gap-0 overflow-hidden py-0">
                  <CardContent className="px-0"><Table><TableHeader><TableRow>{([{ key: 'name', label: 'Product', width: 'w-[24%] first:pl-inset' }, { key: 'category', label: 'Category', width: 'w-[14%]' }, { key: 'priority', label: 'Priority', width: 'w-[14%]' }] as const).map(column => <TableHead key={column.key} className={column.width} aria-sort={menuSort.key === column.key ? menuSort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}><button type="button" className="inline-flex items-center gap-2 rounded-sm py-2 transition-colors hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Sort ${column.label.toLowerCase()} ${column.key === 'priority' ? menuSort.key === column.key && menuSort.direction === 'asc' ? 'Low to High' : 'High to Low' : menuSort.key === column.key && menuSort.direction === 'asc' ? 'Z to A' : 'A to Z'}`} onClick={() => sortMenu(column.key)}>{column.label}{menuSort.key !== column.key ? <ArrowUpDown className="size-3.5" aria-hidden="true" /> : menuSort.direction === 'asc' ? <ArrowUp className="size-3.5 text-primary-ink" aria-hidden="true" /> : <ArrowDown className="size-3.5 text-primary-ink" aria-hidden="true" />}</button></TableHead>)}<TableHead className="w-[12%]">Price</TableHead><TableHead className="w-[20%]">Add-ons</TableHead><TableHead className="w-[16%] text-right last:pr-inset">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>{sortedMenu.map(product => <TableRow key={product.id} className={product.hidden ? 'text-muted-foreground' : undefined}><TableCell className="font-medium first:pl-inset"><span translate="no">{product.name}</span>{product.hidden && <Badge variant="neutral" className="ml-2">Hidden</Badge>}</TableCell><TableCell>{product.category ? <Badge variant="neutral">{product.category}</Badge> : '—'}</TableCell><TableCell>{priorityLabel[product.priority]}</TableCell><TableCell className="tabular-nums">{money(product.price)}</TableCell><TableCell>{product.addons.length ? product.addons.map(addon => `${addon.name} ${money(addon.price)}`).join(', ') : '—'}</TableCell><TableCell className="text-right last:pr-2"><div className="flex items-center justify-end gap-2"><Button variant="ghost" size="icon" className={`size-11 rounded-full ${product.hidden ? 'text-muted-foreground hover:text-muted-foreground' : 'text-primary-ink hover:text-primary-ink'}`} aria-label={`${product.hidden ? 'Show' : 'Hide'} ${product.name}`} onClick={() => api(`products/${product.id}`, 'PATCH', { hidden: !product.hidden }).then(refresh).catch(error)}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle">{product.hidden ? <EyeOff /> : <Eye />}</span></Button><Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`Edit ${product.name}`} onClick={() => openProduct(product)}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><SquarePen /></span></Button><Button variant="ghost" size="icon" className="size-11 rounded-full text-destructive hover:text-destructive" aria-label={`Delete ${product.name}`} onClick={() => setDeletingId(product.id)}><span className="grid size-8 place-items-center rounded-full hover:bg-surface-subtle"><Trash2 /></span></Button></div></TableCell></TableRow>)}</TableBody>
                  </Table></CardContent>
                </Card> : <Card className="min-h-64 items-center justify-center border-0 bg-background shadow-sm"><CardContent className="flex flex-col items-center text-center"><span className="mb-4 grid size-12 place-items-center rounded-lg bg-primary/10 text-primary-ink"><Utensils className="size-5" /></span><h2 className="font-semibold">No products in your catalog</h2><p className="mt-1 text-sm text-muted-foreground">Add a product to make it available at the register.</p></CardContent></Card>}
              </>}
              {tab === 'reports' && <>
                <div className="mb-inset flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  {reportView === null ? <PageHeading title="Reports" subtitle={`${new Date(`${reportFrom}T12:00:00`).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} – ${new Date(`${reportTo}T12:00:00`).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`} /> : <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                      <button type="button" className="transition-colors hover:text-primary-ink" onClick={() => setReportView(null)}>Reports</button>
                      <ChevronRight className="size-3.5" />
                      <span className="font-medium text-foreground">{reportView === 'sales' ? 'Sales report' : 'Menu report'}</span>
                    </div>
                    <div className="mt-2"><PillSelector variant="segmented" label="Report views" value={reportView} onChange={setReportView} options={[{ value: 'sales', label: 'Sales report', icon: <BarChart3 /> }, { value: 'menu', label: 'Menu report', icon: <Utensils /> }]} /></div>
                  </div>}
                  {reportDatePicker}
                </div>
                {reportView !== null && <div className="mb-inset flex flex-wrap items-center justify-between gap-2">
                  <p role="status" className="text-sm text-muted-foreground">
                    <span>Last refreshed</span>{' '}
                    {reportUpdatedAt && <time dateTime={reportUpdatedAt.toISOString()}>{reportUpdatedAt.toLocaleString(language === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium' })}</time>}
                  </p>
                  <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={reportRefreshing} onClick={refreshReport}>
                    <RefreshCw className={reportRefreshing ? 'motion-safe:animate-spin' : undefined} />
                    <span>{reportRefreshing ? 'Refreshing…' : 'Refresh report'}</span>
                  </Button>
                  {reportRefreshFailed && <p role="alert" className="w-full text-sm text-destructive">Couldn’t refresh the report. Try again.</p>}
                </div>}
                {reportView === null ? <>
                  <div className="grid gap-inset sm:grid-cols-2">{([{ view: 'sales', title: 'Sales report' }, { view: 'menu', title: 'Menu report' }] as const).map(({ view, title }) => <button key={view} type="button" onClick={() => setReportView(view)} className="flex items-center gap-2 rounded-[14pt] border-[0.75pt] border-border bg-white p-inset text-left shadow-[var(--shadow-card)] transition-shadow hover:shadow-md focus-visible:ring-[2.25pt] focus-visible:ring-ring/50">{view === 'menu' ? <ConciergeBell className="size-6 shrink-0 text-primary-ink" /> : <ChartNoAxesColumn className="size-6 shrink-0 text-primary-ink" />}<span className="flex h-9 min-w-0 flex-1 items-center gap-2 text-base font-semibold">{title}<ChevronRight className="size-4 shrink-0" /></span></button>)}</div>
                </> : <>
                {!validReportRange ? <Alert variant="destructive" className="mb-inset"><AlertDescription>Choose a date range of up to 366 days.</AlertDescription></Alert> : reportView === 'menu' ? <CardGroup><div className="mb-2 flex items-center gap-2 px-1"><Utensils className="size-4 text-primary-ink" /><span className="text-sm font-medium">Menu report</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{menuRows.length}</span></div><Card className="gap-0 overflow-hidden py-0"><CardContent className="px-0">{menuRows.length ? <Table><TableHeader><TableRow><TableHead className="first:pl-inset">Menu item</TableHead><TableHead className="text-right">Quantity sold</TableHead><TableHead className="text-right last:pr-inset">Gross sales</TableHead></TableRow></TableHeader><TableBody>{menuRows.map((item, index) => <TableRow key={item.id}><TableCell className="font-medium first:pl-inset" translate="no">{index + 1}. {item.name}</TableCell><TableCell className="text-right tabular-nums">{item.quantity}</TableCell><TableCell className="text-right tabular-nums last:pr-inset">{money(item.gross)}</TableCell></TableRow>)}</TableBody></Table> : <div className="p-inset text-center text-sm text-muted-foreground">No items sold in this date range.</div>}</CardContent></Card></CardGroup> : <>
                <Card className="mb-inset gap-inset rounded-[16pt] p-inset">
                  <CardContent className="space-y-inset px-0">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-[8pt] bg-primary-soft text-primary-ink"><Wallet className="size-4" /></span><p className="text-sm font-medium text-muted-foreground">Total sales</p></div><strong className="mt-2 block text-[24pt] font-bold tracking-tight tabular-nums text-foreground sm:text-[28pt]">{money(saleSum)}</strong></div><div className="flex items-center gap-2">{changePercent !== null && <Badge variant={changePercent >= 0 ? 'success' : 'danger'} className="tabular-nums">{changePercent >= 0 ? '↑' : '↓'} {Math.abs(changePercent).toFixed(1)}%</Badge>}<Button variant="outline" size="icon" className="size-11 rounded-full md:size-9" aria-label="Download sales report CSV" onClick={exportReport} disabled={!filteredSales.length}><Download /></Button></div></div>
                    <p className="mt-3 border-t-[0.75pt] border-border/70 pt-2.5 text-xs text-muted-foreground">{changePercent === null ? 'No sales in the previous period' : <>Compared with {priorFrom} – {priorTo}</>}</p>
                    <div className="grid gap-inset xl:grid-cols-2">
                      <SalesChart data={chartSales} title={reportDays === 1 ? 'Hourly sales' : 'Daily sales'} />
                      <CardGroup className="rounded-[14pt]"><div className="mb-2 flex items-center gap-2 px-1"><BarChart3 className="size-4 text-primary-ink" /><span className="text-sm font-medium">Key metrics</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{restaurantEnabled ? 6 : 4}</span></div><div className="grid grid-cols-2 gap-2">{[[String(filteredSales.length), 'Total bills'], [money(filteredSales.length ? Math.round(saleSum / filteredSales.length) : 0), 'Avg. basket size'], [money(discountSum), 'Discounts given'], [String(itemCount), 'Items sold'], ...(restaurantEnabled ? [[String(dineInGuests), 'Dine-in guests'], [dineInGuests ? money(Math.round(dineInTotal / dineInGuests)) : '—', 'Dine-in avg. per guest']] : [])].map(([value, label]) => <div key={label} className="rounded-[10pt] border-[0.75pt] border-border bg-white p-3 shadow-[var(--shadow-control)]"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-1.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl">{value}</p></div>)}</div></CardGroup>
                    </div>
                  </CardContent>
                </Card>
                <div className="mb-inset flex h-[calc(var(--radius-card)*2)] w-full items-center gap-3"><Input aria-label="Search sales" placeholder="Search items or sale number..." value={reportSearch} onChange={event => setReportSearch(event.target.value)} className="h-full min-w-0 flex-1 rounded-full border-0 bg-background px-4 shadow-sm" /><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button aria-label={`Filter payment: ${paymentFilter === 'all' ? 'All payments' : paymentLabel(paymentFilter)}`} className="h-full rounded-full px-4 shadow-sm">Filter<ChevronDown /></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-36 rounded-md bg-background p-1 shadow-md duration-200 ease-linear data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-2">{['all', ...paymentTypes].map(type => <DropdownMenu.Item key={type} onSelect={() => setPaymentFilter(type)} className="cursor-pointer rounded-md px-3 py-2 text-sm text-primary-ink outline-none focus:bg-accent" aria-label={`Show ${type === 'all' ? 'all payments' : paymentLabel(type)}`}><span translate={type.startsWith('manual:') ? 'no' : undefined}>{type === 'all' ? 'All payments' : paymentLabel(type)}</span>{paymentFilter === type ? ' ✓' : ''}</DropdownMenu.Item>)}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div>
                {matchingSales.length ? <CardGroup><div className="mb-2 flex items-center gap-2 px-1"><ReceiptText className="size-4 text-primary-ink" /><span className="text-sm font-medium">Sales</span><span className="rounded-full border-[0.75pt] border-border bg-white px-2 py-0.5 text-xs font-semibold tabular-nums">{matchingSales.length}</span></div><Card className="gap-0 overflow-hidden py-0"><CardContent className="px-0"><Table><TableHeader><TableRow><TableHead className="first:pl-inset">Date</TableHead><TableHead>Items</TableHead><TableHead>Total</TableHead><TableHead className="text-right last:pr-inset" aria-sort={paymentSort === null ? 'none' : paymentSort === 'asc' ? 'ascending' : 'descending'}><button type="button" className="inline-flex items-center gap-2" onClick={() => setPaymentSort(current => current === 'asc' ? 'desc' : 'asc')}>Payment<ArrowUpDown className="size-3.5" /></button></TableHead></TableRow></TableHeader><TableBody>{sortedSales.map(sale => <Fragment key={sale.id}>
                  <TableRow hideSeparator={sale.items.length > 1 && renderedSaleId === sale.id}>
                    <TableCell className="first:pl-inset">{new Date(sale.date).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}{sale.editedAt && <Badge className="ml-2" variant={sale.voidedAt ? 'danger' : 'warning'}>{sale.voidedAt ? 'Voided' : 'Edited'}</Badge>}</TableCell>
                    <TableCell translate="no">
                      {sale.items.length > 1 ? <button type="button" className="inline-flex items-center gap-2 text-left hover:text-primary-ink" aria-label={`${expandedSaleId === sale.id ? 'Hide' : 'Show'} items for sale ${sale.id}`} aria-expanded={expandedSaleId === sale.id} onClick={() => toggleSaleDetails(sale.id)}>{sale.items.map(item => `${item.quantity} × ${item.name}${item.addons?.length ? ` (${item.addons.map(addon => addon.name).join(', ')})` : ''}`).join(', ')}<ChevronDown className={`size-4 shrink-0 transition-transform duration-250 ease-in-out ${expandedSaleId === sale.id ? 'rotate-180' : ''}`} /></button> : sale.items.map(item => `${item.quantity} × ${item.name}${item.addons?.length ? ` (${item.addons.map(addon => addon.name).join(', ')})` : ''}`).join(', ')}
                    </TableCell>
                    <TableCell className="tabular-nums"><span className={sale.voidedAt ? 'text-muted-foreground line-through' : undefined}>{money(sale.total)}</span></TableCell>
                    <TableCell className="text-right last:pr-inset"><div className="inline-flex items-center gap-2"><Badge variant="neutral"><span translate={sale.payment.startsWith('manual:') ? 'no' : undefined}>{paymentLabel(sale.payment)}</span></Badge>{ownerAccess && !sale.voidedAt && <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`Edit sale #${sale.id}`} onClick={() => setSaleEdit({ sale, payment: sale.payment, voidSale: false })}><SquarePen /></Button>}</div></TableCell>
                  </TableRow>
                  {sale.items.length > 1 && renderedSaleId === sale.id && <>
                    {sale.items.map((item, index) => {
                      const rowPadding = `px-4 ${index === 0 ? 'pt-3' : 'pt-1'} ${index === sale.items.length - 1 && !sale.discount ? 'pb-3' : 'pb-1'}`
                      return <TableRow key={`${item.id}-${index}`} aria-hidden={expandedSaleId !== sale.id} className="bg-muted/30 hover:bg-muted/30" hideSeparator={index < sale.items.length - 1 || !!sale.discount}><TableCell className="h-0 p-0" /><TableCell className="h-0 p-0" translate="no"><AnimatedSize open={expandedSaleId === sale.id}><div className={rowPadding}>{item.quantity} × {item.name}{item.addons?.length ? ` (${item.addons.map(addon => addon.name).join(', ')})` : ''}</div></AnimatedSize></TableCell><TableCell className="h-0 p-0"><AnimatedSize open={expandedSaleId === sale.id}><div className={rowPadding}>{money(item.price * item.quantity)}</div></AnimatedSize></TableCell><TableCell className="h-0 p-0" /></TableRow>
                    })}
                    {!!sale.discount && <TableRow aria-hidden={expandedSaleId !== sale.id} className="bg-muted/30 hover:bg-muted/30"><TableCell className="h-0 p-0" /><TableCell className="h-0 p-0"><AnimatedSize open={expandedSaleId === sale.id}><div className="px-4 pt-1 pb-3">Discount</div></AnimatedSize></TableCell><TableCell className="h-0 p-0"><AnimatedSize open={expandedSaleId === sale.id}><div className="px-4 pt-1 pb-3">−{money(sale.discount)}</div></AnimatedSize></TableCell><TableCell className="h-0 p-0" /></TableRow>}
                  </>}
                </Fragment>)}</TableBody></Table></CardContent></Card></CardGroup> : <Card className="min-h-56 items-center justify-center"><CardContent className="text-center"><span className="mx-auto mb-4 grid size-12 place-items-center rounded-lg bg-primary-soft text-primary-ink"><ChartNoAxesColumn className="size-5" /></span><h2 className="font-semibold">{sales.length ? 'No matching sales' : 'No sales yet'}</h2></CardContent></Card>}
                </>}
                </>}
              </>}
              {tab === 'settings' && <div className="settings-page mx-auto grid max-w-[540pt] gap-6">
                {billingPanel === 'settings' && <div className="flex min-h-[calc(var(--radius-card)*2)] items-center">
                  <PageHeading title="Settings" subtitle="Store account, payment methods, and language" />
                </div>}
              {!registerMode && billing?.enabled && billingPanel === 'plans' && <PlanPicker request={api} onBack={() => setBillingPanel('settings')} />}
              {!registerMode && billing?.enabled && (billingPanel === 'success' || billingPanel === 'confirming' || billingPanel === 'cancelled') && <BillingResult kind={billingPanel} onPos={() => { setBillingPanel('settings'); selectTab('pos') }} onBilling={() => setBillingPanel('settings')} onPlans={() => setBillingPanel('plans')} />}
              {billingPanel === 'settings' && registerMode && <Card className="gap-inset p-inset">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 px-0">
                  <h2 className="font-semibold">Device access</h2>
                  <div className="flex flex-wrap gap-2">
                    {ownerAccess && ownerProfileId && <Button type="button" variant="outline" onClick={() => selectProfile(ownerProfileId)}>Owner settings</Button>}
                    <Button type="button" variant="outline" className="border-destructive text-destructive hover:bg-destructive hover:text-white" disabled={busy} onClick={lockDevice}><LogOut /> Lock device</Button>
                  </div>
                </CardContent>
              </Card>}
              {billingPanel === 'settings' && !registerMode && <>
                <ShopManagement request={api} branchId={branchId} initialCode={pairingCode} />
                <div className="grid gap-6">
                  <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Account</p>
                  {settingsLoaded && settingsEmail && emailVerified === false && <Card className="gap-3 p-inset">
                    <CardHeader className="px-0"><CardTitle className="text-primary-ink">Email verification</CardTitle></CardHeader>
                    <CardContent className="space-y-3 px-0">
                      <p className="text-sm text-foreground">Your email is not verified yet. You can keep using OPOS. Verify it so we know this inbox is yours.</p>
                      <Button type="button" className="min-h-[44pt] px-[12pt]" disabled={busy} onClick={resendVerification}>Resend verification email</Button>
                    </CardContent>
                  </Card>}
                  <Card className="gap-inset p-inset">
                    <CardHeader className="px-0"><CardTitle>Email</CardTitle></CardHeader>
                    <CardContent className="px-0">
                      <form onSubmit={saveEmail} className="max-w-[420pt] space-y-3">
                        <div className="space-y-2">
                          <Label htmlFor="settings-email" className="sr-only">Email</Label>
                          <div className={`flex items-center gap-2 ${editingEmail ? 'flex-wrap min-[420px]:flex-nowrap' : ''}`}>
                            <Input id="settings-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} value={settingsLoaded ? settingsEmail : ''} placeholder={settingsLoaded ? 'Not set' : 'Loading…'} readOnly={!editingEmail} required={editingEmail} onChange={event => setSettingsEmail(event.target.value)} className={`min-w-0 flex-1 ${editingEmail ? 'basis-full min-[420px]:basis-auto' : 'text-muted-foreground'}`} />
                            {editingEmail && <Button type="button" variant="outline" className="ml-auto px-3 text-destructive min-[420px]:ml-0" disabled={busy} onClick={() => { setSettingsEmail(emailBeforeEdit.current); setEditingEmail(false); setEmailPassword('') }}>Cancel</Button>}
                            <Button type="submit" className="w-16 px-2" disabled={busy || !settingsLoaded}>{editingEmail ? 'Save' : 'Edit'}</Button>
                          </div>
                        </div>
                        {editingEmail && <div className="space-y-2"><Label htmlFor="email-current-password">Current password</Label><Input id="email-current-password" type="password" autoComplete="current-password" value={emailPassword} onChange={event => setEmailPassword(event.target.value)} required maxLength={1024} /></div>}
                        {settingsLoaded && settingsEmail && emailVerified && <p className="text-sm text-primary-ink">Email verified</p>}
                      </form>
                    </CardContent>
                  </Card>
                  <Card className="gap-inset p-inset">
                    <CardHeader className="px-0"><CardTitle>Password</CardTitle></CardHeader>
                    <CardContent className="px-0">
                      <form onSubmit={changePassword} className="max-w-[420pt] space-y-3">
                        <div className="space-y-2"><Label htmlFor="current-password">Current password</Label><Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required /></div>
                        <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={12} required /></div>
                        <div className="space-y-2"><Label htmlFor="confirm-password">Confirm new password</Label><Input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required /></div>
                        <Button type="submit" disabled={busy}>Change password</Button>
                      </form>
                    </CardContent>
                  </Card>
                  <Card className="gap-inset p-inset">
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 px-0">
                      <h2 className="font-semibold">Sign out</h2>
                      <Button type="button" variant="outline" className="border-[var(--status-danger-bg)] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]" onClick={logout}><LogOut /> Sign out</Button>
                    </CardContent>
                  </Card>
                  <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Payments</p>
                  {billing?.enabled && <BillingCard billing={billing} request={api} onPlans={() => setBillingPanel('plans')} />}
                  <Card className="gap-inset p-inset">
                    <CardHeader className="px-0"><CardTitle>PromptPay</CardTitle></CardHeader>
                    <CardContent className="space-y-3 px-0">
                      <Label htmlFor="promptpay-enabled" className="inline-flex min-h-11 items-center gap-2"><input id="promptpay-enabled" type="checkbox" className="size-4 accent-primary" checked={promptpayEnabled} disabled={busy || !settingsLoaded} onChange={event => togglePromptpay(event.target.checked)} />Use PromptPay</Label>
                      {promptpayEnabled && <form onSubmit={savePromptpay} className="max-w-[420pt] space-y-2"><Label htmlFor="promptpay-id">Phone or national ID</Label><div className="flex items-center gap-2"><Input id="promptpay-id" inputMode="numeric" value={settingsLoaded ? promptpayId : ''} readOnly={!editingPromptpay} className={`min-w-0 flex-1 ${!editingPromptpay ? 'text-muted-foreground' : ''}`} onChange={event => setPromptpayId(event.target.value)} pattern="(0[0-9]{9}|[0-9]{13})?" placeholder={!settingsLoaded ? 'Loading…' : editingPromptpay ? '10-digit phone or 13-digit ID' : 'Not set'} /><div className="flex shrink-0 items-center"><div aria-hidden={!editingPromptpay} className={`overflow-hidden transition-[width,opacity] duration-300 ease-in-out motion-reduce:transition-none ${editingPromptpay ? 'w-20 opacity-100' : 'w-0 opacity-0'}`}><div className="pr-2"><Button type="button" variant="outline" className="w-full px-2 text-destructive hover:bg-destructive hover:text-white" disabled={busy || !editingPromptpay} tabIndex={editingPromptpay ? 0 : -1} onClick={() => { setPromptpayId(promptpayBeforeEdit.current); setEditingPromptpay(false) }}>Cancel</Button></div></div><Button type="submit" className="w-16 px-2" disabled={busy || !settingsLoaded}>{editingPromptpay ? 'Save' : 'Edit'}</Button></div></div></form>}
                    </CardContent>
                  </Card>
                  {!promptpayEnabled && settingsLoaded && <Card className="gap-inset p-inset">
                    <CardHeader className="px-0"><CardTitle>Other payment methods</CardTitle></CardHeader>
                    <CardContent className="px-0">
                      <form onSubmit={saveManualPayments} className="max-w-[420pt] space-y-3">
                        <p className="text-sm text-muted-foreground">Cash is always available. Add choices such as Scan or EDC.</p>
                        {manualPaymentDraft.map((name, index) => <div key={index} className="flex items-center gap-2"><Input aria-label={`Payment method ${index + 1}`} value={name} maxLength={30} required onChange={event => setManualPaymentDraft(current => current.map((entry, i) => i === index ? event.target.value : entry))} /><Button type="button" variant="ghost" size="icon" className="shrink-0 text-destructive" aria-label={`Remove payment method ${index + 1}`} onClick={() => setManualPaymentDraft(current => current.filter((_, i) => i !== index))}><X /></Button></div>)}
                        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={manualPaymentDraft.length >= 8 || busy} onClick={() => setManualPaymentDraft(current => [...current, ''])}><Plus /> Add method</Button><Button type="submit" disabled={busy}>Save methods</Button></div>
                      </form>
                    </CardContent>
                  </Card>}
                  <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Preferences</p>
                  <Card className="gap-inset p-inset">
                    <CardHeader className="px-0"><CardTitle>Restaurant</CardTitle></CardHeader>
                    <CardContent className="px-0">
                      <Label htmlFor="dine-in-enabled" className="inline-flex min-h-11 items-center gap-2"><input id="dine-in-enabled" type="checkbox" className="size-4 accent-primary" checked={restaurantEnabled} disabled={busy} onChange={event => toggleRestaurant(event.target.checked)} />Restaurant with dine-in tables</Label>
                    </CardContent>
                  </Card>
                  <Card className="gap-inset p-inset">
                    <CardHeader className="px-0"><CardTitle>Language</CardTitle></CardHeader>
                    <CardContent className="px-0">
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger asChild><Button type="button" variant="outline" aria-label={language === 'th' ? 'ภาษา: ไทย' : 'Language: English'} className="h-10 w-36 justify-between rounded-[9pt] text-foreground">{language === 'th' ? 'ไทย' : 'English'}<ChevronDown /></Button></DropdownMenu.Trigger>
                        <DropdownMenu.Portal><DropdownMenu.Content align="start" sideOffset={5} className="z-70 min-w-36 rounded-md bg-background p-1 shadow-lg">
                          <DropdownMenu.Item onSelect={() => setLanguage('en')} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-accent">English</DropdownMenu.Item>
                          <DropdownMenu.Item onSelect={() => setLanguage('th')} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-accent">ไทย</DropdownMenu.Item>
                        </DropdownMenu.Content></DropdownMenu.Portal>
                      </DropdownMenu.Root>
                    </CardContent>
                  </Card>
                </div>
              </>}
              </div>}
              </>}
            </section>
            {tab === 'pos' && !billingLocked && mobileCartOpen && <button type="button" aria-label="Close basket" className="fixed inset-0 z-30 bg-black/25 md:hidden" onClick={() => setMobileCartOpen(false)} />}
            {tab === 'pos' && !billingLocked && <Card id="checkout-basket" aria-label="Basket" className={`fixed inset-x-inset bottom-[calc(152px+env(safe-area-inset-bottom))] z-40 max-h-[calc(100dvh-232px-env(safe-area-inset-bottom))] origin-bottom gap-0 overflow-y-auto rounded-[16pt] border-[0.75pt] border-border bg-white py-0 shadow-[var(--shadow-card)] transition-[transform,scale,opacity,visibility] duration-250 ease-in-out motion-reduce:transition-none md:pointer-events-auto md:visible md:static md:z-auto md:h-fit md:max-h-none md:scale-y-100 md:overflow-hidden md:opacity-100 md:shadow-[var(--shadow-card)] md:transition-none lg:sticky lg:top-inset ${mobileCartOpen ? 'visible scale-y-100 opacity-100' : 'pointer-events-none invisible scale-y-0 opacity-0'}`}>
              <div aria-hidden="true" className="mx-auto mt-2 mb-1 h-1 w-9 rounded-full bg-[#d0d5dd] md:hidden" />
              <CardHeader className="mx-inset flex flex-row items-center justify-between border-b-[0.75pt] border-border px-0 py-inset"><CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground"><ShoppingCart className="size-4 text-primary-ink" /><span>Basket</span>{cart.length > 0 && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-ink">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>}</CardTitle><Button variant="ghost" size="sm" className="h-9 text-muted-foreground hover:text-destructive" onClick={() => { clearedBasket.current = { cart: structuredClone(cart), selectedPromotionId }; setCart([]); setSelectedPromotionId(null); setNotice({ text: 'Basket cleared', error: false, action: 'undo-clear' }) }} disabled={!cart.length}>Clear basket</Button></CardHeader>
              <AnimatedSize><CardContent className={cart.length ? "max-h-[38vh] min-h-40 space-y-1 overflow-y-auto" : "flex min-h-40 flex-col items-center justify-center"}>{cart.length ? cart.map(item => { const product = products.find(p => p.id === item.id); if (!product) return null; const img = product.image || productImages[product.name.trim().toLowerCase()]; const unit = product.price + item.addons.reduce((total, index) => total + (product.addons[index]?.price || 0), 0); const addons = item.addons.map(index => product.addons[index]?.name).filter(Boolean); return <div key={cartKey(item)} className="flex items-center justify-between gap-3 border-b-[0.75pt] border-border py-3"><div className="flex min-w-0 items-center gap-3">{img ? <img src={img} alt={product.name} className="size-10 shrink-0 rounded-lg border-[0.75pt] border-border object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-ink"><Package className="size-5" /></span>}<div className="min-w-0"><p className="truncate text-sm font-semibold" translate="no">{product.name}</p>{addons.length > 0 && <p className="text-xs text-muted-foreground">{addons.join(', ')}</p>}<p className="text-xs tabular-nums text-muted-foreground">{item.quantity > 1 ? `${money(unit)} × ${item.quantity} = ${money(unit * item.quantity)}` : money(unit)}</p></div></div><div className="flex items-center gap-1"><button type="button" className="size-11 -m-1.5 inline-flex items-center justify-center rounded-full focus-visible:ring-[2.25pt] focus-visible:ring-ring/50" aria-label={item.quantity === 1 ? `Remove ${product.name}` : `Remove one ${product.name}`} onClick={() => changeQuantity(cartKey(item), -1)}><span className="grid size-8 place-items-center rounded-full border-[0.75pt] border-border bg-white text-foreground shadow-[var(--shadow-control)] hover:bg-surface-subtle active:scale-95">{item.quantity === 1 ? <Trash2 className="size-3.5 text-destructive" /> : <Minus className="size-3.5" />}</span></button><span className="w-6 text-center text-sm font-semibold tabular-nums">{item.quantity}</span><button type="button" className="size-11 -m-1.5 inline-flex items-center justify-center rounded-full focus-visible:ring-[2.25pt] focus-visible:ring-ring/50" aria-label={`Add one ${product.name}`} onClick={() => changeQuantity(cartKey(item), 1)}><span className="grid size-8 place-items-center rounded-full border-[0.75pt] border-border bg-white text-foreground shadow-[var(--shadow-control)] hover:bg-surface-subtle active:scale-95"><Plus className="size-3.5" /></span></button></div></div> }) : <div className="flex flex-col items-center justify-center text-center"><span className="mb-3 grid size-12 place-items-center rounded-lg bg-surface-tinted text-muted-foreground"><ShoppingCart className="size-5" /></span><p className="text-sm font-medium">No items added yet</p><p className="mt-1 text-xs text-muted-foreground">Select a product to start this sale.</p></div>}</CardContent></AnimatedSize>
              <AnimatedSize><CardFooter className="flex-col gap-3 py-inset"><div className="flex w-full items-center gap-3 border-t-[0.75pt] border-border/80 pt-3"><Label className="shrink-0">Promotion</Label><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button variant="outline" disabled={!cart.length || !visiblePromotions.length} className="h-10 min-w-0 flex-1 justify-between rounded-[9pt] text-foreground"><span className="truncate">{selectedPromotion ? `${selectedPromotion.name} · −${money(discountAmount)}` : 'No promotion'}</span><ChevronDown className="shrink-0" /></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={5} className="z-70 w-[min(250pt,calc(100vw-48pt))] rounded-md bg-background p-1 shadow-lg"><DropdownMenu.Item onSelect={() => setSelectedPromotionId(null)} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-accent">No promotion</DropdownMenu.Item>{visiblePromotions.map(promotion => { const available = availablePromotions.includes(promotion); const addon = effectsOf(promotion).find(effect => effect.type === 'free_addon'); return <DropdownMenu.Item key={promotion.id} disabled={!available} onSelect={() => setSelectedPromotionId(promotion.id)} className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-accent data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground"><span className="block">{promotion.name} · {effectsOf(promotion).map(effectLabel).join(' + ')}</span>{promotion.usageLimit != null && <span className="block text-xs">{Math.max(0, promotion.usageLimit - (promotion.usedCount || 0))} <span>remaining</span></span>}{!available && <span className="block text-xs">{promotion.usageLimit != null && (promotion.usedCount || 0) >= promotion.usageLimit ? 'No uses remaining' : effectsOf(promotion).some(effect => effect.type === 'buy_two_get_one') ? 'Add at least 3 eligible items to use' : addon ? `Add ${addon.addonName} to an eligible product to use` : 'Add an eligible product to use'}</span>}</DropdownMenu.Item> })}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div><div className="flex w-full items-center justify-between text-sm text-muted-foreground"><span>Subtotal</span><span className="tabular-nums">{money(subtotal)}</span></div>{selectedPromotion && <div className="flex w-full items-center justify-between text-sm text-primary-ink"><span>{selectedPromotion.name}</span><span className="tabular-nums">−{money(discountAmount)}</span></div>}<div className="hidden w-full items-center justify-between md:flex"><span className="text-sm font-medium text-muted-foreground">Total</span><strong className="text-[18pt] font-bold tracking-tight tabular-nums">{money(cartTotal)}</strong></div><div className="flex w-full gap-3">{activeTableId !== null && <Button className="min-w-0 flex-1" variant="outline" size="lg" disabled={busy || !tableOrderChanged} onClick={saveCurrentTable}>Update order</Button>}<Button className="hidden h-11 min-w-0 flex-1 rounded-[10pt] font-semibold shadow-xs hover:bg-primary-ink active:scale-[0.98] md:inline-flex disabled:bg-[#e7ebf2] disabled:text-[#8c99ab] disabled:opacity-100" size="lg" disabled={!cart.length || busy} onClick={prepareCheckout}>Checkout</Button></div></CardFooter></AnimatedSize>
            </Card>}
          </div>
        </div>
      </SidebarInset>
      {tab === 'pos' && !billingLocked && <div aria-label="Mobile checkout"
        onPointerDown={event => {
          if (event.button !== 0 || (event.target as HTMLElement).closest('[data-slot="button"]')) return
          checkoutDragStart.current = { x: event.clientX, y: event.clientY, moved: false }
          setCheckoutDrag({ x: 0, y: 0, active: true })
          const captureTarget = (event.target as HTMLElement).closest('button') || event.currentTarget
          captureTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          if (!checkoutDrag.active) return
          const x = event.clientX - checkoutDragStart.current.x
          const y = event.clientY - checkoutDragStart.current.y
          if (Math.hypot(x, y) > 5) checkoutDragStart.current.moved = true
          setCheckoutDrag({ x: 12 * Math.tanh(x / 50), y: 8 * Math.tanh(y / 50), active: true })
        }}
        onPointerUp={finishCheckoutDrag}
        onPointerCancel={finishCheckoutDrag}
        onLostPointerCapture={finishCheckoutDrag}
        style={{ transform: `translate(${checkoutDrag.x}px, ${checkoutDrag.y}px)` }}
        className={`fixed inset-x-inset bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex h-16 touch-none select-none items-center gap-3 rounded-2xl border border-border bg-background px-3 shadow-lg motion-reduce:transition-none md:hidden ${checkoutDrag.active ? '' : 'transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]'}`}>
        <button type="button" aria-label={mobileCartOpen ? 'Close basket' : 'Open basket'} aria-expanded={mobileCartOpen} aria-controls="checkout-basket" onClick={event => {
          if (checkoutDragStart.current.moved && event.detail !== 0) { checkoutDragStart.current.moved = false; return }
          setMobileCartOpen(open => !open)
        }} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-ink">
            <ShoppingCart className="size-5" />
            {cart.length > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-primary px-1 text-center text-xs font-semibold tabular-nums text-primary-foreground">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>}
          </span>
          <span className="min-w-0"><span className="block text-xs text-muted-foreground">Total</span><strong className="block truncate text-base tabular-nums">{money(cartTotal)}</strong></span>
          <ChevronDown className={`ml-auto size-4 shrink-0 text-muted-foreground transition-transform ${mobileCartOpen ? '' : 'rotate-180'}`} />
        </button>
        <Button disabled={!cart.length || busy} onClick={prepareCheckout}>Checkout</Button>
      </div>}
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 flex border-t-[0.75pt] border-border bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-8 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-[14px] bg-primary-soft transition-[left] duration-250 ease-in-out motion-reduce:transition-none"
          style={{
            left: `calc(8px + (100% - 16px) * ${(mobileActiveIndex + 0.5) / (mobileNavigationItems.length + 1)})`,
            width: `min(48px, calc((100% - 16px) / ${mobileNavigationItems.length + 1} - 16px))`,
          }}
        />
        {mobileNavigationItems.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" aria-label={label} aria-current={tab === key ? 'page' : undefined} onClick={() => selectTab(key)} className={`relative flex h-16 min-w-0 flex-1 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-primary ${tab === key ? 'text-primary-ink' : 'text-muted-foreground hover:text-primary-ink'}`}>
            <Icon className="size-5 shrink-0" aria-hidden="true" />
          </button>
        ))}
        <SidebarTrigger aria-label="More navigation" aria-current={mobileNavigationIndex < 0 ? 'page' : undefined} className={`relative h-16 min-w-0 flex-1 rounded-lg p-0 hover:bg-transparent [&_svg]:!size-5 ${mobileNavigationIndex < 0 ? 'text-primary-ink' : 'text-muted-foreground'}`}>
          <Ellipsis className="shrink-0" aria-hidden="true" />
        </SidebarTrigger>
      </nav>

      <Dialog open={saleEdit !== null} onOpenChange={open => { if (!open && !busy) setSaleEdit(null) }}>
        {saleEdit && <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit sale #{saleEdit.sale.id}</DialogTitle>
            <DialogDescription>{money(saleEdit.sale.total)} · {new Date(saleEdit.sale.date).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={saveSaleEdit}>
            <div className="space-y-2">
              <Label htmlFor="sale-edit-payment">Payment method</Label>
              <Select id="sale-edit-payment" disabled={saleEdit.voidSale || busy} value={saleEdit.payment} onChange={event => setSaleEdit({ ...saleEdit, payment: event.target.value })}>
                {Array.from(new Set([saleEdit.sale.payment, 'cash', 'promptpay', ...manualPayments.map(name => `manual:${name}`)])).map(method => <option key={method} value={method}>{paymentLabel(method)}</option>)}
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" disabled={busy} checked={saleEdit.voidSale} onChange={event => setSaleEdit({ ...saleEdit, voidSale: event.target.checked })} />
              Void this sale
            </label>
            {saleEdit.voidSale && <p className="text-sm text-muted-foreground">Voiding removes this sale from totals. Stock and payments must be reconciled separately.</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setSaleEdit(null)}>Cancel</Button>
              <Button variant={saleEdit.voidSale ? 'destructive' : 'default'} disabled={busy || (!saleEdit.voidSale && saleEdit.payment === saleEdit.sale.payment)}>{saleEdit.voidSale ? 'Void sale' : 'Save changes'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>}
      </Dialog>
      <Dialog open={!!selectingProduct} onOpenChange={open => { if (!open) setSelectingProduct(null) }}>
        <DialogContent><DialogHeader><DialogTitle>{selectingProduct?.name}</DialogTitle><DialogDescription>Choose any add-ons for this item.</DialogDescription></DialogHeader>
          <div className="space-y-2">{selectingProduct?.addons.map((addon, index) => <label key={index} className="flex cursor-pointer items-center justify-between rounded-lg border-[0.75pt] border-input p-3"><span className="flex items-center gap-3"><input type="checkbox" checked={selectedAddons.includes(index)} onChange={() => setSelectedAddons(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index])} />{addon.name}</span><span>{money(addon.price)}</span></label>)}</div>
          <DialogFooter><Button onClick={() => { if (selectingProduct) addToCart(selectingProduct, selectedAddons); setSelectingProduct(null) }}>{`Add to basket · ${money((selectingProduct?.price || 0) + selectedAddons.reduce((sum, index) => sum + (selectingProduct?.addons[index]?.price || 0), 0))}`}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={productDialog} onOpenChange={open => { if (open || !confirmLeaveProduct) setProductDialog(open) }}>
        <DialogContent ref={fitProductEditorToViewport} showCloseButton={false} aria-describedby={undefined} className="product-editor-dialog grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 shadow-xl sm:max-w-[330pt]">
          <DialogHeader className="flex-row items-center justify-between py-2 pr-2 pl-inset text-left">
            <DialogTitle className="text-xl">{editingId ? 'Edit product' : 'Add product'}</DialogTitle>
            <DialogClose asChild><Button type="button" variant="ghost" size="icon" aria-label="Close" className="size-11 shrink-0 text-primary-ink"><X /></Button></DialogClose>
          </DialogHeader>
          <form onSubmit={saveProduct} className="min-h-0 min-w-0 space-y-5 overflow-y-auto overscroll-contain px-inset pt-1 pb-inset">
            <div className="space-y-2">
              <Label htmlFor="product-name" className="gap-1">Product name</Label>
              <Input className="h-10" id="product-name" value={form.name} aria-invalid={productError === duplicateProductMessage || undefined} aria-describedby={productError === duplicateProductMessage ? 'product-name-error' : undefined} onChange={event => { setForm({ ...form, name: event.target.value }); if (productError === duplicateProductMessage) setProductError('') }} required maxLength={120} />
              {productError === duplicateProductMessage && <p id="product-name-error" role="alert" className="text-sm text-destructive">{productError}</p>}
            </div>
            <div className="space-y-2"><Label htmlFor="product-category">Category <span className="text-muted-foreground">(optional)</span></Label><Input className="h-10" id="product-category" placeholder="e.g. Drinks" value={form.category} maxLength={60} onChange={event => setForm({ ...form, category: event.target.value })} />{suggestedCategories.length > 0 && <div className="space-y-2"><p className="text-xs text-muted-foreground">Existing categories</p><div className="flex flex-wrap gap-2">{suggestedCategories.map(category => <Button key={category} type="button" size="sm" variant="outline" className="max-w-full" onClick={() => setForm(current => ({ ...current, category }))}><span className="truncate" translate="no">{category}</span></Button>)}</div></div>}</div>
            <div className="space-y-2"><Label htmlFor="product-price" className="gap-1">Price</Label><Input className="h-10" id="product-price" type="number" min="0" step="0.01" value={form.price} onChange={event => setForm({ ...form, price: event.target.value })} required /></div>
            <div className="space-y-2"><Label htmlFor="product-priority">Priority <span className="text-muted-foreground">(optional)</span></Label><Select id="product-priority" className="h-10 border border-input shadow-none" value={form.priority} onChange={event => setForm({ ...form, priority: event.target.value as Priority })}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></Select></div>
            <RecipeEditor stock={stock} recipe={form.recipe} onChange={recipe => setForm(current => ({ ...current, recipe }))} />
            <div className="space-y-3"><div className="flex items-center justify-between"><Label>Add-ons <span className="text-muted-foreground">(optional)</span></Label>{!!addonStock.length && <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, addons: [...form.addons, { name: '', price: '', recipe: [] }] })} disabled={form.addons.length >= 20} aria-label="Add add-on"><Plus />Add</Button>}</div>
              {!addonStock.length && <p className="text-sm text-muted-foreground">Add-ons use stock items in the Add-on category.</p>}
              {!addonStock.length && <Button type="button" variant="outline" size="sm" onClick={goToStock}>Go to Stock</Button>}
              {form.addons.map((addon, index) => <StockAddonEditor key={index} addon={addon} stock={addonStock} index={index}
                onChange={updated => setForm(current => ({ ...current, addons: current.addons.map((value, i) => i === index ? updated : value) }))}
                onRemove={() => setForm(current => ({ ...current, addons: current.addons.filter((_, i) => i !== index) }))}
              />)}
            </div>
            <div className="space-y-2 pt-1.5">
              <div className="flex items-center justify-between"><Label htmlFor="product-image">Picture <span className="text-muted-foreground">(optional)</span></Label>{form.image && <button type="button" className="text-xs leading-none font-medium text-destructive hover:underline" onClick={() => setForm({ ...form, image: '', imageName: '' })}>Remove</button>}</div>
              <div className="flex items-center gap-2">
                {form.image ? <img src={form.image} alt="Preview" className="size-10 shrink-0 rounded-lg border-[0.75pt] border-border object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary-ink"><Package className="size-5" /></span>}
                <label htmlFor="product-image" className="flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 rounded-md border-[0.75pt] border-input bg-transparent p-[4pt] pl-3 text-sm shadow-xs has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[2.25pt] has-[:focus-visible]:ring-ring/50">
                  <input id="product-image" type="file" accept="image/*" className="sr-only" onChange={event => { selectImage(event.target.files?.[0]); event.target.value = '' }} />
                  <span className="truncate text-muted-foreground">{form.imageName || 'No file chosen'}</span>
                  <span className="flex h-full shrink-0 items-center justify-center rounded-[4pt] bg-secondary px-3 text-sm font-medium text-primary-ink">Choose File</span>
                </label>
              </div>
            </div>
            {productError && productError !== duplicateProductMessage && <p role="alert" className="text-sm text-destructive">{productError}</p>}
            <DialogFooter className="pt-1"><Button size="lg" type="submit" disabled={busy}>{editingId ? 'Save changes' : 'Add product'}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmLeaveProduct} onOpenChange={open => { if (!open) setConfirmLeaveProduct(false) }}>
        <AlertDialogContent aria-describedby={undefined} className="gap-inset shadow-xl sm:max-w-[330pt]">
          <AlertDialogHeader className="gap-2 text-left sm:place-items-start">
            <AlertDialogTitle className="text-xl">Discard unsaved changes?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-1">
            <AlertDialogCancel size="lg">Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" size="lg" onClick={leaveProductForStock}>Discard</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deletingId !== null} onOpenChange={open => { if (!open) setDeletingId(null) }}>
        <AlertDialogContent aria-describedby={undefined} className="gap-inset shadow-xl sm:max-w-[330pt]">
          <AlertDialogHeader className="gap-2 text-left sm:place-items-start">
            <AlertDialogTitle className="text-xl">Remove product?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-1">
            <AlertDialogCancel size="lg">Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" size="lg" onClick={deleteProduct}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deletingPromotionId !== null} onOpenChange={open => { if (!open) setDeletingPromotionId(null) }}>
        <AlertDialogContent aria-describedby={undefined} className="gap-inset shadow-xl sm:max-w-[330pt]"><AlertDialogHeader className="gap-2 text-left sm:place-items-start"><AlertDialogTitle className="text-xl">Remove promotion?</AlertDialogTitle></AlertDialogHeader><AlertDialogFooter className="pt-1"><AlertDialogCancel size="lg">Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" size="lg" onClick={deletePromotion}>Remove</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>

      <Dialog open={checkout} onOpenChange={setCheckout}>
        <DialogContent className="max-h-[calc(100dvh-32px)] gap-inset overflow-y-auto shadow-xl sm:max-w-[330pt]">
          <DialogHeader className="pr-8"><DialogTitle className="text-xl">Checkout</DialogTitle><DialogDescription className="sr-only">Total: {money(cartTotal)}</DialogDescription></DialogHeader>
          <div className="rounded-[12pt] border-[0.75pt] border-border bg-surface-tinted px-4 py-3 text-center"><p className="text-xs font-medium text-muted-foreground">Total</p><p className="mt-0.5 text-[22.5pt] font-bold tracking-tight tabular-nums text-foreground">{money(cartTotal)}</p></div>
          <RadioGroup value={payment} onValueChange={value => setPayment(value as Payment)} className={`grid gap-2 ${(promptpayEnabled ? 2 : 1 + manualPayments.length) === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {(promptpayEnabled ? ['cash', 'promptpay'] : ['cash', ...manualPayments.map(name => `manual:${name}`)]).map(method => <Label key={method} htmlFor={`payment-${method}`} className="flex min-h-11 items-center justify-center gap-2 rounded-[10pt] border-[0.75pt] border-border bg-white px-3 py-2.5 text-sm font-medium shadow-[var(--shadow-control)] transition-colors hover:bg-surface-subtle has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft/60 has-[[data-state=checked]]:text-primary-ink"><RadioGroupItem value={method} id={`payment-${method}`} disabled={method === 'promptpay' && (cartTotal === 0 || !promptpayConfigured)} /><span translate={method.startsWith('manual:') ? 'no' : undefined}>{paymentLabel(method)}</span></Label>)}
          </RadioGroup>
          <AnimatedSize>{payment === 'cash' ? <div className="space-y-3">
            <div className="flex items-center justify-between"><Label htmlFor="received">Amount received</Label><Button variant="ghost" size="sm" className="h-11 text-muted-foreground" disabled={!received || busy} onClick={() => setReceived('')}>Clear</Button></div>
            <Input className="h-18 rounded-[12pt] border-[0.75pt] border-border bg-surface-tinted px-4 text-right text-[27pt] font-bold tracking-tight tabular-nums shadow-none md:text-[27pt]" id="received" type="text" inputMode="none" readOnly value={received} placeholder="0.00" disabled={busy} onKeyDown={event => { if (!event.ctrlKey && !event.metaKey && (/^[0-9.]$/.test(event.key) || event.key === 'Backspace' || event.key === 'Delete')) { event.preventDefault(); setReceived(value => cashKeyValue(value, event.key)) } }} />
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Cash amount number pad">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'Backspace'].map(key => <Button key={key} type="button" variant="outline" className="h-13 rounded-[10pt] text-xl font-medium tabular-nums text-foreground hover:bg-surface-subtle hover:text-primary-ink active:scale-[0.98]" disabled={busy} aria-label={key === 'Backspace' ? 'Delete last digit' : key === '.' ? 'Decimal point' : key} onClick={() => setReceived(value => cashKeyValue(value, key))}>{key === 'Backspace' ? <Delete className="size-5" /> : key}</Button>)}</div>
            <div className="flex items-center justify-between px-1 py-2 text-sm"><span className="text-muted-foreground">Change</span><strong className={`tabular-nums ${toCents(received) >= cartTotal ? 'font-semibold text-[var(--status-success-fg)]' : 'text-muted-foreground'}`}>{toCents(received) >= cartTotal ? money(toCents(received) - cartTotal) : 'Insufficient'}</strong></div>
          </div> : payment === 'promptpay' ? <div className="flex flex-col items-center gap-3 text-center"><div className="relative size-60">{promptpayQr && <img src={promptpayQr} alt={`PromptPay QR code for ${money(cartTotal)}`} width={240} height={240} className={`size-60 ${qrImageLoaded ? '' : 'opacity-0'}`} onLoad={() => setQrImageLoaded(true)} onError={() => setQrError('Could not display QR code')} />}{qrError ? <p className="absolute inset-0 grid place-items-center text-sm text-destructive">{qrError}</p> : !qrImageLoaded && <><Skeleton className="absolute inset-0 size-60" /><span className="sr-only" role="status">Generating QR code</span></>}</div><p className="text-sm text-muted-foreground">Confirm payment in your bank app before recording the sale.</p></div> : <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">Confirm payment before recording the sale.</p>}</AnimatedSize>
          <DialogFooter className="pt-1"><Button className="w-full rounded-xl" size="lg" disabled={busy || !cart.length || (selectedPromotionId !== null && !selectedPromotion) || (payment === 'promptpay' && (!promptpayQr || !qrImageLoaded || !!qrError))} onClick={completeSale}>Record sale</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  )
}

function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <div className="min-w-0">
    <h1 className="text-[18pt] font-semibold leading-tight tracking-tight text-foreground sm:text-[21pt]">{title}</h1>
    {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
  </div>
}

function SalesChart({ data, title }: { data: { day: string; total: number; bills: number }[]; title: string }) {
  const [hovered, setHovered] = useState<number | null>(null)
  const maximum = Math.max(100, ...data.map(day => day.total))
  const points = data.map((day, index) => ({ x: data.length === 1 ? 350 : 48 + index * 604 / (data.length - 1), y: 190 - day.total * 145 / maximum, ...day }))
  const selected = hovered === null ? null : points[hovered]
  const tooltipX = selected ? Math.max(48, Math.min(442, selected.x - 105)) : 0
  const tooltipY = selected ? selected.y < 110 ? selected.y + 14 : selected.y - 96 : 0
  const compact = (value: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value / 100)
  return <div className="min-w-0">
    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground"><span>{title}</span><span>Sales (฿)</span></div>
    <svg viewBox="0 0 700 230" role="img" aria-label={`${title} from ${data[0]?.day} to ${data.at(-1)?.day}`} className="h-auto w-full max-w-[600pt]">
      <defs><linearGradient id="sales-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#0047AB" stopOpacity="0.1" /><stop offset="100%" stopColor="#0047AB" stopOpacity="0" /></linearGradient></defs>
      {[0, 0.25, 0.5, 0.75, 1].map(tick => <g key={tick}><line x1="48" x2="652" y1={190 - tick * 145} y2={190 - tick * 145} stroke="#eaecf0" strokeDasharray="3 3" strokeWidth="1" /><text x="665" y={194 - tick * 145} fill="#6e6e73" fontSize="12">{compact(maximum * tick)}</text></g>)}
      {points.length > 1 && <polygon points={`48,190 ${points.map(point => `${point.x},${point.y}`).join(' ')} 652,190`} fill="url(#sales-fill)" />}
      {points.length > 1 && <polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {points.map((point, index) => <g key={point.day}>
        {(points.length <= 31 || index === 0 || index === points.length - 1 || hovered === index) && <circle cx={point.x} cy={point.y} r="4" fill="var(--primary)" />}
        <circle cx={point.x} cy={point.y} r="11" fill="transparent" className="cursor-pointer" tabIndex={0} aria-label={`${point.day}: sales ${money(point.total)}, ${point.bills} bills, average basket ${money(point.bills ? Math.round(point.total / point.bills) : 0)}`} onPointerEnter={() => setHovered(index)} onPointerLeave={() => setHovered(null)} onFocus={() => setHovered(index)} onBlur={() => setHovered(null)} onClick={() => setHovered(index)} />
      </g>)}
      <text x="48" y="220" fill="#6e6e73" fontSize="12">{data[0]?.day}</text>
      {data.length > 1 && <text x="652" y="220" textAnchor="end" fill="#6e6e73" fontSize="12">{data.at(-1)?.day}</text>}
      {selected && <g pointerEvents="none">
        <rect x={tooltipX} y={tooltipY} width="210" height="90" rx="10" fill="#ffffff" stroke="#e4e7ec" />
        <text x={tooltipX + 12} y={tooltipY + 19} fill="#6e6e73" fontSize="12">{selected.day}</text>
        <text x={tooltipX + 12} y={tooltipY + 38} fill="#1c1c1e" fontSize="12" className="tabular-nums">Sales: {money(selected.total)}</text>
        <text x={tooltipX + 12} y={tooltipY + 57} fill="#1c1c1e" fontSize="12" className="tabular-nums">Bills (QTY): {selected.bills}</text>
        <text x={tooltipX + 12} y={tooltipY + 76} fill="#1c1c1e" fontSize="12" className="tabular-nums">Avg. basket size: {money(selected.bills ? Math.round(selected.total / selected.bills) : 0)}</text>
      </g>}
    </svg>
  </div>
}

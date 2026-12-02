import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchRewardsApi,
  fetchSubscriptionsApi,
  listComplaintsApi,
  mapServerLoyaltyToUi,
  mapServerSubscriptionToUi,
} from './api/account'
import {
  fetchAddressesApi,
  fetchMeApi,
  mapServerAddressToUi,
  type ServerUserProfile,
} from './api/auth'
import { cartItemsToServerLines } from './api/boxes'
import { fetchServerCartApi, saveServerCartApi, serverLinesToCartItems } from './api/cart'
import { fetchLiveCatalog } from './api/catalog'
import { listOrdersApi, mapServerOrderToUiRecord } from './api/orders'
import { CartDrawer } from './components/CartDrawer'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Icon } from './components/Icons'
import { ProductModal } from './components/ProductModal'
import {
  computeCartTotals,
  getBoxCountsTotal,
  INITIAL_ADDRESSES,
  INITIAL_BATCHES,
  INITIAL_LOYALTY,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_PROFILE,
  INITIAL_SUBSCRIPTIONS,
} from './data/moroData'
import { buildOrganizationJsonLd, syncPageJsonLd } from './lib/schema'
import { AccountPage } from './pages/AccountPage'
import { BoxBuilderPage } from './pages/BoxBuilderPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { DecoderPage } from './pages/DecoderPage'
import { HomePage } from './pages/HomePage'
import { OrderDetailPage } from './pages/OrderDetailPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { RecipesPage } from './pages/RecipesPage'
import { ShopPage } from './pages/ShopPage'
import { StaffPage } from './pages/StaffPage'
import { TracePage } from './pages/TracePage'
import type {
  AddressRecord,
  BatchRecord,
  BatchStatus,
  BoxTierSize,
  BreakageClaim,
  CartItem,
  CravingTag,
  CustomerProfile,
  LoyaltyEntry,
  OrderRecord,
  OrderStatus,
  Page,
  Product,
  SubscriptionRecord,
} from './types'

function resolveHashRoute(): {
  page: Page
  batchCode?: string
  productSlug?: string
  orderId?: string
  craving?: CravingTag | null
  bestsellers?: boolean
} {
  const [pathPart, queryPart] = window.location.hash.split('?')
  const params = new URLSearchParams(queryPart || '')
  const cravingParam = params.get('craving') as CravingTag | null
  const bestsellersParam = params.get('view') === 'bestsellers'

  if (pathPart.startsWith('#/verify/')) {
    const code = decodeURIComponent(pathPart.slice('#/verify/'.length)).trim()
    return { page: 'trace', batchCode: code || 'MRO-2611-MAS01' }
  }
  if (pathPart.startsWith('#/product/')) {
    const slug = decodeURIComponent(pathPart.slice('#/product/'.length)).trim()
    return { page: 'product', productSlug: slug }
  }
  if (pathPart.startsWith('#/orders/')) {
    const id = decodeURIComponent(pathPart.slice('#/orders/'.length)).trim()
    return { page: 'orderDetail', orderId: id }
  }
  if (pathPart === '#/verify' || pathPart === '#/batches') return { page: 'trace' }
  if (pathPart === '#/shop') return { page: 'shop', craving: cravingParam, bestsellers: bestsellersParam }
  if (pathPart === '#/box' || pathPart === '#/build-your-box') return { page: 'box' }
  if (pathPart === '#/decode' || pathPart === '#/oils') return { page: 'decode' }
  if (pathPart === '#/recipes') return { page: 'recipes' }
  if (pathPart === '#/account') return { page: 'account' }
  if (pathPart === '#/checkout') return { page: 'checkout' }
  if (pathPart === '#/staff' || pathPart === '#/admin') return { page: 'staff' }
  return { page: 'home' }
}

const PAGE_TO_HASH: Record<Page, string> = {
  home: '#/',
  shop: '#/shop',
  product: '#/shop',
  box: '#/build-your-box',
  trace: '#/verify',
  decode: '#/oils',
  recipes: '#/recipes',
  account: '#/account',
  orderDetail: '#/account',
  checkout: '#/checkout',
  staff: '#/admin',
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeStored<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function balancedCountsForTier(tier: BoxTierSize): Record<number, number> {
  if (tier === 4) return { 1: 1, 3: 1, 4: 1, 5: 1 }
  if (tier === 6) return { 1: 2, 3: 1, 4: 2, 5: 1 }
  if (tier === 8) return { 1: 2, 3: 2, 4: 2, 5: 2 }
  return { 1: 2, 3: 2, 4: 3, 5: 3 }
}

function peanutFreeCountsForTier(tier: BoxTierSize): Record<number, number> {
  const chips = Math.floor(tier / 2)
  const namkeens = tier - chips
  return { 3: chips, 5: namkeens }
}

export default function App() {
  const initialRoute = resolveHashRoute()
  const [page, setPage] = useState<Page>(initialRoute.page)
  const [products, setProducts] = useState<Product[]>(() => {
    const stockOverrides = readStored<Record<number, number>>('moro_in_v4_stock', {})
    return INITIAL_PRODUCTS.map((p) => ({
      ...p,
      stock: typeof stockOverrides[p.id] === 'number' ? stockOverrides[p.id] : p.stock,
    }))
  })
  const [batches, setBatches] = useState<BatchRecord[]>(() => {
    const saved = readStored<BatchRecord[]>('moro_in_v4_batches', [])
    if (!Array.isArray(saved) || saved.length === 0) return INITIAL_BATCHES
    const map = new Map(saved.map((b) => [b.code, b]))
    const merged = INITIAL_BATCHES.map((b) => map.get(b.code) || b)
    for (const b of saved) {
      if (!INITIAL_BATCHES.some((ib) => ib.code === b.code)) merged.unshift(b)
    }
    return merged
  })
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readStored('moro_in_v4_orders', INITIAL_ORDERS),
  )
  const [addresses, setAddresses] = useState<AddressRecord[]>(() =>
    readStored('moro_in_v4_addresses', INITIAL_ADDRESSES),
  )
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>(() =>
    readStored('moro_in_v4_subs', INITIAL_SUBSCRIPTIONS),
  )
  const [loyaltyLedger, setLoyaltyLedger] = useState<LoyaltyEntry[]>(() =>
    readStored('moro_in_v4_loyalty', INITIAL_LOYALTY),
  )
  const [claims, setClaims] = useState<BreakageClaim[]>(() =>
    readStored('moro_in_v4_claims', []),
  )
  const [profile, setProfile] = useState<CustomerProfile>(() =>
    readStored('moro_in_v4_profile', { ...INITIAL_PROFILE, signedIn: false }),
  )
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    readStored('moro_in_v4_cart', []),
  )

  const [pauseMotion, setPauseMotion] = useState<boolean>(() =>
    readStored(
      'moro_in_v3_pause_motion',
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false,
    ),
  )

  const [boxTier, setBoxTier] = useState<BoxTierSize>(8)
  const [boxCounts, setBoxCounts] = useState<Record<number, number>>(() =>
    balancedCountsForTier(8),
  )
  const [boxIsSubscription, setBoxIsSubscription] = useState(false)
  const [boxCadenceDays, setBoxCadenceDays] = useState<15 | 30>(30)
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null)

  const [shopCraving, setShopCraving] = useState<CravingTag | null>(
    initialRoute.craving || null,
  )
  const [shopBestsellersOnly, setShopBestsellersOnly] = useState<boolean>(
    Boolean(initialRoute.bestsellers),
  )
  const [activeProductSlug, setActiveProductSlug] = useState<string>(
    initialRoute.productSlug || INITIAL_PRODUCTS[0].slug,
  )
  const [activeOrderId, setActiveOrderId] = useState<string>(
    initialRoute.orderId || INITIAL_ORDERS[0].id,
  )
  const [traceCode, setTraceCode] = useState<string>(
    initialRoute.batchCode || 'MRO-2611-MAS01',
  )
  const [appliedPromo, setAppliedPromo] = useState<string | null>(() =>
    readStored('moro_in_v3_promo', null),
  )
  const [qrScansCount, setQrScansCount] = useState<number>(() =>
    readStored('moro_in_v3_qr_scans', 142),
  )

  const [inspectedProduct, setInspectedProduct] = useState<Product | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimerRef = useRef<number | null>(null)
  const cartHydratedRef = useRef(false)
  const latestProductsRef = useRef(products)
  latestProductsRef.current = products

  const hydrateAuthenticatedUser = useCallback(async (knownUser?: ServerUserProfile) => {
    try {
      const me = knownUser ?? (await fetchMeApi())
      const fullName = (me.name || 'MORO Customer').trim()
      const parts = fullName.split(/\s+/)
      setProfile((prev) => ({
        ...prev,
        id: me.id,
        role: me.role,
        referralCode: me.referral_code || prev.referralCode,
        firstName: parts[0] || 'MORO',
        lastName: parts.slice(1).join(' ') || 'Member',
        email: me.email || prev.email,
        phone: me.phone,
        signedIn: true,
      }))

      const [addrRes, ordRes, subRes, rwRes, cmpRes] = await Promise.allSettled([
        fetchAddressesApi(),
        listOrdersApi(),
        fetchSubscriptionsApi(),
        fetchRewardsApi(),
        listComplaintsApi(),
      ])
      if (addrRes.status === 'fulfilled' && Array.isArray(addrRes.value)) {
        setAddresses(addrRes.value.map(mapServerAddressToUi))
      }
      if (ordRes.status === 'fulfilled' && Array.isArray(ordRes.value)) {
        setOrders(ordRes.value.map(mapServerOrderToUiRecord))
      }
      if (subRes.status === 'fulfilled' && Array.isArray(subRes.value)) {
        const mappedSubs = subRes.value
          .map((s) => mapServerSubscriptionToUi(s, latestProductsRef.current))
          .filter((s): s is SubscriptionRecord => s !== null)
        setSubscriptions(mappedSubs)
      }
      if (rwRes.status === 'fulfilled' && rwRes.value) {
        setProfile((prev) => ({
          ...prev,
          referralCode: rwRes.value.referralCode || prev.referralCode,
        }))
        setLoyaltyLedger(mapServerLoyaltyToUi(rwRes.value.transactions))
      }
      if (cmpRes.status === 'fulfilled' && Array.isArray(cmpRes.value)) {
        setClaims(
          cmpRes.value.map((c) => ({
            id: c.id,
            orderId: c.order_id,
            batchCode: 'LAB-QA',
            note: c.description,
            refundAmount: Math.round((c.refund_paise ?? 0) / 100),
            status: c.status,
            createdAt: new Date(c.created_at).toLocaleDateString('en-IN'),
          })),
        )
      }
    } catch {
      setProfile((prev) => ({ ...prev, signedIn: false }))
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.allSettled([fetchLiveCatalog(), fetchServerCartApi(), hydrateAuthenticatedUser()])
      .then(([catalogRes, cartRes]) => {
        if (!active) return
        let mappedProducts = latestProductsRef.current
        if (catalogRes.status === 'fulfilled' && catalogRes.value?.items?.length) {
          const bySku = new Map(catalogRes.value.items.map((item) => [item.sku, item]))
          mappedProducts = mappedProducts.map((p) => {
            const remote = bySku.get(p.skuCode)
            if (!remote) return p
            return {
              ...p,
              price: Math.round(remote.sellingPricePaise / 100),
              stock: remote.availableStock,
            }
          })
          setProducts(mappedProducts)
        }
        if (cartRes.status === 'fulfilled' && cartRes.value?.items?.length) {
          const hydrated = serverLinesToCartItems(cartRes.value.items, mappedProducts)
          if (hydrated.length > 0) {
            setCartItems(hydrated)
            if (cartRes.value.appliedPromo !== undefined) {
              setAppliedPromo(cartRes.value.appliedPromo)
            }
          }
        }
      })
      .finally(() => {
        if (active) cartHydratedRef.current = true
      })
    return () => {
      active = false
    }
  }, [hydrateAuthenticatedUser])

  useEffect(() => {
    if (!cartHydratedRef.current) return
    const timer = window.setTimeout(() => {
      saveServerCartApi({
        items: cartItemsToServerLines(cartItems, latestProductsRef.current),
        couponCode: appliedPromo,
      }).catch(() => {
        // Non-blocking sync fallback
      })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [cartItems, appliedPromo])

  useEffect(() => {
    const stockMap: Record<number, number> = {}
    for (const p of products) stockMap[p.id] = p.stock
    writeStored('moro_in_v4_stock', stockMap)
  }, [products])
  useEffect(() => writeStored('moro_in_v4_batches', batches), [batches])
  useEffect(() => writeStored('moro_in_v4_orders', orders), [orders])
  useEffect(() => writeStored('moro_in_v4_addresses', addresses), [addresses])
  useEffect(() => writeStored('moro_in_v4_subs', subscriptions), [subscriptions])
  useEffect(() => writeStored('moro_in_v4_loyalty', loyaltyLedger), [loyaltyLedger])
  useEffect(() => writeStored('moro_in_v4_claims', claims), [claims])
  useEffect(() => writeStored('moro_in_v4_profile', profile), [profile])
  useEffect(() => writeStored('moro_in_v4_cart', cartItems), [cartItems])
  useEffect(() => writeStored('moro_in_v3_promo', appliedPromo), [appliedPromo])
  useEffect(() => writeStored('moro_in_v3_qr_scans', qrScansCount), [qrScansCount])
  useEffect(() => writeStored('moro_in_v3_pause_motion', pauseMotion), [pauseMotion])

  useEffect(() => {
    if (page !== 'product' && page !== 'recipes') {
      syncPageJsonLd([buildOrganizationJsonLd()])
    }
  }, [page])

  useEffect(() => {
    const onHashChange = () => {
      const resolved = resolveHashRoute()
      setPage(resolved.page)
      if (resolved.batchCode) setTraceCode(resolved.batchCode)
      if (resolved.productSlug) setActiveProductSlug(resolved.productSlug)
      if (resolved.orderId) setActiveOrderId(resolved.orderId)
      if (resolved.craving !== undefined) setShopCraving(resolved.craving || null)
      setShopBestsellersOnly(Boolean(resolved.bestsellers))
      window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [pauseMotion])

  const notify = useCallback((message: string) => {
    setToast(message)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast('')
      toastTimerRef.current = null
    }, 2700)
  }, [])

  const go = useCallback(
    (next: Page) => {
      setPage(next)
      if (next === 'shop') {
        setShopCraving(null)
        setShopBestsellersOnly(false)
      }
      const targetHash = PAGE_TO_HASH[next]
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash
      }
      window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
    },
    [pauseMotion],
  )

  const openProductPage = useCallback(
    (slug: string) => {
      setActiveProductSlug(slug)
      setPage('product')
      window.location.hash = `#/product/${encodeURIComponent(slug)}`
      window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
    },
    [pauseMotion],
  )

  const openShopCraving = useCallback(
    (craving: CravingTag) => {
      setShopCraving(craving)
      setShopBestsellersOnly(false)
      setPage('shop')
      window.location.hash = `#/shop?craving=${encodeURIComponent(craving)}`
      window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
    },
    [pauseMotion],
  )

  const openBestSellers = useCallback(() => {
    setShopCraving(null)
    setShopBestsellersOnly(true)
    setPage('shop')
    window.location.hash = '#/shop?view=bestsellers'
    window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
  }, [pauseMotion])

  const openOrderDetail = useCallback(
    (orderId: string) => {
      setActiveOrderId(orderId)
      setPage('orderDetail')
      window.location.hash = `#/orders/${encodeURIComponent(orderId)}`
      window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
    },
    [pauseMotion],
  )

  const openTraceBatch = useCallback(
    (code: string) => {
      setTraceCode(code)
      setQrScansCount((n) => n + 1)
      setPage('trace')
      window.location.hash = `#/verify/${encodeURIComponent(code)}`
      window.scrollTo({ top: 0, behavior: pauseMotion ? 'auto' : 'smooth' })
    },
    [pauseMotion],
  )

  const addProductToCart = useCallback(
    (product: Product, quantity = 1) => {
      setCartItems((prev) => {
        const existing = prev.find(
          (item) => item.kind === 'pouch' && item.productId === product.id,
        )
        if (existing && existing.kind === 'pouch') {
          return prev.map((item) =>
            item.id === existing.id
              ? { ...item, quantity: item.quantity + quantity }
              : item,
          )
        }
        return [
          ...prev,
          {
            kind: 'pouch',
            id: `pouch-${product.id}`,
            productId: product.id,
            quantity,
          },
        ]
      })
      notify(
        quantity > 1
          ? `Added ${quantity} × ${product.name} to your bag`
          : `Added ${product.name} to your bag`,
      )
    },
    [notify],
  )

  const addFeaturedToBox = useCallback(
    (product: Product) => {
      setBoxTier(8)
      setBoxCounts((prev) => {
        const current = getBoxCountsTotal(prev)
        if (current < 8) {
          return { ...prev, [product.id]: (prev[product.id] || 0) + 1 }
        }
        const balanced = balancedCountsForTier(8)
        return { ...balanced, [product.id]: Math.max(1, balanced[product.id] || 1) }
      })
      notify(`Updated 8-Pack Box with ${product.name}`)
      go('box')
    },
    [go, notify],
  )

  const updateCartItemQty = useCallback((id: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + delta } : item,
        )
        .filter((item) => item.quantity > 0),
    )
  }, [])

  const removeCartItem = useCallback(
    (id: string) => {
      setCartItems((prev) => prev.filter((item) => item.id !== id))
      notify('Removed item from your bag')
    },
    [notify],
  )

  const handleSelectTier = useCallback((tier: BoxTierSize) => {
    setBoxTier(tier)
    setBoxCounts(balancedCountsForTier(tier))
    setBoxIsSubscription(tier === 10)
  }, [])

  const changeBoxCount = useCallback(
    (productId: number, delta: number) => {
      setBoxCounts((prev) => {
        const currentTotal = getBoxCountsTotal(prev)
        if (delta > 0 && currentTotal >= boxTier) return prev
        const current = prev[productId] || 0
        const nextVal = Math.max(0, Math.min(boxTier, current + delta))
        return { ...prev, [productId]: nextVal }
      })
    },
    [boxTier],
  )

  const autoBalanceBox = useCallback(() => {
    setBoxCounts((prev) => {
      const next = { ...prev }
      let swapped = 0
      for (const chipId of [1, 2, 3]) {
        while ((next[chipId] || 0) > 0 && swapped < 2) {
          next[chipId] -= 1
          swapped += 1
        }
      }
      if (swapped > 0) {
        next[4] = (next[4] || 0) + 1
        if (swapped > 1) next[5] = (next[5] || 0) + 1
      }
      return next
    })
    notify('Balanced box: swapped 2 chip bags for 2 dense 150g namkeens')
  }, [notify])

  const saveCustomBox = useCallback(() => {
    if (getBoxCountsTotal(boxCounts) !== boxTier) return

    if (editingBoxId) {
      setCartItems((prev) =>
        prev.map((item) =>
          item.id === editingBoxId && item.kind === 'box'
            ? {
                ...item,
                tierSize: boxTier,
                counts: { ...boxCounts },
                isSubscription: boxTier === 10 ? boxIsSubscription : false,
                cadenceDays: boxCadenceDays,
              }
            : item,
        ),
      )
      setEditingBoxId(null)
      notify('Updated custom box in your bag')
      setCartOpen(true)
      return
    }

    setCartItems((prev) => [
      ...prev,
      {
        kind: 'box',
        id: `box-${Date.now()}`,
        tierSize: boxTier,
        counts: { ...boxCounts },
        quantity: 1,
        isSubscription: boxTier === 10 ? boxIsSubscription : false,
        cadenceDays: boxCadenceDays,
      },
    ])
    notify(`${boxTier}-Pack custom box added to your bag`)
    setCartOpen(true)
  }, [boxCounts, boxTier, boxIsSubscription, boxCadenceDays, editingBoxId, notify])

  const startEditBox = useCallback(
    (
      itemId: string,
      tierSize: BoxTierSize,
      counts: Record<number, number>,
      isSubscription?: boolean,
    ) => {
      setEditingBoxId(itemId)
      setBoxTier(tierSize)
      setBoxCounts({ ...counts })
      setBoxIsSubscription(Boolean(isSubscription))
      go('box')
    },
    [go],
  )

  const cancelEditBox = useCallback(() => {
    setEditingBoxId(null)
    setCartOpen(true)
  }, [])

  const claimQrCoupon = useCallback(
    (phoneDigits: string, batchCode: string) => {
      setAppliedPromo('QR100-MORO')
      setQrScansCount((n) => n + 1)
      notify(`QR100-MORO (₹100 OFF) locked to +91 ${phoneDigits} from ${batchCode}`)
    },
    [notify],
  )

  const handleServerOrderCompleted = useCallback(
    (created: OrderRecord) => {
      setOrders((prev) => [created, ...prev.filter((o) => o.id !== created.id)])
      setCartItems([])
      setEditingBoxId(null)
      setAppliedPromo(null)
      saveServerCartApi({ items: [], couponCode: null }).catch(() => {})
      notify(`Order ${created.id} confirmed`)
    },
    [notify],
  )

  const placeOrder = useCallback(
    (orderInput: Omit<OrderRecord, 'id' | 'placedOn' | 'status'>): OrderRecord => {
      const nextNum = 2843 + Math.max(0, orders.length - INITIAL_ORDERS.length)
      const created: OrderRecord = {
        ...orderInput,
        id: `MORO-${nextNum}`,
        placedOn: '28 Nov 2026',
        status: 'Paid',
      }
      setOrders((prev) => [created, ...prev])

      if (orderInput.creditsUsed > 0) {
        setLoyaltyLedger((prev) => [
          {
            id: `lc-${Date.now()}`,
            date: '28 Nov 2026',
            reason: `Redeemed on order ${created.id}`,
            amount: orderInput.creditsUsed,
            type: 'debit',
          },
          ...prev,
        ])
      }

      setCartItems([])
      setEditingBoxId(null)
      setAppliedPromo(null)
      notify(`Order ${created.id} confirmed`)
      return created
    },
    [orders.length, notify],
  )

  const submitBreakageClaim = useCallback(
    (orderId: string, batchCode: string, note: string, refundAmount: number) => {
      const claim: BreakageClaim = {
        id: `CLM-${Date.now()}`,
        orderId,
        batchCode,
        note,
        refundAmount,
        status: 'Approved & Credited',
        createdAt: '28 Nov 2026',
      }
      setClaims((prev) => [claim, ...prev])
      setLoyaltyLedger((prev) => [
        {
          id: `lc-clm-${Date.now()}`,
          date: '28 Nov 2026',
          reason: `Photo breakage credit (${orderId} · ${batchCode})`,
          amount: refundAmount,
          type: 'credit',
        },
        ...prev,
      ])
      notify(`Credited ₹${refundAmount} Crunch Credits to your wallet`)
    },
    [notify],
  )

  const reorderFromHistory = useCallback(
    (order: OrderRecord) => {
      const matched: CartItem[] = []
      for (const product of products) {
        const regex = new RegExp(`${product.name.replace('&', '\\&')}\\s*[×x]\\s*(\\d+)`, 'i')
        const match = order.itemDetails.match(regex)
        if (match) {
          const qty = Math.max(1, parseInt(match[1], 10) || 1)
          matched.push({
            kind: 'pouch',
            id: `pouch-${product.id}`,
            productId: product.id,
            quantity: qty,
          })
        }
      }
      if (matched.length === 0) {
        matched.push({ kind: 'pouch', id: 'pouch-1', productId: 1, quantity: 2 })
      }
      setCartItems((prev) => [...prev, ...matched])
      notify(`Added snacks from ${order.id} to your bag`)
      setCartOpen(true)
    },
    [products, notify],
  )

  const updateOrderStatus = useCallback(
    (orderId: string, nextStatus: OrderStatus) => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o)),
      )
      notify(`${orderId} marked ${nextStatus}`)
    },
    [notify],
  )

  const simulateNdrRecovery = useCallback(
    (orderId: string) => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ndrTriggered: true } : o)),
      )
      notify(`NDR_RAISED webhook → Interakt WhatsApp re-attempt sent for ${orderId}`)
    },
    [notify],
  )

  const addBatchRecord = useCallback((batch: BatchRecord) => {
    setBatches((prev) => [batch, ...prev])
  }, [])

  const updateBatchStatus = useCallback(
    (code: string, status: BatchStatus) => {
      setBatches((prev) =>
        prev.map((b) => (b.code === code ? { ...b, status } : b)),
      )
      notify(`Batch ${code} updated to ${status}`)
    },
    [notify],
  )

  const restockProduct = useCallback(
    (productId: number, amount: number) => {
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, stock: p.stock + amount } : p)),
      )
      notify(`Added ${amount} packs to stock`)
    },
    [notify],
  )

  const { subtotal, pouchCount } = useMemo(
    () => computeCartTotals(cartItems, products),
    [cartItems, products],
  )

  const loyaltyBalance = useMemo(
    () =>
      loyaltyLedger.reduce(
        (sum, item) => (item.type === 'credit' ? sum + item.amount : sum - item.amount),
        0,
      ),
    [loyaltyLedger],
  )

  const defaultAddress = useMemo(
    () => addresses.find((a) => a.isDefault) || addresses[0],
    [addresses],
  )

  const inspectedProductBatch = useMemo(() => {
    if (!inspectedProduct) return null
    return (
      batches.find((b) => b.code === inspectedProduct.batchCode) ||
      batches.find((b) => b.productId === inspectedProduct.id && b.status === 'ACTIVE') ||
      null
    )
  }, [inspectedProduct, batches])

  const activePdpProduct = useMemo(
    () => products.find((p) => p.slug === activeProductSlug) || products[0],
    [products, activeProductSlug],
  )

  const activePdpBatch = useMemo(
    () =>
      batches.find((b) => b.code === activePdpProduct.batchCode) ||
      batches.find((b) => b.productId === activePdpProduct.id && b.status === 'ACTIVE') ||
      batches[0],
    [activePdpProduct, batches],
  )

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === activeOrderId) || null,
    [orders, activeOrderId],
  )

  const content = useMemo(() => {
    if (page === 'home') {
      return (
        <HomePage
          products={products}
          pauseMotion={pauseMotion}
          go={go}
          onAdd={addProductToCart}
          onInspect={setInspectedProduct}
          onOpenProductPage={openProductPage}
          onSelectCraving={openShopCraving}
          onTraceBatch={openTraceBatch}
          onSelectTier={handleSelectTier}
        />
      )
    }
    if (page === 'shop') {
      return (
        <ShopPage
          products={products}
          initialCraving={shopCraving}
          initialBestsellersOnly={shopBestsellersOnly}
          onAdd={addProductToCart}
          onInspect={setInspectedProduct}
          onOpenProductPage={openProductPage}
          go={go}
        />
      )
    }
    if (page === 'product') {
      return (
        <ProductDetailPage
          product={activePdpProduct}
          allProducts={products}
          batch={activePdpBatch}
          onSelectProduct={openProductPage}
          onAdd={addProductToCart}
          onAddTo8Pack={addFeaturedToBox}
          onTraceBatch={openTraceBatch}
          go={go}
        />
      )
    }
    if (page === 'box') {
      return (
        <BoxBuilderPage
          products={products}
          tierSize={boxTier}
          onChangeTier={handleSelectTier}
          counts={boxCounts}
          isSubscription={boxIsSubscription}
          cadenceDays={boxCadenceDays}
          onToggleSubscription={setBoxIsSubscription}
          onChangeCadence={setBoxCadenceDays}
          onChangeCount={changeBoxCount}
          onApplyPreset={(preset) =>
            setBoxCounts(
              preset === 'peanut-free'
                ? peanutFreeCountsForTier(boxTier)
                : balancedCountsForTier(boxTier),
            )
          }
          onAutoBalance={autoBalanceBox}
          onClear={() => setBoxCounts({})}
          onSaveBox={saveCustomBox}
          editingBoxId={editingBoxId}
          onCancelEdit={cancelEditBox}
          onInspect={setInspectedProduct}
        />
      )
    }
    if (page === 'trace') {
      return (
        <TracePage
          batches={batches}
          products={products}
          initialCode={traceCode}
          pauseMotion={pauseMotion}
          qrCouponUnlocked={appliedPromo === 'QR100-MORO'}
          onClaimQrCoupon={claimQrCoupon}
          onInspectProduct={setInspectedProduct}
          onGoBox={() => {
            handleSelectTier(8)
            go('box')
          }}
        />
      )
    }
    if (page === 'decode') {
      return <DecoderPage go={go} />
    }
    if (page === 'recipes') {
      return (
        <RecipesPage
          products={products}
          onAddFeaturedToBox={addFeaturedToBox}
          go={go}
        />
      )
    }
    if (page === 'checkout') {
      return (
        <CheckoutPage
          items={cartItems}
          products={products}
          profile={profile}
          addresses={addresses}
          defaultAddress={defaultAddress}
          loyaltyBalance={loyaltyBalance}
          appliedPromo={appliedPromo}
          onSetPromo={setAppliedPromo}
          go={go}
          onEditBox={startEditBox}
          onAuthenticated={hydrateAuthenticatedUser}
          onServerOrderCompleted={handleServerOrderCompleted}
          onPlaceOrder={placeOrder}
          onViewOrder={openOrderDetail}
        />
      )
    }
    if (page === 'orderDetail') {
      return (
        <OrderDetailPage
          order={activeOrder}
          orderLookupId={activeOrderId}
          go={go}
          onTraceBatch={openTraceBatch}
          onOrderUpdated={(updated) => {
            setOrders((prev) =>
              prev.some((o) => o.id === updated.id || (o.serverId && o.serverId === updated.serverId))
                ? prev.map((o) => (o.id === updated.id ? updated : o))
                : [updated, ...prev],
            )
          }}
        />
      )
    }
    if (page === 'account') {
      return (
        <AccountPage
          profile={profile}
          setProfile={setProfile}
          orders={orders}
          products={products}
          subscriptions={subscriptions}
          setSubscriptions={setSubscriptions}
          loyaltyLedger={loyaltyLedger}
          claims={claims}
          onAddClaim={(claim) => setClaims((prev) => [claim, ...prev])}
          onSubmitClaim={submitBreakageClaim}
          addresses={addresses}
          setAddresses={setAddresses}
          go={go}
          onReorder={reorderFromHistory}
          onTraceBatch={openTraceBatch}
          onViewOrder={openOrderDetail}
          onAuthenticated={hydrateAuthenticatedUser}
          onSignedOut={() => {
            setOrders([])
            setAddresses([])
            setSubscriptions([])
            setClaims([])
          }}
          onNotify={notify}
        />
      )
    }
    return (
      <StaffPage
        profile={profile}
        orders={orders}
        batches={batches}
        products={products}
        qrScansCount={qrScansCount}
        onAuthenticated={hydrateAuthenticatedUser}
        onSignedOut={() => {
          setProfile((prev) => ({ ...prev, signedIn: false, role: undefined }))
          setOrders([])
        }}
        onBackToStore={() => go('home')}
        onTraceBatch={openTraceBatch}
        onNotify={notify}
      />
    )
  }, [
    page,
    products,
    batches,
    orders,
    addresses,
    subscriptions,
    loyaltyLedger,
    claims,
    profile,
    cartItems,
    boxTier,
    boxCounts,
    boxIsSubscription,
    boxCadenceDays,
    editingBoxId,
    traceCode,
    pauseMotion,
    appliedPromo,
    qrScansCount,
    loyaltyBalance,
    defaultAddress,
    shopCraving,
    shopBestsellersOnly,
    activePdpProduct,
    activePdpBatch,
    activeOrder,
    go,
    addProductToCart,
    addFeaturedToBox,
    openProductPage,
    openShopCraving,
    openBestSellers,
    openOrderDetail,
    openTraceBatch,
    handleSelectTier,
    changeBoxCount,
    autoBalanceBox,
    saveCustomBox,
    cancelEditBox,
    claimQrCoupon,
    startEditBox,
    placeOrder,
    submitBreakageClaim,
    reorderFromHistory,
    updateOrderStatus,
    simulateNdrRecovery,
    addBatchRecord,
    updateBatchStatus,
    restockProduct,
    notify,
  ])

  return (
    <div className={`app-shell ${pauseMotion ? 'pause-motion' : ''}`}>
      {page !== 'staff' && (
        <Header
          page={page}
          setPage={go}
          cartCount={pouchCount}
          subtotal={subtotal}
          pauseMotion={pauseMotion}
          onToggleMotion={() => setPauseMotion((v) => !v)}
          onOpenCart={() => setCartOpen(true)}
          onSelectCraving={openShopCraving}
          isBestSellersView={shopBestsellersOnly}
          onOpenBestSellers={openBestSellers}
        />
      )}

      {content}

      {page !== 'staff' && page !== 'checkout' && (
        <Footer
          go={go}
          pauseMotion={pauseMotion}
          onToggleMotion={() => setPauseMotion((v) => !v)}
          onNotify={notify}
        />
      )}

      <ProductModal
        product={inspectedProduct}
        batch={inspectedProductBatch}
        onClose={() => setInspectedProduct(null)}
        onAdd={addProductToCart}
        onTraceBatch={openTraceBatch}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        products={products}
        appliedPromo={appliedPromo}
        onApplyPromo={setAppliedPromo}
        onAddUpsell={(p) => addProductToCart(p, 1)}
        onUpdateQty={updateCartItemQty}
        onRemove={removeCartItem}
        onEditBox={startEditBox}
        onNavigate={go}
      />

      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">
        <span>
          <Icon name="check" size={15} />
        </span>
        {toast}
      </div>
    </div>
  )
}

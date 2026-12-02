import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  adjustInventoryApi,
  bookShipmentApi,
  createAdminBatchApi,
  downloadShipmentLabelPdfApi,
  fetchAdminAnalytics,
  fetchAdminBatches,
  fetchAdminComplaints,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminProducts,
  fetchAuditLogsApi,
  fetchBatchQrSvgApi,
  fetchQrCampaignsApi,
  recordBatchLabReportApi,
  resolveComplaintApi,
  triggerNdrReattemptApi,
  updateAdminOrderStatusApi,
  type AdminAnalyticsResponse,
  type AdminOverviewResponse,
  type AdminQrCampaignsResponse,
} from '../api/admin'
import { logoutApi, sendOtpApi, verifyOtpApi, type ServerUserProfile } from '../api/auth'
import { ApiError } from '../api/client'
import { Icon } from '../components/Icons'
import { BRAND_CONFIG } from '../config/brand.config'
import { money } from '../data/moroData'
import type {
  BatchRecord,
  CustomerProfile,
  OrderRecord,
  OrderStatus,
  Product,
  StaffTab,
} from '../types'

const STAFF_TABS: StaffTab[] = [
  'Overview',
  'Orders',
  'Batches',
  'Products',
  'Complaints',
  'Q-Com & QR',
  'Audit Logs',
]

const ADMIN_ORDER_STATUSES = [
  'PAYMENT_CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const

const STAFF_PRESETS = [
  { role: 'SUPER_ADMIN', phone: '+919800000001' },
  { role: 'OPERATIONS_MANAGER', phone: '+919800000004' },
  { role: 'INVENTORY_MANAGER', phone: '+919800000003' },
  { role: 'PRODUCT_MANAGER', phone: '+919800000002' },
  { role: 'MARKETING_MANAGER', phone: '+919800000005' },
  { role: 'CUSTOMER_SUPPORT', phone: '+919800000006' },
]

export function StaffPage({
  profile,
  orders: fallbackOrders,
  batches: fallbackBatches,
  products: catalogProducts,
  qrScansCount,
  onAuthenticated,
  onSignedOut,
  onBackToStore,
  onTraceBatch,
  onNotify,
}: {
  profile: CustomerProfile
  orders: OrderRecord[]
  batches: BatchRecord[]
  products: Product[]
  qrScansCount: number
  onAuthenticated?: (user: ServerUserProfile) => Promise<void> | void
  onSignedOut?: () => void
  onBackToStore: () => void
  onTraceBatch: (code: string) => void
  onNotify: (msg: string) => void
}) {
  const isStaffSession = Boolean(
    profile.signedIn && profile.role && profile.role !== 'CUSTOMER',
  )

  const [staffPhone, setStaffPhone] = useState('+919800000001')
  const [otpSent, setOtpSent] = useState(false)
  const [otpInput, setOtpInput] = useState('')
  const [devOtp, setDevOtp] = useState<string | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')

  const [tab, setTab] = useState<StaffTab>('Overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null)
  const [overrideCartonCode, setOverrideCartonCode] = useState<string>('')
  const [qrModalBatchCode, setQrModalBatchCode] = useState<string | null>(null)
  const [qrSvgMarkup, setQrSvgMarkup] = useState<string>('')
  const [showNewBatchForm, setShowNewBatchForm] = useState(false)

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null)
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null)
  const [adminOrders, setAdminOrders] = useState<Record<string, unknown>[]>([])
  const [adminBatches, setAdminBatches] = useState<Record<string, unknown>[]>([])
  const [adminProducts, setAdminProducts] = useState<Record<string, unknown>[]>([])
  const [adminComplaints, setAdminComplaints] = useState<Record<string, unknown>[]>([])
  const [qrCampaigns, setQrCampaigns] = useState<AdminQrCampaignsResponse | null>(null)
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([])
  const [rbacNotes, setRbacNotes] = useState<Record<string, string>>({})
  const [busyAction, setBusyAction] = useState(false)

  const [newBatchProductId, setNewBatchProductId] = useState<string>(
    catalogProducts[0]?.skuCode || 'CHP-MAS-60',
  )
  const [newBatchSize, setNewBatchSize] = useState('1500')
  const [newBatchMillLot, setNewBatchMillLot] = useState(
    'Saurashtra Wood-Pressed Groundnut Mill',
  )

  const loadAdminWorkspace = useCallback(async () => {
    if (!isStaffSession) return
    const nextNotes: Record<string, string> = {}
    const wrap = async <T,>(key: string, fn: () => Promise<T>): Promise<T | null> => {
      try {
        return await fn()
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          nextNotes[key] = err.message || `Restricted for role ${profile.role}`
        }
        return null
      }
    }

    const [ov, an, ords, bats, prods, cmps, qrc, logs] = await Promise.all([
      wrap('Overview', fetchAdminOverview),
      wrap('Analytics', fetchAdminAnalytics),
      wrap('Orders', () => fetchAdminOrders()),
      wrap('Batches', fetchAdminBatches),
      wrap('Products', fetchAdminProducts),
      wrap('Complaints', fetchAdminComplaints),
      wrap('Q-Com & QR', fetchQrCampaignsApi),
      wrap('Audit Logs', fetchAuditLogsApi),
    ])

    if (ov) setOverview(ov)
    if (an) setAnalytics(an)
    if (ords) setAdminOrders(ords)
    if (bats) setAdminBatches(bats)
    if (prods) setAdminProducts(prods)
    if (cmps) setAdminComplaints(cmps)
    if (qrc) setQrCampaigns(qrc)
    if (logs) setAuditLogs(logs)
    setRbacNotes(nextNotes)
  }, [isStaffSession, profile.role])

  useEffect(() => {
    void loadAdminWorkspace()
  }, [loadAdminWorkspace])

  useEffect(() => {
    if (!qrModalBatchCode) {
      setQrSvgMarkup('')
      return
    }
    let active = true
    fetchBatchQrSvgApi(qrModalBatchCode)
      .then((svg) => {
        if (active) setQrSvgMarkup(svg)
      })
      .catch(() => {
        if (active) setQrSvgMarkup('')
      })
    return () => {
      active = false
    }
  }, [qrModalBatchCode])

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return adminOrders.filter((o) => {
      const status = String(o.order_status || '')
      const num = String(o.order_number || o.id || '').toLowerCase()
      const user = o.users as { name?: string; phone?: string } | undefined
      const cust = `${user?.name || ''} ${user?.phone || ''}`.toLowerCase()
      if (statusFilter !== 'All' && status !== statusFilter) return false
      if (!q) return true
      return num.includes(q) || cust.includes(q)
    })
  }, [adminOrders, searchQuery, statusFilter])

  const selectedOrder =
    adminOrders.find((o) => String(o.id) === selectedOrderId) || null
  const selectedBatch =
    adminBatches.find((b) => String(b.id) === selectedBatchId) || null

  if (!isStaffSession) {
    return (
      <main className="page account-signed-out">
        <div className="empty-panel">
          <div className="cart-empty-icon">
            <Icon name="shield" size={24} />
          </div>
          <p className="eyebrow">7-ROLE RBAC OPERATIONS CONSOLE</p>
          <h1>Staff Console Sign-In</h1>
          <p>
            Protected by PostgreSQL role-based access control (`/api/admin/*`). Sign in with an
            authorized staff mobile via OTP.
          </p>

          {profile.signedIn && profile.role === 'CUSTOMER' && (
            <p className="checkout-submit-err" role="alert">
              Currently signed in as <b>CUSTOMER ({profile.phone})</b> — backend enforces HTTP 403{' '}
              <code>STAFF_ROLE_REQUIRED</code>. Sign in with a seeded RBAC role below:
            </p>
          )}

          <div className="staff-role-chips" role="group" aria-label="Seeded Staff Roles">
            {STAFF_PRESETS.map((preset) => (
              <button
                key={preset.role}
                type="button"
                className={staffPhone === preset.phone ? 'selected' : ''}
                onClick={() => {
                  setStaffPhone(preset.phone)
                  setOtpSent(false)
                  setOtpInput('')
                  setDevOtp(null)
                  setAuthError('')
                }}
              >
                {preset.role} ({preset.phone.slice(-4)})
              </button>
            ))}
          </div>

          {!otpSent ? (
            <form
              className="otp-form"
              onSubmit={async (e: FormEvent) => {
                e.preventDefault()
                setAuthError('')
                setAuthBusy(true)
                try {
                  const res = await sendOtpApi(staffPhone.trim())
                  setOtpSent(true)
                  setDevOtp(res.devOtp ?? null)
                } catch (err) {
                  setAuthError(err instanceof ApiError ? err.message : 'Unable to send Staff OTP')
                } finally {
                  setAuthBusy(false)
                }
              }}
            >
              <input
                type="tel"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                aria-label="Staff mobile number"
              />
              <button type="submit" className="primary" disabled={authBusy}>
                {authBusy ? 'Sending…' : 'Send Staff OTP'} <Icon name="arrow" size={16} />
              </button>
            </form>
          ) : (
            <form
              className="otp-form"
              onSubmit={async (e: FormEvent) => {
                e.preventDefault()
                setAuthError('')
                setAuthBusy(true)
                try {
                  const res = await verifyOtpApi(staffPhone.trim(), otpInput.trim())
                  setOtpSent(false)
                  setOtpInput('')
                  setDevOtp(null)
                  if (onAuthenticated) await onAuthenticated(res.user)
                  onNotify(`Signed into Ops Console as ${res.user.role}`)
                } catch (err) {
                  setAuthError(err instanceof ApiError ? err.message : 'Invalid Staff OTP')
                } finally {
                  setAuthBusy(false)
                }
              }}
            >
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit Staff OTP"
                aria-label="Staff OTP code"
              />
              <button type="submit" className="primary" disabled={authBusy || otpInput.length < 6}>
                {authBusy ? 'Verifying…' : 'Enter Ops Console'} <Icon name="check" size={16} />
              </button>
            </form>
          )}

          {devOtp && (
            <p className="dev-otp-hint" role="status">
              Dev OTP: <b className="tabular">{devOtp}</b>
            </p>
          )}
          {authError && (
            <p className="checkout-submit-err" role="alert">
              {authError}
            </p>
          )}
          <div className="mt-4">
            <button type="button" className="outline compact" onClick={onBackToStore}>
              <Icon name="arrowLeft" size={14} /> Return to Storefront
            </button>
          </div>
        </div>
      </main>
    )
  }

  const revenueRs = Math.round((overview?.revenuePaise ?? 0) / 100)
  const aovRs = Math.round((overview?.aovPaise ?? 0) / 100)
  const totalOrdersCount = overview?.totalOrders ?? fallbackOrders.length
  const prepaidPct = analytics ? Math.round(100 - analytics.operations.codPct) : 0

  const handleCreateBatch = async (e: FormEvent) => {
    e.preventDefault()
    setBusyAction(true)
    try {
      const created = await createAdminBatchApi({
        productId: newBatchProductId,
        producedQuantity: Math.max(50, parseInt(newBatchSize, 10) || 1500),
        oilSupplier: newBatchMillLot.trim() || 'Saurashtra Wood-Pressed Mill',
      })
      setShowNewBatchForm(false)
      setSelectedBatchId(String(created.id))
      await loadAdminWorkspace()
      onNotify(`Created batch ${String(created.batch_code)} in PENDING_TESTING`)
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Unable to create batch')
    } finally {
      setBusyAction(false)
    }
  }

  return (
    <main className="staff-page">
      <aside className="staff-sidebar">
        <div className="staff-brand">
          <button
            type="button"
            className="wordmark light"
            onClick={onBackToStore}
            aria-label="Return to storefront"
          >
            {BRAND_CONFIG.shortMark}
            <i aria-hidden="true">●</i>
          </button>
          <small>FEFO & OPS CONSOLE</small>
        </div>

        <nav aria-label="Operations sections">
          {STAFF_TABS.map((item) => (
            <button
              key={item}
              type="button"
              className={tab === item ? 'active' : ''}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="staff-sidebar-foot">
          <button type="button" className="staff-exit-btn" onClick={onBackToStore}>
            <Icon name="arrowLeft" size={14} /> Back to storefront
          </button>
          <button
            type="button"
            className="staff-exit-btn"
            onClick={() => {
              void logoutApi().catch(() => {})
              onSignedOut?.()
            }}
          >
            <Icon name="logout" size={14} /> Sign out ({profile.role})
          </button>
          <div className="staff-user">
            <div>{(profile.role || 'ST').slice(0, 2)}</div>
            <span>
              <b>{profile.phone}</b>
              <small>{profile.role}</small>
            </span>
          </div>
        </div>
      </aside>

      <section className="staff-content">
        <div className="staff-mobile-tabs" role="tablist" aria-label="Mobile operations sections">
          {STAFF_TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              className={tab === item ? 'active' : ''}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="staff-top">
          <div>
            <p className="eyebrow">
              LIVE DB CONSOLE · ROLE {profile.role} · FEFO / RBAC ACTIVE
            </p>
            <h1>{tab}</h1>
          </div>
          <div className="staff-top-actions">
            <button type="button" className="outline mobile-only-btn" onClick={onBackToStore}>
              <Icon name="arrowLeft" size={14} /> Storefront
            </button>
            <button
              type="button"
              className="primary small"
              onClick={() => {
                setTab('Batches')
                setShowNewBatchForm(true)
              }}
            >
              <Icon name="plus" size={15} /> Log batch
            </button>
          </div>
        </div>

        <div className="staff-metrics">
          <div>
            <span>Live GMV & AOV</span>
            <b className="tabular">
              {money(revenueRs)} · {money(aovRs)}
            </b>
            <small className="tabular">
              {totalOrdersCount} orders · {overview?.deliveredOrders ?? 0} delivered ·{' '}
              {overview?.highRtoRiskOrders ?? 0} high RTO
            </small>
          </div>
          <div>
            <span>Prepaid Share & Inventory</span>
            <b className="tabular">
              {prepaidPct}% Prepaid · {overview?.totalAvailablePouches ?? 0} packs
            </b>
            <small>
              {analytics?.profitability?.dataAvailable
                ? `CM1 ${money(Math.round((analytics.profitability.cm1Paise ?? 0) / 100))}`
                : analytics?.profitability?.note || 'COGS omitted (no fabricated margins)'}
            </small>
          </div>
          <div>
            <span>QR Telemetry & Shelf-Life</span>
            <b className="tabular">
              {qrCampaigns?.totalScans ?? qrScansCount} scans ·{' '}
              {qrCampaigns?.qrAttributedOrders ?? 0} QR orders
            </b>
            <small>
              {overview?.nearExpiryBatchesCount ?? fallbackBatches.length} near-expiry ·{' '}
              {overview?.lowStockProducts?.length ?? 0} low-stock SKUs
            </small>
          </div>
        </div>

        {rbacNotes[tab] && (
          <div className="cod-blocked-note mb-4" role="status">
            <Icon name="alert" size={16} />
            <span>RBAC 403 Notice: {rbacNotes[tab]}</span>
          </div>
        )}

        {(tab === 'Overview' || tab === 'Orders') && (
          <div className="staff-table-wrap">
            <div className="table-head">
              <div>
                <h2>
                  {tab === 'Overview'
                    ? 'Fulfillment & Shiprocket Queue'
                    : 'Orders, Carton Override & NDR Recovery'}
                </h2>
                <p>Live PostgreSQL orders with AWB booking, PDF labels, and RBAC audit trails.</p>
              </div>
              <div className="staff-table-tools">
                <div className="search-input-wrap compact">
                  <Icon name="search" size={14} />
                  <input
                    type="text"
                    inputMode="search"
                    placeholder="Order #, customer..."
                    aria-label="Search orders"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {tab === 'Orders' && (
              <div className="staff-filter-pills">
                {(['All', ...ADMIN_ORDER_STATUSES] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={statusFilter === st ? 'selected' : ''}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            <div className="staff-table">
              <div className="tr labels">
                <span>Order #</span>
                <span>Customer</span>
                <span>Method & AWB</span>
                <span>Total</span>
                <span>Status</span>
                <span />
              </div>
              {filteredOrders.map((o) => {
                const id = String(o.id)
                const user = o.users as { name?: string; phone?: string } | undefined
                const ship = Array.isArray(o.shipments)
                  ? (o.shipments[0] as Record<string, unknown> | undefined)
                  : undefined
                return (
                  <button
                    type="button"
                    className={`tr tr-btn ${selectedOrderId === id ? 'is-selected' : ''}`}
                    key={id}
                    onClick={() => setSelectedOrderId(id)}
                  >
                    <span className="tabular">{String(o.order_number || id)}</span>
                    <span>{user?.name || user?.phone || 'Customer'}</span>
                    <span className="tabular">
                      {String(o.payment_method)} · {ship?.awb_number ? String(ship.awb_number) : 'Unbooked'}
                    </span>
                    <span className="tabular">{money(Math.round(Number(o.total_paise ?? 0) / 100))}</span>
                    <span className="order-status status-preparing">{String(o.order_status)}</span>
                    <span className="tr-chevron">
                      <Icon name="chevron" size={16} />
                    </span>
                  </button>
                )
              })}
              {filteredOrders.length === 0 && (
                <div className="staff-empty-row">
                  {rbacNotes.Orders || 'No orders match that filter.'}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'Batches' && (
          <div className="staff-table-wrap">
            <div className="table-head">
              <div>
                <h2>FEFO Batch & Lab Passport Ledger</h2>
                <p>≥125d Q-Com Ready · ≥60d D2C Active · Quarantined / Pending QA gated.</p>
              </div>
              <button
                type="button"
                className="outline"
                onClick={() => setShowNewBatchForm((prev) => !prev)}
              >
                <Icon name="plus" size={14} /> Log co-packer batch
              </button>
            </div>

            {showNewBatchForm && (
              <form className="staff-inline-form" onSubmit={(e) => void handleCreateBatch(e)}>
                <label>
                  SKU
                  <select
                    value={newBatchProductId}
                    onChange={(e) => setNewBatchProductId(e.target.value)}
                  >
                    {catalogProducts.map((p) => (
                      <option key={p.skuCode} value={p.skuCode}>
                        {p.skuCode} · {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Produced Qty
                  <input
                    type="number"
                    min={50}
                    max={50000}
                    value={newBatchSize}
                    onChange={(e) => setNewBatchSize(e.target.value)}
                  />
                </label>
                <label>
                  Oil Mill Supplier
                  <input
                    value={newBatchMillLot}
                    onChange={(e) => setNewBatchMillLot(e.target.value)}
                  />
                </label>
                <div className="staff-inline-actions">
                  <button type="submit" className="primary small" disabled={busyAction}>
                    Create PENDING_TESTING
                  </button>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => setShowNewBatchForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="staff-table">
              <div className="tr labels">
                <span>Batch Code</span>
                <span>SKU & Oil Mill</span>
                <span>Best Before</span>
                <span>Avail / Rsvd</span>
                <span>Status</span>
                <span />
              </div>
              {adminBatches.map((b) => {
                const id = String(b.id)
                const prod = b.products as { name?: string; sku?: string } | undefined
                return (
                  <button
                    type="button"
                    className={`tr tr-btn ${selectedBatchId === id ? 'is-selected' : ''}`}
                    key={id}
                    onClick={() => setSelectedBatchId(id)}
                  >
                    <span className="tabular">{String(b.batch_code)}</span>
                    <span>
                      {prod?.name || prod?.sku} <small className="muted-inline">({String(b.oil_supplier)})</small>
                    </span>
                    <span className="tabular">{String(b.best_before_date).slice(0, 10)}</span>
                    <span className="tabular">
                      {String(b.available_quantity)} / {String(b.reserved_quantity)}
                    </span>
                    <span
                      className={`order-status ${
                        b.status === 'VERIFIED' ? 'status-delivered' : 'status-paid'
                      }`}
                    >
                      {String(b.status)}
                    </span>
                    <span className="tr-chevron">
                      <Icon name="chevron" size={16} />
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'Products' && (
          <div className="staff-table-wrap">
            <div className="table-head">
              <div>
                <h2>SKU Master & Live Batch Stock</h2>
                <p>Restock adds +25 pouches to earliest verified batch with full audit logging.</p>
              </div>
            </div>
            <div className="staff-table">
              <div className="tr labels">
                <span>SKU</span>
                <span>Oil & Pack</span>
                <span>Price (5% GST)</span>
                <span>Avail Stock</span>
                <span>Status</span>
                <span />
              </div>
              {(adminProducts.length > 0 ? adminProducts : catalogProducts).map((item) => {
                const raw = item as Record<string, unknown>
                const isDb = typeof raw.sku === 'string'
                const sku = isDb ? String(raw.sku) : String((item as Product).skuCode)
                const name = String(raw.name)
                const priceRs = isDb
                  ? Math.round(Number(raw.selling_price_paise ?? 0) / 100)
                  : (item as Product).price
                const batchesArr = isDb && Array.isArray(raw.product_batches)
                  ? (raw.product_batches as Record<string, unknown>[])
                  : adminBatches.filter((ab) => (ab.products as { sku?: string })?.sku === sku)
                const stock = isDb
                  ? batchesArr
                      .filter((b) => b.status === 'VERIFIED')
                      .reduce((s, b) => s + Number(b.available_quantity ?? 0), 0)
                  : (item as Product).stock
                const targetBatch = batchesArr.find((b) => b.status === 'VERIFIED') || batchesArr[0]
                return (
                  <div className="tr" key={sku}>
                    <span>
                      {name} <small className="muted-inline">({sku})</small>
                    </span>
                    <span>{isDb ? `${String(raw.oil_type)} · ${String(raw.pack_size)}` : `${(item as Product).oilType}`}</span>
                    <span className="tabular">{money(priceRs)}</span>
                    <span className={`order-status tabular ${stock < 60 ? 'status-paid' : 'status-delivered'}`}>
                      {stock} packs
                    </span>
                    <span>{String(raw.status || 'ACTIVE')}</span>
                    {targetBatch ? (
                      <button
                        type="button"
                        className="staff-mini-action"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true)
                          try {
                            await adjustInventoryApi({
                              batchId: String(targetBatch.id),
                              deltaQty: 25,
                              movementType: 'PRODUCTION_IN',
                              reason: `Console restock +25 on ${sku}`,
                            })
                            await loadAdminWorkspace()
                            onNotify(`Restocked +25 packs on batch ${String(targetBatch.batch_code)}`)
                          } catch (err) {
                            onNotify(err instanceof ApiError ? err.message : 'Restock failed')
                          } finally {
                            setBusyAction(false)
                          }
                        }}
                      >
                        +25
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'Complaints' && (
          <div className="staff-table-wrap">
            <div className="table-head">
              <div>
                <h2>Customer Complaints & Food-Safety Quarantine (§10.5)</h2>
                <p>Returned food is recorded as RETURN_UNSELLABLE — never auto-restocked.</p>
              </div>
            </div>
            <div className="staff-table">
              <div className="tr labels">
                <span>Order #</span>
                <span>Issue</span>
                <span>Description</span>
                <span>Status</span>
                <span>Action</span>
                <span />
              </div>
              {adminComplaints.map((c) => {
                const id = String(c.id)
                const ord = c.orders as { order_number?: string } | undefined
                const resolved = c.status === 'RESOLVED' || c.status === 'APPROVED'
                return (
                  <div className="tr" key={id}>
                    <span className="tabular">{ord?.order_number || String(c.order_id)}</span>
                    <span>{String(c.issue_type)}</span>
                    <span>{String(c.description)}</span>
                    <span className={`order-status ${resolved ? 'status-delivered' : 'status-paid'}`}>
                      {String(c.status)}
                    </span>
                    {!resolved ? (
                      <button
                        type="button"
                        className="outline compact"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true)
                          try {
                            const sampleBatch = adminBatches[0]
                            await resolveComplaintApi(id, {
                              status: 'RESOLVED',
                              resolutionNotes: 'QA verified — RETURN_UNSELLABLE quarantine logged & ₹65 credit issued',
                              creditPoints: 65,
                              returnedFoodProductId: sampleBatch ? String(sampleBatch.product_id) : undefined,
                              returnedBatchId: sampleBatch ? String(sampleBatch.id) : undefined,
                              returnedQty: sampleBatch ? 1 : undefined,
                            })
                            await loadAdminWorkspace()
                            onNotify(`Complaint ${id} resolved cleanly (RETURN_UNSELLABLE recorded)`)
                          } catch (err) {
                            onNotify(err instanceof ApiError ? err.message : 'Unable to resolve')
                          } finally {
                            setBusyAction(false)
                          }
                        }}
                      >
                        Resolve (RETURN_UNSELLABLE)
                      </button>
                    ) : (
                      <span>{String(c.resolution_notes || 'Closed')}</span>
                    )}
                    <span />
                  </div>
                )
              })}
              {adminComplaints.length === 0 && (
                <div className="staff-empty-row">
                  {rbacNotes.Complaints || 'No customer complaints filed yet.'}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'Q-Com & QR' && (
          <div className="staff-table-wrap">
            <div className="table-head">
              <div>
                <h2>QR Campaign Attribution & Quick-Commerce</h2>
                <p>Live PostgreSQL scan counts and QR-to-D2C order conversions.</p>
              </div>
            </div>
            <div className="qcom-stats-grid">
              <div>
                <span>Total QR Scans</span>
                <b className="tabular">{qrCampaigns?.totalScans ?? qrScansCount}</b>
                <small>{qrCampaigns?.uniqueScans ?? 0} unique anonymous sessions</small>
              </div>
              <div>
                <span>QR-Attributed Orders</span>
                <b className="tabular">{qrCampaigns?.qrAttributedOrders ?? 0}</b>
                <small>{qrCampaigns?.conversionPct ?? 0}% scan conversion</small>
              </div>
              <div>
                <span>Coupon Redemptions</span>
                <b className="tabular">{qrCampaigns?.couponRedemptionsCount ?? 0}</b>
                <small>
                  Revenue: {money(Math.round((qrCampaigns?.qrAttributedRevenuePaise ?? 0) / 100))}
                </small>
              </div>
            </div>

            {qrCampaigns && (
              <div className="staff-table">
                <div className="tr labels">
                  <span>Batch Code</span>
                  <span>Scans Recorded</span>
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                {Object.entries(qrCampaigns.scansByBatch).map(([code, count]) => (
                  <div className="tr" key={code}>
                    <span className="tabular">{code}</span>
                    <span className="tabular">{count} scans</span>
                    <button
                      type="button"
                      className="link-inline"
                      onClick={() => onTraceBatch(code)}
                    >
                      Open Passport →
                    </button>
                    <span />
                    <span />
                    <span />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'Audit Logs' && (
          <div className="staff-table-wrap">
            <div className="table-head">
              <div>
                <h2>Immutable RBAC Audit Trail</h2>
                <p>Every order update, carton override, batch release, and complaint resolution.</p>
              </div>
              <button
                type="button"
                className="outline compact"
                onClick={() => void loadAdminWorkspace()}
              >
                Refresh Logs
              </button>
            </div>
            <div className="staff-table">
              <div className="tr labels">
                <span>Action</span>
                <span>Actor Role</span>
                <span>Entity</span>
                <span>Time</span>
                <span />
                <span />
              </div>
              {auditLogs.map((log) => {
                const actor = log.users as { phone?: string; role?: string } | undefined
                return (
                  <div className="tr" key={String(log.id)}>
                    <span className="tabular"><b>{String(log.action)}</b></span>
                    <span>
                      {actor?.role || 'SYSTEM'} <small className="muted-inline">({actor?.phone || ''})</small>
                    </span>
                    <span className="tabular">
                      {String(log.entity_type)} · {String(log.entity_id).slice(0, 14)}
                    </span>
                    <span className="tabular">
                      {new Date(String(log.created_at)).toLocaleString('en-IN')}
                    </span>
                    <span />
                    <span />
                  </div>
                )
              })}
              {auditLogs.length === 0 && (
                <div className="staff-empty-row">
                  {rbacNotes['Audit Logs'] || 'No audit entries yet.'}
                </div>
              )}
            </div>
          </div>
        )}

        {selectedOrder && (
          <div className="staff-inspector" role="region" aria-label="Order details">
            <div className="staff-inspector-head">
              <div>
                <p className="eyebrow tabular">
                  ORDER {String(selectedOrder.order_number)} · {String(selectedOrder.payment_method)}{' '}
                  ({String(selectedOrder.payment_status)})
                </p>
                <h3>
                  {(selectedOrder.users as { name?: string })?.name || 'Customer'} · RTO Score{' '}
                  {String(selectedOrder.rto_risk_score)}
                </h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSelectedOrderId(null)}
                aria-label="Close order inspector"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="inspector-status-row">
              <span>Status:</span>
              {ADMIN_ORDER_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={busyAction}
                  className={selectedOrder.order_status === st ? 'selected' : ''}
                  onClick={async () => {
                    setBusyAction(true)
                    try {
                      await updateAdminOrderStatusApi(String(selectedOrder.id), st)
                      await loadAdminWorkspace()
                      onNotify(`Order ${String(selectedOrder.order_number)} marked ${st}`)
                    } catch (err) {
                      onNotify(err instanceof ApiError ? err.message : 'Status update failed')
                    } finally {
                      setBusyAction(false)
                    }
                  }}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="inspector-status-row mt-2">
              <span>Shiprocket & Carton Override:</span>
              <select
                value={overrideCartonCode}
                onChange={(e) => setOverrideCartonCode(e.target.value)}
                aria-label="Carton Override"
              >
                <option value="">Auto-Match 5-Ply Carton</option>
                <option value="CARTON_1KG">Override: CARTON_1KG</option>
                <option value="CARTON_2KG_A">Override: CARTON_2KG_A</option>
                <option value="CARTON_3KG">Override: CARTON_3KG</option>
              </select>
              <button
                type="button"
                className="primary small"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true)
                  try {
                    const booked = await bookShipmentApi({
                      orderId: String(selectedOrder.id),
                      overrideCartonCode: overrideCartonCode || undefined,
                    })
                    await loadAdminWorkspace()
                    onNotify(
                      `AWB ${booked.shipment.awb_number} booked (${booked.cartonMatch?.selectedCarton?.code || '5-PLY'}${booked.cartonMatch?.wasOverridden ? ' OVERRIDDEN' : ''})`,
                    )
                  } catch (err) {
                    onNotify(err instanceof ApiError ? err.message : 'Shipment booking failed')
                  } finally {
                    setBusyAction(false)
                  }
                }}
              >
                Book Shipment & Generate AWB
              </button>
              {Array.isArray(selectedOrder.shipments) &&
                (selectedOrder.shipments[0] as { id?: string } | undefined)?.id && (
                  <button
                    type="button"
                    className="outline compact"
                    onClick={async () => {
                      const shId = String(
                        (selectedOrder.shipments as { id: string }[])[0].id,
                      )
                      const blob = await downloadShipmentLabelPdfApi(shId)
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = `MORO-Label-${shId}.pdf`
                      document.body.appendChild(a)
                      a.click()
                      a.remove()
                      URL.revokeObjectURL(url)
                    }}
                  >
                    Download Shipping Label PDF
                  </button>
                )}
              <button
                type="button"
                className="outline compact"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true)
                  try {
                    await triggerNdrReattemptApi(String(selectedOrder.id))
                    await loadAdminWorkspace()
                    onNotify('NDR WhatsApp reattempt triggered')
                  } catch (err) {
                    onNotify(err instanceof ApiError ? err.message : 'NDR failed')
                  } finally {
                    setBusyAction(false)
                  }
                }}
              >
                Trigger NDR Reattempt
              </button>
            </div>
          </div>
        )}

        {selectedBatch && (
          <div className="staff-inspector" role="region" aria-label="Batch details">
            <div className="staff-inspector-head">
              <div>
                <p className="eyebrow tabular">
                  BATCH {String(selectedBatch.batch_code)} · {String(selectedBatch.oil_supplier)}
                </p>
                <h3>
                  {(selectedBatch.products as { name?: string })?.name} · Avail{' '}
                  {String(selectedBatch.available_quantity)}
                </h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSelectedBatchId(null)}
                aria-label="Close batch inspector"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="inspector-status-row">
              <button
                type="button"
                className="primary small"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true)
                  try {
                    await recordBatchLabReportApi(String(selectedBatch.id), {
                      laboratoryName: 'Eurofins NABL Bangalore (Demo)',
                      reportReference: `TC-8412-${Date.now().toString().slice(-4)}`,
                      testingDate: new Date().toISOString().slice(0, 10),
                      reportFileUrl: `https://cdn.moro.in/lab/${String(selectedBatch.batch_code)}.pdf`,
                      testResults: { palmOilDetectedPct: 0.0, peroxideValueMeq: 1.8, aflatoxinPpb: 0.9 },
                      isSampleReport: true,
                      approveBatch: true,
                    })
                    await loadAdminWorkspace()
                    onNotify(`Approved sample lab report & VERIFIED ${String(selectedBatch.batch_code)}`)
                  } catch (err) {
                    onNotify(err instanceof ApiError ? err.message : 'Lab approval failed')
                  } finally {
                    setBusyAction(false)
                  }
                }}
              >
                Approve Lab Report (Verify Batch)
              </button>
              <button
                type="button"
                className="outline compact"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true)
                  try {
                    await adjustInventoryApi({
                      batchId: String(selectedBatch.id),
                      deltaQty: 25,
                      movementType: 'ADJUSTMENT',
                      reason: 'Manual +25 audit count',
                    })
                    await loadAdminWorkspace()
                  } catch (err) {
                    onNotify(err instanceof ApiError ? err.message : 'Adjust failed')
                  } finally {
                    setBusyAction(false)
                  }
                }}
              >
                +25 Stock
              </button>
              <button
                type="button"
                className="outline compact"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true)
                  try {
                    await adjustInventoryApi({
                      batchId: String(selectedBatch.id),
                      deltaQty: -5,
                      movementType: 'QUARANTINE',
                      reason: 'QA quarantine sample hold',
                    })
                    await loadAdminWorkspace()
                  } catch (err) {
                    onNotify(err instanceof ApiError ? err.message : 'Quarantine failed')
                  } finally {
                    setBusyAction(false)
                  }
                }}
              >
                Quarantine Batch
              </button>
              <button
                type="button"
                className="outline compact"
                onClick={() => setQrModalBatchCode(String(selectedBatch.batch_code))}
              >
                Generate Live Batch QR
              </button>
              <button
                type="button"
                className="link-inline"
                onClick={() => onTraceBatch(String(selectedBatch.batch_code))}
              >
                Open Public Passport →
              </button>
            </div>
          </div>
        )}

        {qrModalBatchCode && (
          <div
            className="modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setQrModalBatchCode(null)
            }}
          >
            <div className="qr-gen-modal" role="dialog" aria-modal="true" aria-label="Batch QR Stamp">
              <div className="staff-inspector-head">
                <div>
                  <span className="eyebrow">CO-PACKER POUCH STAMP (LIVE API QR)</span>
                  <h3 className="tabular">{qrModalBatchCode}</h3>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setQrModalBatchCode(null)}
                  aria-label="Close QR modal"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
              <div className="qr-vector-preview">
                {qrSvgMarkup ? (
                  <div
                    className="qr-live-svg"
                    dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                  />
                ) : (
                  <p>Generating scannable QR SVG…</p>
                )}
                <p className="tabular">
                  {window.location.origin}/#/verify/{qrModalBatchCode}
                </p>
              </div>
              <button
                type="button"
                className="primary wide"
                disabled={!qrSvgMarkup}
                onClick={() => {
                  const blob = new Blob([qrSvgMarkup], { type: 'image/svg+xml' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `MORO-QR-${qrModalBatchCode}.svg`
                  document.body.appendChild(a)
                  a.click()
                  a.remove()
                  URL.revokeObjectURL(url)
                  onNotify(`Exported print-ready vector QR for ${qrModalBatchCode}`)
                  setQrModalBatchCode(null)
                }}
              >
                Export Print-Ready SVG
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}

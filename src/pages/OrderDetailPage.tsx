import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import {
  cancelOrderApi,
  downloadOrderInvoicePdfApi,
  getOrderDetailApi,
  mapServerOrderToUiRecord,
} from '../api/orders'
import { Icon } from '../components/Icons'
import { BRAND_CONFIG } from '../config/brand.config'
import { money } from '../data/moroData'
import type { OrderRecord, OrderStatus, Page } from '../types'

const TIMELINE_STEPS: { status: OrderStatus; title: string }[] = [
  { status: 'Paid', title: 'Confirmed' },
  { status: 'Preparing', title: 'FEFO Batch Picked' },
  { status: 'Dispatched', title: '5-Ply Packed & In Transit' },
  { status: 'Delivered', title: 'Delivered' },
]

export function OrderDetailPage({
  order,
  orderLookupId,
  go,
  onTraceBatch,
  onOrderUpdated,
}: {
  order: OrderRecord | null
  orderLookupId?: string
  go: (page: Page) => void
  onTraceBatch: (code: string) => void
  onOrderUpdated?: (updated: OrderRecord) => void
}) {
  const [liveOrder, setLiveOrder] = useState<OrderRecord | null>(order)
  const [loading, setLoading] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionNote, setActionNote] = useState('')

  useEffect(() => {
    setLiveOrder(order)
  }, [order])

  useEffect(() => {
    const targetId = order?.serverId || order?.id || orderLookupId
    if (!targetId) return
    let active = true
    setLoading(true)
    getOrderDetailApi(targetId)
      .then((raw) => {
        if (!active) return
        const mapped = mapServerOrderToUiRecord(raw)
        setLiveOrder(mapped)
        onOrderUpdated?.(mapped)
      })
      .catch(() => {
        // Retain passed order snapshot if unauthenticated or local demo order
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [order?.serverId, order?.id, orderLookupId, onOrderUpdated])

  if (!liveOrder) {
    return (
      <main className="page">
        <div className="empty-panel">
          <h1>{loading ? 'Loading order...' : 'Order not found.'}</h1>
          <p>Return to your account to view active orders and tracking timelines.</p>
          <button type="button" className="primary" onClick={() => go('account')}>
            Back to My Account
          </button>
        </div>
      </main>
    )
  }

  const currentIdx = TIMELINE_STEPS.findIndex((s) => s.status === liveOrder.status)
  const isCancelled = liveOrder.backendStatus === 'CANCELLED'
  const canCancel =
    Boolean(liveOrder.serverId) &&
    !isCancelled &&
    (liveOrder.backendStatus === 'ORDER_PLACED' ||
      liveOrder.backendStatus === 'PAYMENT_CONFIRMED' ||
      liveOrder.backendStatus === 'PROCESSING')

  const handleDownloadInvoice = async () => {
    setActionError('')
    setActionNote('')
    setDownloadingPdf(true)
    try {
      const targetId = liveOrder.serverId || liveOrder.id
      const blob = await downloadOrderInvoicePdfApi(targetId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `MORO-GST-Invoice-${liveOrder.id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setActionNote('5% GST Tax Invoice PDF downloaded.')
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Sign in with your order phone to download official PDF invoice.',
      )
    } finally {
      setDownloadingPdf(false)
    }
  }

  const handleCancelOrder = async () => {
    if (!liveOrder.serverId) return
    setActionError('')
    setActionNote('')
    setCancelling(true)
    try {
      await cancelOrderApi(liveOrder.serverId, 'Customer cancelled from order tracking page')
      const refreshed = await getOrderDetailApi(liveOrder.serverId)
      const mapped = mapServerOrderToUiRecord(refreshed)
      setLiveOrder(mapped)
      onOrderUpdated?.(mapped)
      setActionNote('Order cancelled and FEFO batch allocations released.')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to cancel order')
    } finally {
      setCancelling(false)
    }
  }

  return (
    <main className="page order-detail-page">
      <button type="button" className="back-link" onClick={() => go('account')}>
        <Icon name="arrowLeft" size={14} /> Back to My Account
      </button>

      <div className="order-detail-head">
        <div>
          <p className="eyebrow tabular">
            ORDER {liveOrder.id} · PLACED {liveOrder.placedOn}
            {liveOrder.invoiceNumber ? ` · INV ${liveOrder.invoiceNumber}` : ''}
          </p>
          <h1>Track & 5% GST Invoice</h1>
        </div>
        <div className="claim-actions">
          <span className={`status status-${liveOrder.status.toLowerCase()}`}>
            <i aria-hidden="true" /> {isCancelled ? 'Cancelled' : liveOrder.status}
          </span>
          {liveOrder.serverId && (
            <button
              type="button"
              className="primary small"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadInvoice()}
            >
              {downloadingPdf ? 'Generating PDF…' : 'Download 5% GST Invoice PDF'}
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              className="outline compact"
              disabled={cancelling}
              onClick={() => void handleCancelOrder()}
            >
              {cancelling ? 'Cancelling…' : 'Cancel Order'}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <p className="checkout-submit-err" role="alert">
          {actionError}
        </p>
      )}
      {actionNote && (
        <p className="dev-otp-hint" role="status">
          {actionNote}
        </p>
      )}

      <div className="order-detail-timeline">
        <div className="order-progress five-step">
          <div className="done">
            <i aria-hidden="true" />
            <span>Confirmed</span>
          </div>
          {TIMELINE_STEPS.map((step, idx) => {
            const cls =
              idx < currentIdx ? 'done' : idx === currentIdx ? 'active' : ''
            return (
              <div key={step.status} className={cls}>
                <i aria-hidden="true" />
                <span>{step.title}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="order-detail-grid">
        <section className="order-detail-card">
          <h2>Inside Your 5-Ply Carton</h2>
          <p className="order-detail-items">{liveOrder.itemDetails}</p>
          <p className="tabular order-detail-meta">
            Carton: <b>{liveOrder.cartonCode}</b> ({liveOrder.cartonDims}) · Shipped via{' '}
            {liveOrder.deliveryMethod}
          </p>
          <p className="order-detail-meta">Deliver to: {liveOrder.address}</p>

          <div className="allocated-batches-block">
            <span>FEFO Allocated Batches (Tap to Verify Lab):</span>
            <div className="batch-chips-row">
              {(liveOrder.allocatedBatches.length > 0
                ? liveOrder.allocatedBatches
                : ['MRO-2611-MAS01']
              ).map((code) => (
                <button
                  key={code}
                  type="button"
                  className="batch-chip tabular"
                  onClick={() => onTraceBatch(code)}
                >
                  {code} →
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="order-detail-card">
          <h2>Tax Invoice (5% GST · HSN 21069099)</h2>
          <p className="tabular order-detail-meta">
            Supplier GSTIN: {BRAND_CONFIG.gstin} · FSSAI: {BRAND_CONFIG.fssaiRelabellerNo}
          </p>
          <div className="totals">
            <p>
              <span>Subtotal</span>
              <b className="tabular">{money(liveOrder.subtotal)}</b>
            </p>
            {liveOrder.discount > 0 && (
              <p className="text-sage">
                <span>Promo discount</span>
                <b className="tabular">−{money(liveOrder.discount)}</b>
              </p>
            )}
            {liveOrder.prepaidDiscount > 0 && (
              <p className="text-sage">
                <span>Prepaid UPI discount</span>
                <b className="tabular">−{money(liveOrder.prepaidDiscount)}</b>
              </p>
            )}
            <p>
              <span>Shipping</span>
              <b className="tabular">
                {liveOrder.deliveryFee === 0 ? 'FREE' : money(liveOrder.deliveryFee)}
              </b>
            </p>
            {liveOrder.codFee > 0 && (
              <p>
                <span>COD handling fee</span>
                <b className="tabular">{money(liveOrder.codFee)}</b>
              </p>
            )}
            <p className="gst-line">
              <span>
                {liveOrder.igst > 0 ? 'IGST (5.0%)' : 'CGST (2.5%) + SGST (2.5%)'}
              </span>
              <b className="tabular">
                {liveOrder.igst > 0
                  ? `₹${liveOrder.igst.toFixed(2)}`
                  : `₹${liveOrder.cgst.toFixed(2)} + ₹${liveOrder.sgst.toFixed(2)}`}
              </b>
            </p>
            <p className="total">
              <span>Total Paid ({liveOrder.paymentMode})</span>
              <b className="tabular">{money(liveOrder.total)}</b>
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}

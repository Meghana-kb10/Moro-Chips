import type { CodRiskTier, OrderRecord, OrderStatus } from '../types'
import type { ServerCartLine } from './boxes'
import { apiFetch, apiFetchBlob } from './client'

export interface CheckoutAddressPayload {
  addressId?: string
  recipientName?: string
  phone?: string
  addressLine?: string
  city?: string
  state?: string
  stateCode?: string
  pincode?: string
  landmark?: string
}

export interface ServerCodEvalResponse {
  score: number
  riskTier: CodRiskTier
  codAllowed: boolean
  partialCodRequired: boolean
  etaDays: string
  city: string
  state: string
  stateCode: string
  addressQualityScore: number
  addressWarnings: string[]
  outcome: string
  codFeePaise: number
  partialPrepaidDepositPaise: number
}

export interface ServerPaymentSession {
  paymentId: string
  orderId?: string
  orderNumber?: string
  amountPaise?: number
  provider?: string
  providerOrderId?: string
  mode?: string
  paymentSessionId?: string
  status: string
  alreadyPaid?: boolean
}

function mapBackendStatusToUi(status: string): OrderStatus {
  if (status === 'DELIVERED') return 'Delivered'
  if (status === 'SHIPPED') return 'Dispatched'
  if (status === 'PROCESSING' || status === 'PACKED') return 'Preparing'
  return 'Paid'
}

function mapBackendPayMethodToUi(method: string): OrderRecord['paymentMode'] {
  if (method === 'CARD') return 'Card'
  if (method === 'COD') return 'Verified COD'
  if (method === 'PARTIAL_COD') return 'Partial COD'
  return 'UPI Intent'
}

export function mapServerOrderToUiRecord(raw: Record<string, unknown>): OrderRecord {
  const addr = (raw.shipping_address_snapshot || {}) as Record<string, string>
  const items = Array.isArray(raw.order_items) ? (raw.order_items as Record<string, unknown>[]) : []
  const shipments = Array.isArray(raw.shipments) ? (raw.shipments as Record<string, unknown>[]) : []
  const shipment = shipments[0] || null
  const rtoScore = Number(raw.rto_risk_score ?? 15)
  const codRiskTier: CodRiskTier = rtoScore >= 70 ? 'High' : rtoScore >= 40 ? 'Medium' : 'Low'

  let pouchCount = 0
  const itemParts: string[] = []
  const batchSet = new Set<string>()

  for (const oi of items) {
    const qty = Number(oi.quantity ?? 1)
    pouchCount += qty
    const prod = oi.products as { name?: string } | undefined
    if (prod?.name) itemParts.push(`${prod.name} × ${qty}`)
    const allocs = Array.isArray(oi.batch_allocations)
      ? (oi.batch_allocations as Record<string, unknown>[])
      : []
    for (const al of allocs) {
      const b = al.product_batches as { batch_code?: string } | undefined
      if (b?.batch_code) batchSet.add(b.batch_code)
    }
  }

  const totalRs = Number(raw.total_paise ?? 0) / 100
  const taxRs = Number(raw.tax_paise ?? 0) / 100
  const gstType = String(raw.gst_type ?? 'CGST+SGST')
  const isIgst = gstType === 'IGST'

  const createdAt = raw.created_at ? new Date(String(raw.created_at)) : new Date()
  const placedOn = createdAt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  return {
    id: String(raw.order_number || raw.id),
    serverId: String(raw.id),
    invoiceNumber: raw.invoice_number ? String(raw.invoice_number) : undefined,
    backendStatus: String(raw.order_status || 'ORDER_PLACED'),
    paymentStatus: String(raw.payment_status || 'PENDING'),
    shipmentId: shipment?.id ? String(shipment.id) : undefined,
    awbNumber: shipment?.awb_number ? String(shipment.awb_number) : undefined,
    customerName: addr.recipientName || 'MORO Customer',
    customerPhone: addr.phone || '+91 9900000010',
    customerEmail: addr.email || '',
    placedOn,
    itemsSummary: `${pouchCount} packs · ${String((shipment?.carton_specs as { code?: string } | undefined)?.code || 'CARTON_2KG_A')}`,
    pouchCount,
    itemDetails: itemParts.join('; ') || `${pouchCount} packs`,
    subtotal: Number(raw.subtotal_paise ?? 0) / 100,
    deliveryFee: Number(raw.shipping_paise ?? 0) / 100,
    codFee: Number(raw.cod_fee_paise ?? 0) / 100,
    discount: Number(raw.discount_paise ?? 0) / 100,
    prepaidDiscount: 0,
    creditsUsed: 0,
    cgst: isIgst ? 0 : Number((taxRs / 2).toFixed(2)),
    sgst: isIgst ? 0 : Number((taxRs / 2).toFixed(2)),
    igst: isIgst ? Number(taxRs.toFixed(2)) : 0,
    total: totalRs,
    cogs: 0,
    freightCost: shipment?.shipping_charge_paise ? Number(shipment.shipping_charge_paise) / 100 : 0,
    paymentMode: mapBackendPayMethodToUi(String(raw.payment_method || 'UPI')),
    codRiskTier,
    cartonCode: String((shipment?.carton_specs as { code?: string } | undefined)?.code || 'CARTON_2KG_A'),
    cartonDims: shipment?.carton_specs
      ? `${(shipment.carton_specs as { length?: number }).length ?? 26} × ${(shipment.carton_specs as { width?: number }).width ?? 20} × ${(shipment.carton_specs as { height?: number }).height ?? 16} cm`
      : '26 × 20 × 16 cm',
    allocatedBatches: Array.from(batchSet),
    status: mapBackendStatusToUi(String(raw.order_status || 'ORDER_PLACED')),
    ndrTriggered: Boolean(shipment?.ndr_status),
    deliveryMethod: shipment?.courier_name
      ? `${String(shipment.courier_name)} (AWB ${String(shipment.awb_number || '')})`
      : '5-Ply Crush-Proof Dispatch',
    address: [addr.addressLine, addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
    stateCode: String(addr.stateCode || 'KA'),
  }
}

export async function validateCheckoutApi(payload: {
  items: ServerCartLine[]
  address: CheckoutAddressPayload
  couponCode?: string | null
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD'
  creditsToUsePaise?: number
}) {
  return apiFetch<Record<string, unknown>>('/api/checkout/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function evaluateCodApi(payload: {
  pincode: string
  street: string
  orderTotalPaise: number
}) {
  return apiFetch<ServerCodEvalResponse>('/api/cod/evaluate', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function placeOrderApi(payload: {
  items: ServerCartLine[]
  address: CheckoutAddressPayload
  couponCode?: string | null
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD'
  creditsToUsePaise?: number
  qrSourceBatchCode?: string
  idempotencyKey?: string
}) {
  return apiFetch<{ order: Record<string, unknown>; deduplicated: boolean }>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function listOrdersApi() {
  return apiFetch<Record<string, unknown>[]>('/api/orders')
}

export async function getOrderDetailApi(id: string) {
  return apiFetch<Record<string, unknown>>(`/api/orders/${encodeURIComponent(id)}`)
}

export async function cancelOrderApi(orderId: string, reason: string) {
  return apiFetch<Record<string, unknown>>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export async function downloadOrderInvoicePdfApi(orderId: string): Promise<Blob> {
  return apiFetchBlob(`/api/orders/${encodeURIComponent(orderId)}/invoice.pdf`)
}

export async function confirmCodOrderApi(orderId: string) {
  return apiFetch<Record<string, unknown>>(`/api/orders/${encodeURIComponent(orderId)}/cod-confirm`, {
    method: 'POST',
  })
}

export async function createPaymentSessionApi(orderId: string) {
  return apiFetch<ServerPaymentSession>('/api/payments/create', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  })
}

export async function simulatePaymentSandboxApi(
  paymentId: string,
  outcome: 'SUCCESSFUL' | 'FAILED',
) {
  return apiFetch<{ processed: boolean; status: string; orderId: string }>(
    `/api/payments/${encodeURIComponent(paymentId)}/sandbox-simulate`,
    {
      method: 'POST',
      body: JSON.stringify({ outcome }),
    },
  )
}

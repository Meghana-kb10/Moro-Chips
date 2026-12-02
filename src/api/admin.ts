import { apiFetch, apiFetchBlob } from './client'

export interface AdminOverviewResponse {
  revenuePaise: number
  totalOrders: number
  pendingOrders: number
  deliveredOrders: number
  cancelledOrders: number
  codOrders: number
  highRtoRiskOrders: number
  aovPaise: number
  totalCustomers: number
  repeatCustomers: number
  totalAvailablePouches: number
  lowStockProducts: { id: string; name: string; sku: string; low_stock_threshold: number }[]
  nearExpiryBatchesCount: number
}

export interface AdminAnalyticsResponse {
  sales: { totalRevenuePaise: number; totalOrders: number; aovPaise: number }
  inventory: { availablePouches: number; quarantinedPouches: number }
  customer: { totalCustomers: number; repeatCustomers: number }
  operations: { codPct: number; deliverySuccessPct: number; rtoPct: number }
  profitability: {
    dataAvailable: boolean
    note?: string
    cm1Paise?: number
    cm2Paise?: number
    cm3Paise?: number
  }
}

export interface AdminQrCampaignsResponse {
  totalScans: number
  uniqueScans: number
  scansByBatch: Record<string, number>
  scansByCampaign: Record<string, number>
  qrAttributedOrders: number
  qrAttributedRevenuePaise: number
  couponRedemptionsCount: number
  conversionPct: number
}

export async function fetchAdminOverview() {
  return apiFetch<AdminOverviewResponse>('/api/admin/overview')
}

export async function fetchAdminAnalytics() {
  return apiFetch<AdminAnalyticsResponse>('/api/admin/analytics')
}

export async function fetchAdminOrders(status?: string, search?: string) {
  const qs = new URLSearchParams()
  if (status && status !== 'All') qs.set('status', status)
  if (search) qs.set('search', search)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<Record<string, unknown>[]>(`/api/admin/orders${suffix}`)
}

export async function updateAdminOrderStatusApi(
  orderId: string,
  nextStatus:
    | 'PAYMENT_CONFIRMED'
    | 'PROCESSING'
    | 'PACKED'
    | 'SHIPPED'
    | 'OUT_FOR_DELIVERY'
    | 'DELIVERED'
    | 'CANCELLED',
  note?: string,
) {
  return apiFetch<Record<string, unknown>>(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ nextStatus, note }),
  })
}

export async function bookShipmentApi(payload: {
  orderId: string
  overrideCartonCode?: string
  courierName?: string
}) {
  return apiFetch<{
    shipment: { id: string; awb_number: string; courier_name: string }
    cartonMatch: {
      selectedCarton: { code: string }
      recommendedCartonCode: string
      wasOverridden: boolean
    }
  }>('/api/admin/shipments', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function downloadShipmentLabelPdfApi(shipmentId: string) {
  return apiFetchBlob(`/api/shipments/${encodeURIComponent(shipmentId)}/label.pdf`)
}

export async function triggerNdrReattemptApi(orderId: string) {
  return apiFetch<{ orderId: string; status: string }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/ndr-reattempt`,
    { method: 'POST' },
  )
}

export async function fetchAdminBatches() {
  return apiFetch<Record<string, unknown>[]>('/api/admin/batches')
}

export async function createAdminBatchApi(payload: {
  productId: string
  batchCode?: string
  producedQuantity: number
  oilSupplier: string
  oilLotNumber?: string
  bestBeforeDays?: number
}) {
  return apiFetch<Record<string, unknown>>('/api/admin/batches', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function recordBatchLabReportApi(
  batchId: string,
  payload: {
    laboratoryName: string
    reportReference: string
    testingDate: string
    reportFileUrl: string
    testResults: Record<string, unknown>
    isSampleReport?: boolean
    approveBatch?: boolean
  },
) {
  return apiFetch<Record<string, unknown>>(
    `/api/admin/batches/${encodeURIComponent(batchId)}/lab-reports`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export async function adjustInventoryApi(payload: {
  batchId: string
  deltaQty: number
  movementType: 'PRODUCTION_IN' | 'ADJUSTMENT' | 'DAMAGE' | 'QUARANTINE'
  reason: string
}) {
  return apiFetch<Record<string, unknown>>('/api/admin/inventory/adjust', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function fetchAdminProducts() {
  return apiFetch<Record<string, unknown>[]>('/api/admin/products')
}

export async function fetchAdminComplaints() {
  return apiFetch<Record<string, unknown>[]>('/api/admin/complaints')
}

export async function resolveComplaintApi(
  id: string,
  payload: {
    status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'RESOLVED'
    resolutionNotes: string
    creditPoints?: number
    returnedFoodProductId?: string
    returnedBatchId?: string
    returnedQty?: number
  },
) {
  return apiFetch<Record<string, unknown>>(
    `/api/admin/complaints/${encodeURIComponent(id)}/resolve`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  )
}

export async function fetchQrCampaignsApi() {
  return apiFetch<AdminQrCampaignsResponse>('/api/admin/qr-campaigns')
}

export async function fetchAuditLogsApi() {
  return apiFetch<Record<string, unknown>[]>('/api/admin/audit-logs')
}

export async function fetchBatchQrSvgApi(batchCode: string): Promise<string> {
  const blob = await apiFetchBlob(`/api/batches/${encodeURIComponent(batchCode)}/qr?format=svg`)
  return blob.text()
}

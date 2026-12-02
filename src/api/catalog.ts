import { apiFetch } from './client'

export interface BackendProductSummary {
  id: string
  sku: string
  slug: string
  name: string
  sellingPricePaise: number
  availableStock: number
  latestBatch?: {
    batchCode: string
    bestBeforeDate?: string
    daysRemaining?: number
    isSampleReport: boolean
  } | null
}

export interface PincodeServiceabilityResponse {
  serviceable: boolean
  pincode: string
  city: string
  state: string
  stateCode: string
  etaDays: string
  codEligible: boolean
  estimatedFreightPaise: number
  recommendedCourier: string
}

export async function fetchLiveCatalog(params?: Record<string, string | boolean>) {
  const qs = new URLSearchParams()
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== false) qs.set(k, String(v))
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<{ items: BackendProductSummary[]; pagination: { total: number } }>(
    `/api/products${suffix}`,
  )
}

export async function fetchProductDetail(slug: string) {
  return apiFetch<
    BackendProductSummary & {
      activeBatch?: {
        id: string
        batchCode: string
        bestBeforeDate: string
        daysRemaining: number
        oilSupplier: string
        oilLotNumber: string
        status: string
      } | null
      isSampleReport?: boolean
    }
  >(`/api/products/${encodeURIComponent(slug)}`)
}

export async function checkPincodeServiceabilityApi(pincode: string, weightG = 1000) {
  const qs = new URLSearchParams({ pincode, weightG: String(weightG) })
  return apiFetch<PincodeServiceabilityResponse>(`/api/shipments/serviceability?${qs.toString()}`)
}

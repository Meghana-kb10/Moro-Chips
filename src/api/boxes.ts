import type { CartItem, Product } from '../types'
import { apiFetch } from './client'

export interface ServerCartLine {
  kind: 'pouch' | 'box'
  skuOrId?: string
  quantity: number
  tierCode?: string
  items?: { skuOrId: string; quantity: number }[]
}

export interface BoxQuoteResponse {
  tierCode: string
  requiredPackCount: number
  selectedPackCount: number
  isComplete: boolean
  isValid: boolean
  stockErrors: string[]
  fragilityWarning: boolean
  nudgeMessage: string | null
  pricing: {
    mrpSubtotalPaise: number
    tierDiscountPaise: number
    netBoxPaise: number
    shippingPaise: number
    payablePaise: number
    freeShippingUnlocked: boolean
    freeGiftUnlocked: boolean
  }
  volumetric: {
    cartonCode: string
    cartonDims: string
    deadWeightKg: number
    volKg: number
    billedKg: number
  }
}

export interface CartValidationResponse {
  valid: boolean
  errors: string[]
  appliedCoupon: string | null
  subtotalPaise: number
  discountPaise: number
  prepaidDiscountPaise: number
  prepaidStackBlocked?: boolean
  shippingPaise: number
  totalPaise: number
  freeGiftTitle: string | null
  totalVolumeCm3?: number
  deadWeightKg?: number
  gst: {
    gstPaise: number
    cgstPaise: number
    sgstPaise: number
    igstPaise: number
    isIntraState: boolean
  }
}

export function cartItemsToServerLines(items: CartItem[], products: Product[]): ServerCartLine[] {
  const byId = new Map(products.map((p) => [p.id, p]))
  const lines: ServerCartLine[] = []
  for (const item of items) {
    if (item.kind === 'pouch') {
      const p = byId.get(item.productId)
      if (!p) continue
      lines.push({
        kind: 'pouch',
        skuOrId: p.skuCode,
        quantity: item.quantity,
      })
    } else {
      const boxItems = Object.entries(item.counts)
        .filter(([, qty]) => qty > 0)
        .map(([pid, qty]) => {
          const p = byId.get(Number(pid))
          return p ? { skuOrId: p.skuCode, quantity: qty } : null
        })
        .filter((x): x is { skuOrId: string; quantity: number } => x !== null)
      if (boxItems.length === 0) continue
      lines.push({
        kind: 'box',
        quantity: item.quantity,
        tierCode: `BOX_${item.tierSize}`,
        items: boxItems,
      })
    }
  }
  return lines
}

export async function quoteBoxOnServer(params: {
  tierCode: string
  items: { skuOrId: string; quantity: number }[]
  destinationStateCode?: string
}) {
  return apiFetch<BoxQuoteResponse>('/api/boxes/quote', {
    method: 'POST',
    body: JSON.stringify(params),
  })
}

export async function validateCartOnServer(params: {
  items: ServerCartLine[]
  couponCode?: string | null
  paymentMethod?: 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD'
  destinationStateCode?: string
}) {
  return apiFetch<CartValidationResponse>('/api/cart/validate', {
    method: 'POST',
    body: JSON.stringify(params),
  })
}

import type { BoxTierSize, CartItem, Product } from '../types'
import type { CartValidationResponse, ServerCartLine } from './boxes'
import { apiFetch } from './client'

export interface ServerCartResponse {
  items: ServerCartLine[]
  appliedPromo: string | null
  boxTier: string | null
  validation: CartValidationResponse | null
}

export interface CouponValidationResult {
  code: string
  discountType: 'FIXED_PAISE' | 'PERCENTAGE'
  discountPaise: number
  stackable: boolean
}

export async function fetchServerCartApi() {
  return apiFetch<ServerCartResponse>('/api/cart')
}

export async function saveServerCartApi(params: {
  items: ServerCartLine[]
  couponCode?: string | null
}) {
  return apiFetch<ServerCartResponse>('/api/cart', {
    method: 'PUT',
    body: JSON.stringify(params),
  })
}

export async function validateCouponApi(params: {
  code: string
  subtotalPaise: number
  userId?: string
  hasPrepaidDiscount?: boolean
}) {
  return apiFetch<CouponValidationResult>('/api/coupons/validate', {
    method: 'POST',
    body: JSON.stringify(params),
  })
}

export function serverLinesToCartItems(
  lines: ServerCartLine[],
  products: Product[],
): CartItem[] {
  const bySku = new Map(products.map((p) => [p.skuCode, p]))
  const result: CartItem[] = []

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx]
    if (line.kind === 'pouch' && line.skuOrId) {
      const prod = bySku.get(line.skuOrId)
      if (!prod) continue
      result.push({
        kind: 'pouch',
        id: `pouch-${prod.id}`,
        productId: prod.id,
        quantity: line.quantity,
      })
    } else if (line.kind === 'box' && line.items) {
      const counts: Record<number, number> = {}
      let total = 0
      for (const bi of line.items) {
        const prod = bySku.get(bi.skuOrId)
        if (!prod || bi.quantity <= 0) continue
        counts[prod.id] = bi.quantity
        total += bi.quantity
      }
      if (total === 0) continue
      const parsedTier = Number((line.tierCode || '').replace('BOX_', ''))
      const tierSize: BoxTierSize =
        parsedTier === 4 || parsedTier === 6 || parsedTier === 8 || parsedTier === 10
          ? parsedTier
          : total >= 10
            ? 10
            : total >= 8
              ? 8
              : total >= 6
                ? 6
                : 4
      result.push({
        kind: 'box',
        id: `box-sync-${idx}-${tierSize}`,
        tierSize,
        counts,
        quantity: line.quantity,
      })
    }
  }

  return result
}

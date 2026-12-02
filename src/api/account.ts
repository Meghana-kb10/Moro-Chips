import type { LoyaltyEntry, Product, SubscriptionRecord } from '../types'
import { apiFetch } from './client'

export interface ServerRewardTransaction {
  id: string
  delta_points: number
  reason: string
  created_at: string
}

export interface ServerRewardsResponse {
  balancePoints: number
  referralCode: string
  rules: Record<string, unknown> | null
  transactions: ServerRewardTransaction[]
}

export interface ServerComplaint {
  id: string
  order_id: string
  issue_type: string
  description: string
  status: string
  resolution_type?: string | null
  refund_paise?: number | null
  created_at: string
}

export interface ServerSubscription {
  id: string
  plan_name: string
  box_tier_code: string
  frequency: 'BI_WEEKLY' | 'MONTHLY'
  products: { productId?: string; sku?: string; name?: string; quantity: number }[]
  amount_paise: number
  next_delivery_date: string
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED'
}

export function mapServerSubscriptionToUi(
  sub: ServerSubscription,
  products: Product[],
): SubscriptionRecord | null {
  if (sub.status === 'CANCELLED') return null
  const bySku = new Map(products.map((p) => [p.skuCode, p]))
  const counts: Record<number, number> = {}
  const rawItems = Array.isArray(sub.products) ? sub.products : []
  for (const item of rawItems) {
    const prod = item.sku ? bySku.get(item.sku) : undefined
    if (prod && item.quantity > 0) {
      counts[prod.id] = (counts[prod.id] || 0) + item.quantity
    }
  }

  const nextDate = new Date(sub.next_delivery_date)
  const preDebit = new Date(nextDate.getTime() - 2 * 24 * 60 * 60 * 1000)

  return {
    id: sub.id,
    status: sub.status === 'PAUSED' ? 'Paused' : 'Active',
    cadenceDays: sub.frequency === 'BI_WEEKLY' ? 15 : 30,
    nextChargeDate: nextDate.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    preDebitNoticeAt: `WhatsApp notice on ${preDebit.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    })} (48h before debit)`,
    counts,
    totalPrice: Math.round(sub.amount_paise / 100),
  }
}

export function mapServerLoyaltyToUi(txns: ServerRewardTransaction[]): LoyaltyEntry[] {
  return txns.map((t) => ({
    id: t.id,
    date: new Date(t.created_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    reason: t.reason,
    amount: Math.abs(t.delta_points),
    type: t.delta_points >= 0 ? 'credit' : 'debit',
  }))
}

export async function fetchRewardsApi() {
  return apiFetch<ServerRewardsResponse>('/api/rewards')
}

export async function fetchSubscriptionsApi() {
  return apiFetch<ServerSubscription[]>('/api/subscriptions')
}

export async function createSubscriptionApi(payload: {
  planName: string
  boxTierCode: 'BOX_4' | 'BOX_6' | 'BOX_8' | 'BOX_10'
  frequency: 'BI_WEEKLY' | 'MONTHLY'
  addressId?: string
  items: { skuOrId: string; quantity: number }[]
}) {
  return apiFetch<ServerSubscription>('/api/subscriptions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateSubscriptionApi(
  id: string,
  payload: {
    action?: 'PAUSE' | 'RESUME' | 'SKIP' | 'CANCEL' | 'SWAP_ITEMS'
    frequency?: 'BI_WEEKLY' | 'MONTHLY'
    items?: { skuOrId: string; quantity: number }[]
  },
) {
  return apiFetch<ServerSubscription>(`/api/subscriptions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function submitComplaintApi(payload: {
  orderId: string
  issueType:
    | 'DAMAGED_PACKAGE'
    | 'CRUSHED_PRODUCT'
    | 'STALE_PRODUCT'
    | 'MISSING_PRODUCT'
    | 'WRONG_PRODUCT'
    | 'OTHER'
  description: string
  imageUrls?: string[]
}) {
  return apiFetch<ServerComplaint>('/api/complaints', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function listComplaintsApi() {
  return apiFetch<ServerComplaint[]>('/api/complaints')
}

import { Prisma } from '@prisma/client'
import { ensureSequencesReady } from '../db/ensureSequences.js'
import { prisma } from '../db/prisma.js'
import { redis } from '../db/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { newId, nextInvoiceNo, nextOrderNo } from '../utils/orderNo.js'
import { invalidateCatalogCache } from './cacheService.js'
import { assessCodRisk } from './codRiskService.js'
import { allocateFefoBatchesInTx, releaseOrderAllocationsInTx } from './fefoService.js'
import { extractFivePercentGst } from './gstService.js'
import { validateCartFromDb, type CartLineInput } from './pricingService.js'

const RETRYABLE_PG_CODES = new Set(['40P01', '40001', 'P2034'])

function isRetryableTxError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string; meta?: { code?: string }; message?: string }
  if (e.code && RETRYABLE_PG_CODES.has(e.code)) return true
  if (e.meta?.code && RETRYABLE_PG_CODES.has(e.meta.code)) return true
  return typeof e.message === 'string' && /deadlock detected|could not serialize/i.test(e.message)
}

async function withTxRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (err instanceof AppError || !isRetryableTxError(err) || attempt === maxAttempts) {
        throw err
      }
      const jitterMs = 15 + Math.floor(Math.random() * 35) * attempt
      await new Promise((r) => setTimeout(r, jitterMs))
    }
  }
  throw lastErr
}

export interface CheckoutAddressInput {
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

export async function resolveCheckoutAddress(userId: string, input: CheckoutAddressInput) {
  if (input.addressId) {
    const saved = await prisma.addresses.findUnique({ where: { id: input.addressId } })
    if (!saved || saved.user_id !== userId) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Saved delivery address not found')
    }
    return {
      recipientName: saved.recipient_name,
      phone: saved.phone,
      addressLine: saved.address_line,
      city: saved.city,
      state: saved.state,
      stateCode: saved.state_code,
      pincode: saved.pincode,
      landmark: saved.landmark ?? undefined,
    }
  }

  if (!input.recipientName || !input.phone || !input.addressLine || !input.pincode || !input.stateCode) {
    throw new AppError(400, 'INVALID_ADDRESS', 'Complete delivery address & 6-digit pincode required')
  }

  return {
    recipientName: input.recipientName.trim(),
    phone: input.phone.trim(),
    addressLine: input.addressLine.trim(),
    city: input.city?.trim() || 'Bengaluru',
    state: input.state?.trim() || 'Karnataka',
    stateCode: input.stateCode.toUpperCase(),
    pincode: input.pincode.trim(),
    landmark: input.landmark?.trim(),
  }
}

export async function validateCheckoutForUser(params: {
  userId: string
  items: CartLineInput[]
  address: CheckoutAddressInput
  couponCode?: string | null
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD'
  creditsToUsePaise?: number
}) {
  const user = await prisma.users.findUnique({ where: { id: params.userId } })
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Customer account not found')

  const addr = await resolveCheckoutAddress(params.userId, params.address)
  const cartSummary = await validateCartFromDb({
    items: params.items,
    couponCode: params.couponCode,
    paymentMethod: params.paymentMethod,
    destinationStateCode: addr.stateCode,
  })

  if (!cartSummary.valid) {
    throw new AppError(422, 'CHECKOUT_VALIDATION_FAILED', cartSummary.errors.join('; '), {
      errors: cartSummary.errors,
    })
  }

  const codRisk = assessCodRisk({
    pincode: addr.pincode,
    street: addr.addressLine,
    orderTotalRs: cartSummary.totalPaise / 100,
    rtoStrikeCount: user.rto_strike_count,
  })

  if ((params.paymentMethod === 'COD' || params.paymentMethod === 'PARTIAL_COD') && !codRisk.codAllowed) {
    throw new AppError(
      422,
      'COD_RESTRICTED',
      `Cash on Delivery is unavailable for pincode ${addr.pincode} due to high RTO risk. Choose UPI/Card prepaid for ₹40 off.`,
      { codRisk },
    )
  }

  const maxAllowedCredits = Math.min(user.loyalty_points * 100, cartSummary.subtotalPaise)
  const creditsAppliedPaise = Math.max(0, Math.min(params.creditsToUsePaise ?? 0, maxAllowedCredits))

  const codFeePaise =
    params.paymentMethod === 'COD' || params.paymentMethod === 'PARTIAL_COD' ? 4900 : 0
  const finalTotalPaise = Math.max(0, cartSummary.totalPaise + codFeePaise - creditsAppliedPaise)
  const gst = extractFivePercentGst(finalTotalPaise / 100, addr.stateCode)

  return {
    address: addr,
    cartSummary,
    codRisk,
    codFeePaise,
    creditsAppliedPaise,
    finalTotalPaise,
    gst,
  }
}

export async function createOrderTransactionally(params: {
  userId: string
  items: CartLineInput[]
  address: CheckoutAddressInput
  couponCode?: string | null
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD'
  creditsToUsePaise?: number
  qrSourceBatchCode?: string
  idempotencyKey?: string
}) {
  if (params.idempotencyKey) {
    const existingId = await redis.get(`order:idem:${params.userId}:${params.idempotencyKey}`)
    if (existingId) {
      const existingOrder = await prisma.orders.findUnique({
        where: { id: existingId },
        include: {
          order_items: { include: { batch_allocations: true } },
          payments: true,
        },
      })
      if (existingOrder) return { order: existingOrder, deduplicated: true }
    }
  }

  const validated = await validateCheckoutForUser({
    userId: params.userId,
    items: params.items,
    address: params.address,
    couponCode: params.couponCode,
    paymentMethod: params.paymentMethod,
    creditsToUsePaise: params.creditsToUsePaise,
  })

  // Flatten all pouches into SKU -> quantity map for transactional FEFO allocation
  const skuQtyMap = new Map<string, number>()
  const products = await prisma.products.findMany({ where: { status: 'ACTIVE' } })
  const byKey = new Map(products.flatMap((p) => [[p.id, p], [p.sku, p], [p.slug, p]]))

  for (const line of params.items) {
    if (line.kind === 'pouch' && line.skuOrId) {
      const p = byKey.get(line.skuOrId)
      if (!p) throw new AppError(400, 'UNKNOWN_PRODUCT', `Unknown SKU ${line.skuOrId}`)
      skuQtyMap.set(p.id, (skuQtyMap.get(p.id) ?? 0) + line.quantity)
    } else if (line.kind === 'box' && line.items) {
      for (const boxLine of line.items) {
        if (boxLine.quantity <= 0) continue
        const p = byKey.get(boxLine.skuOrId)
        if (!p) throw new AppError(400, 'UNKNOWN_PRODUCT', `Unknown SKU ${boxLine.skuOrId}`)
        skuQtyMap.set(p.id, (skuQtyMap.get(p.id) ?? 0) + boxLine.quantity * line.quantity)
      }
    }
  }

  if (skuQtyMap.size === 0) {
    throw new AppError(400, 'EMPTY_ORDER', 'At least one pouch is required')
  }

  const hasBox = params.items.some((i) => i.kind === 'box')
  const firstBox = params.items.find((i) => i.kind === 'box')
  const now = new Date()

  let qrBatchId: string | null = null
  if (params.qrSourceBatchCode) {
    const b = await prisma.product_batches.findUnique({
      where: { batch_code: params.qrSourceBatchCode },
      select: { id: true },
    })
    qrBatchId = b?.id ?? null
  }

  await ensureSequencesReady()

  // Sort deterministically by productId ASC so overlapping multi-SKU carts acquire FEFO locks in identical order (deadlock-free)
  const sortedSkuEntries = Array.from(skuQtyMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))

  const createdOrder = await withTxRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const orderId = newId('ord')
        const orderNumber = await nextOrderNo(tx)
        const invoiceNumber = await nextInvoiceNo(tx)
        const isCod = params.paymentMethod === 'COD' || params.paymentMethod === 'PARTIAL_COD'

        const order = await tx.orders.create({
          data: {
            id: orderId,
            user_id: params.userId,
            order_number: orderNumber,
            order_type: hasBox ? 'BYOB' : 'STANDARD',
            box_tier_code: firstBox?.tierCode ?? null,
            subtotal_paise: validated.cartSummary.subtotalPaise,
            discount_paise:
              validated.cartSummary.discountPaise + validated.cartSummary.prepaidDiscountPaise,
            shipping_paise: validated.cartSummary.shippingPaise,
            cod_fee_paise: validated.codFeePaise,
            tax_paise: validated.gst.gstPaise,
            total_paise: validated.finalTotalPaise,
            gst_type: validated.gst.isIntraState ? 'CGST+SGST' : 'IGST',
            invoice_number: invoiceNumber,
            payment_method: params.paymentMethod,
            payment_status: 'PENDING',
            order_status: 'ORDER_PLACED',
            cod_confirm_status: isCod ? 'PENDING' : 'NOT_REQUIRED',
            rto_risk_score: validated.codRisk.score,
            shipping_address_snapshot: validated.address as unknown as Prisma.InputJsonValue,
            qr_source_batch_id: qrBatchId,
            reservation_expires_at: new Date(now.getTime() + 15 * 60 * 1000),
            updated_at: now,
          },
        })

        for (const [productId, quantity] of sortedSkuEntries) {
        const p = byKey.get(productId)!
        const lineSubtotal = p.selling_price_paise * quantity
        const lineGst = Math.round((lineSubtotal * 5) / 105)
        const orderItem = await tx.order_items.create({
          data: {
            id: newId('oi'),
            order_id: order.id,
            product_id: p.id,
            quantity,
            unit_price_paise: p.selling_price_paise,
            discount_paise: 0,
            hsn_code_snapshot: p.hsn_code,
            gst_rate_snapshot: p.gst_rate,
            gst_paise: lineGst,
            line_total_paise: lineSubtotal,
          },
        })

        await allocateFefoBatchesInTx(tx, {
          productId: p.id,
          orderItemId: orderItem.id,
          orderId: order.id,
          quantityNeeded: quantity,
          channel: 'D2C',
          actorUserId: params.userId,
        })
      }

        await tx.payments.create({
          data: {
            id: newId('pay'),
            order_id: order.id,
            provider: params.paymentMethod === 'COD' ? 'COD' : 'CASHFREE',
            provider_payment_id: `${order.order_number}-${Date.now()}`,
            amount_paise:
              params.paymentMethod === 'PARTIAL_COD' ? 10000 : validated.finalTotalPaise,
            status: 'PENDING',
          },
        })

      if (validated.cartSummary.appliedCoupon && validated.cartSummary.discountPaise > 0) {
        const coupon = await tx.coupons.findUnique({
          where: { code: validated.cartSummary.appliedCoupon },
        })
        if (coupon) {
          await tx.coupon_redemptions.create({
            data: {
              id: newId('cred'),
              coupon_id: coupon.id,
              user_id: params.userId,
              order_id: order.id,
              discount_paise: validated.cartSummary.discountPaise,
            },
          })
        }
      }

      if (validated.creditsAppliedPaise > 0) {
        const pointsUsed = Math.floor(validated.creditsAppliedPaise / 100)
        await tx.users.update({
          where: { id: params.userId },
          data: { loyalty_points: { decrement: pointsUsed }, updated_at: now },
        })
        await tx.loyalty_transactions.create({
          data: {
            id: newId('ltx'),
            user_id: params.userId,
            delta_points: -pointsUsed,
            reason: `Redeemed on order ${order.order_number}`,
            reference_id: order.id,
          },
        })
      }

      return tx.orders.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          order_items: {
            include: {
              products: { select: { sku: true, name: true, pack_size: true } },
              batch_allocations: {
                include: { product_batches: { select: { batch_code: true, best_before_date: true } } },
              },
            },
          },
          payments: true,
        },
      })
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    ),
  )

  void invalidateCatalogCache()

  if (params.idempotencyKey) {
    await redis.set(
      `order:idem:${params.userId}:${params.idempotencyKey}`,
      createdOrder.id,
      'EX',
      60 * 60,
    )
  }

  return { order: createdOrder, deduplicated: false }
}

export async function cancelOrderForUser(orderId: string, userId: string, reason: string) {
  const order = await prisma.orders.findUnique({ where: { id: orderId } })
  if (!order || order.user_id !== userId) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
  }
  if (order.order_status === 'CANCELLED') return order
  if (order.order_status === 'SHIPPED' || order.order_status === 'DELIVERED') {
    throw new AppError(409, 'CANNOT_CANCEL_SHIPPED', 'Shipped orders cannot be cancelled online')
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    await releaseOrderAllocationsInTx(tx, order.id, reason || 'Customer cancelled order', userId)
    return tx.orders.update({
      where: { id: order.id },
      data: { order_status: 'CANCELLED', updated_at: new Date() },
    })
  })
  void invalidateCatalogCache()
  return cancelled
}

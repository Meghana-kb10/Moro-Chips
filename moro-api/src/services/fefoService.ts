import type { Prisma } from '@prisma/client'
import { AppError } from '../middleware/errorHandler.js'
import { newId } from '../utils/orderNo.js'

interface LockedBatchRow {
  id: string
  batch_code: string
  product_id: string
  best_before_date: Date
  available_quantity: number
  reserved_quantity: number
  status: string
}

/**
 * Transaction-safe FEFO inventory allocator using row-level PostgreSQL FOR UPDATE SKIP LOCKED.
 * Reserves quantities from earliest-expiring VERIFIED batches with sufficient remaining shelf life.
 */
export async function allocateFefoBatchesInTx(
  tx: Prisma.TransactionClient,
  params: {
    productId: string
    orderItemId: string
    orderId: string
    quantityNeeded: number
    channel?: 'D2C' | 'QCOM'
    actorUserId?: string
  },
) {
  if (params.quantityNeeded <= 0) {
    throw new AppError(400, 'INVALID_ALLOCATION_QTY', 'Allocation quantity must be positive')
  }

  const thresholdRow = await tx.platform_settings.findUnique({
    where: { key: 'fefo.thresholds' },
  })
  const cfg = (thresholdRow?.value as Record<string, unknown> | undefined) || {}
  const minDays =
    params.channel === 'QCOM'
      ? Number(cfg.qcomMinRemainingDays ?? 125)
      : Number(cfg.d2cMinRemainingDays ?? 60)

  const cutoffDate = new Date(Date.now() + minDays * 24 * 60 * 60 * 1000)

  const eligibleBatches = await tx.$queryRaw<LockedBatchRow[]>`
    SELECT id, batch_code, product_id, best_before_date, available_quantity, reserved_quantity, status::text
    FROM product_batches
    WHERE product_id = ${params.productId}
      AND status = 'VERIFIED'
      AND available_quantity > 0
      AND best_before_date >= ${cutoffDate}
    ORDER BY best_before_date ASC
    FOR UPDATE
  `

  let remaining = params.quantityNeeded
  const allocations: { batchId: string; batchCode: string; qty: number }[] = []

  for (const batch of eligibleBatches) {
    if (remaining <= 0) break
    const take = Math.min(batch.available_quantity, remaining)
    if (take <= 0) continue

    await tx.product_batches.update({
      where: { id: batch.id },
      data: {
        available_quantity: { decrement: take },
        reserved_quantity: { increment: take },
        updated_at: new Date(),
      },
    })

    await tx.batch_allocations.create({
      data: {
        id: newId('alloc'),
        order_item_id: params.orderItemId,
        batch_id: batch.id,
        allocated_quantity: take,
      },
    })

    await tx.inventory_movements.create({
      data: {
        id: newId('mov'),
        product_id: params.productId,
        batch_id: batch.id,
        movement_type: 'RESERVE',
        quantity: take,
        reference_type: 'ORDER',
        reference_id: params.orderId,
        reason: `FEFO reservation for order ${params.orderId}`,
        created_by: params.actorUserId ?? null,
      },
    })

    allocations.push({ batchId: batch.id, batchCode: batch.batch_code, qty: take })
    remaining -= take
  }

  if (remaining > 0) {
    throw new AppError(
      409,
      'INSUFFICIENT_ELIGIBLE_BATCH_STOCK',
      `Insufficient FEFO-eligible inventory for product ${params.productId} (short by ${remaining})`,
    )
  }

  return allocations
}

/** Releases reserved batch stock back to available inventory on order cancel/timeout */
export async function releaseOrderAllocationsInTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  reason: string,
  actorUserId?: string,
) {
  const items = await tx.order_items.findMany({
    where: { order_id: orderId },
    include: { batch_allocations: true },
  })

  for (const item of items) {
    for (const alloc of item.batch_allocations) {
      const batch = await tx.product_batches.findUnique({ where: { id: alloc.batch_id } })
      if (!batch) continue
      const safeRelease = Math.min(batch.reserved_quantity, alloc.allocated_quantity)
      if (safeRelease > 0) {
        await tx.product_batches.update({
          where: { id: batch.id },
          data: {
            reserved_quantity: { decrement: safeRelease },
            available_quantity: { increment: safeRelease },
            updated_at: new Date(),
          },
        })

        await tx.inventory_movements.create({
          data: {
            id: newId('mov'),
            product_id: item.product_id,
            batch_id: batch.id,
            movement_type: 'RELEASE',
            quantity: safeRelease,
            reference_type: 'ORDER_CANCEL',
            reference_id: orderId,
            reason,
            created_by: actorUserId ?? null,
          },
        })
      }
    }
  }
}

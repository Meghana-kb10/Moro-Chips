import { prisma } from '../db/prisma.js'
import { redis } from '../db/redis.js'
import { invalidateCatalogCache } from '../services/cacheService.js'
import { releaseOrderAllocationsInTx } from '../services/fefoService.js'
import { logger } from '../utils/logger.js'
import { newId } from '../utils/orderNo.js'

const QR_SCAN_QUEUE_KEY = 'moro:queue:qr_scans'

export interface QueuedQrScan {
  batchId: string
  campaignSource: string
  anonymousSessionId: string
  city: string | null
}

export async function enqueueQrScan(scan: QueuedQrScan): Promise<void> {
  try {
    await redis.lpush(QR_SCAN_QUEUE_KEY, JSON.stringify(scan))
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Redis scan enqueue failed; writing directly')
    await prisma.qr_scan_events.create({
      data: {
        id: newId('scan'),
        batch_id: scan.batchId,
        campaign_source: scan.campaignSource,
        anonymous_session_id: scan.anonymousSessionId,
        city: scan.city,
      },
    })
  }
}

export async function flushQrScanBuffer(maxBatch = 250): Promise<number> {
  const rawItems: string[] = []
  try {
    for (let i = 0; i < maxBatch; i += 1) {
      const item = await redis.rpop(QR_SCAN_QUEUE_KEY)
      if (!item) break
      rawItems.push(item)
    }
  } catch {
    return 0
  }

  if (rawItems.length === 0) return 0

  const rows = rawItems
    .map((raw) => {
      try {
        const parsed = JSON.parse(raw) as QueuedQrScan
        return {
          id: newId('scan'),
          batch_id: parsed.batchId,
          campaign_source: parsed.campaignSource || 'pack_qr',
          anonymous_session_id: parsed.anonymousSessionId || newId('anon'),
          city: parsed.city ?? null,
        }
      } catch {
        return null
      }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)

  if (rows.length > 0) {
    await prisma.qr_scan_events.createMany({ data: rows })
  }
  return rows.length
}

/**
 * Releases expired PENDING inventory reservations on abandoned checkouts back to available stock.
 */
export async function reapExpiredOrderReservations(): Promise<number> {
  const now = new Date()
  const staleOrders = await prisma.orders.findMany({
    where: {
      order_status: 'ORDER_PLACED',
      payment_status: 'PENDING',
      reservation_expires_at: { lt: now },
    },
    select: { id: true, order_number: true },
    take: 25,
  })

  if (staleOrders.length === 0) return 0

  let releasedCount = 0
  for (const stale of staleOrders) {
    await prisma.$transaction(async (tx) => {
      const fresh = await tx.orders.findUnique({ where: { id: stale.id } })
      if (!fresh || fresh.order_status !== 'ORDER_PLACED' || fresh.payment_status !== 'PENDING') {
        return
      }
      await releaseOrderAllocationsInTx(tx, fresh.id, 'Reservation expired after 15m checkout timeout')
      await tx.orders.update({
        where: { id: fresh.id },
        data: { order_status: 'CANCELLED', updated_at: new Date() },
      })
      releasedCount += 1
    })
  }

  if (releasedCount > 0) {
    await invalidateCatalogCache()
    logger.info({ releasedCount }, 'Reaped expired unpaid order reservations')
  }
  return releasedCount
}

export function startBackgroundWorkers(): () => Promise<void> {
  const scanTimer = setInterval(() => {
    void flushQrScanBuffer().catch((err) =>
      logger.error({ err: (err as Error).message }, 'QR scan buffer flush error'),
    )
  }, 1500)
  scanTimer.unref()

  const reaperTimer = setInterval(() => {
    void reapExpiredOrderReservations().catch((err) =>
      logger.error({ err: (err as Error).message }, 'Reservation reaper error'),
    )
  }, 60_000)
  reaperTimer.unref()

  return async () => {
    clearInterval(scanTimer)
    clearInterval(reaperTimer)
    await flushQrScanBuffer(1000).catch(() => 0)
  }
}

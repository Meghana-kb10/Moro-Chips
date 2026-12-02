import { Router, type Router as ExpressRouter } from 'express'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireRoles, requireStaff } from '../middleware/rbac.js'

export const analyticsRouter: ExpressRouter = Router()
analyticsRouter.use(requireAuth, requireStaff)

// 11.4 QR Campaign Analytics (real DB data, privacy-conscious)
analyticsRouter.get(
  '/qr-campaigns',
  requireRoles('MARKETING_MANAGER', 'OPERATIONS_MANAGER'),
  async (_req, res, next) => {
    try {
      const [scans, qrOrders, redemptions] = await Promise.all([
        prisma.qr_scan_events.findMany({
          include: {
            product_batches: {
              select: {
                batch_code: true,
                products: { select: { sku: true, name: true } },
              },
            },
          },
        }),
        prisma.orders.findMany({
          where: { qr_source_batch_id: { not: null } },
          select: { id: true, total_paise: true, qr_source_batch_id: true },
        }),
        prisma.coupon_redemptions.findMany({
          include: { coupons: { select: { code: true } } },
        }),
      ])

      const uniqueSessions = new Set(scans.map((s) => s.anonymous_session_id)).size
      const byBatch = new Map<string, number>()
      const byCampaign = new Map<string, number>()

      for (const s of scans) {
        const bCode = s.product_batches.batch_code
        byBatch.set(bCode, (byBatch.get(bCode) ?? 0) + 1)
        const src = s.campaign_source || 'direct_qr'
        byCampaign.set(src, (byCampaign.get(src) ?? 0) + 1)
      }

      const qrRevenuePaise = qrOrders.reduce((sum, o) => sum + o.total_paise, 0)

      res.json({
        ok: true,
        data: {
          totalScans: scans.length,
          uniqueScans: uniqueSessions,
          scansByBatch: Object.fromEntries(byBatch),
          scansByCampaign: Object.fromEntries(byCampaign),
          qrAttributedOrders: qrOrders.length,
          qrAttributedRevenuePaise: qrRevenuePaise,
          couponRedemptionsCount: redemptions.length,
          conversionPct:
            uniqueSessions > 0 ? Number(((qrOrders.length / uniqueSessions) * 100).toFixed(2)) : 0,
        },
      })
    } catch (err) {
      next(err)
    }
  },
)

// 11.6 Business Analytics & Profitability (no fabricated CM1/CM2/CM3 when cost_paise missing)
analyticsRouter.get(
  '/analytics',
  requireRoles('OPERATIONS_MANAGER', 'MARKETING_MANAGER'),
  async (_req, res, next) => {
    try {
      const [orders, batches, customers, shipments, products] = await Promise.all([
        prisma.orders.findMany({
          include: {
            order_items: { include: { products: { select: { sku: true, name: true, cost_paise: true } } } },
          },
        }),
        prisma.product_batches.findMany(),
        prisma.users.findMany({
          where: { role: 'CUSTOMER' },
          select: { id: true, _count: { select: { orders: true } } },
        }),
        prisma.shipments.findMany(),
        prisma.products.findMany({ select: { sku: true, name: true, cost_paise: true } }),
      ])

      const nonCancelled = orders.filter((o) => o.order_status !== 'CANCELLED')
      const totalRevenuePaise = nonCancelled.reduce((s, o) => s + o.total_paise, 0)
      const aovPaise =
        nonCancelled.length > 0 ? Math.round(totalRevenuePaise / nonCancelled.length) : 0

      const codCount = orders.filter(
        (o) => o.payment_method === 'COD' || o.payment_method === 'PARTIAL_COD',
      ).length
      const deliveredCount = orders.filter((o) => o.order_status === 'DELIVERED').length
      const rtoCount = orders.filter(
        (o) => o.order_status === 'RETURNED' || o.order_status === 'FAILED_DELIVERY',
      ).length

      const allCostsPopulated = products.every((p) => typeof p.cost_paise === 'number' && p.cost_paise > 0)
      let profitability: {
        dataAvailable: boolean
        note?: string
        cm1Paise?: number
        cm2Paise?: number
        cm3Paise?: number
      } = {
        dataAvailable: false,
        note: 'COGS (cost_paise) not fully entered on all SKUs — profitability omitted to avoid fabrication.',
      }

      if (allCostsPopulated && nonCancelled.length > 0) {
        const productCogs = nonCancelled.reduce(
          (s, o) =>
            s +
            o.order_items.reduce(
              (is, item) => is + (item.products.cost_paise ?? 0) * item.quantity,
              0,
            ),
          0,
        )
        const shippingCost = shipments.reduce((s, sh) => s + (sh.shipping_cost_paise ?? 0), 0)
        const discounts = nonCancelled.reduce((s, o) => s + o.discount_paise, 0)
        const cm1 = totalRevenuePaise - productCogs
        const cm2 = cm1 - shippingCost
        const cm3 = cm2 - discounts
        profitability = { dataAvailable: true, cm1Paise: cm1, cm2Paise: cm2, cm3Paise: cm3 }
      }

      res.json({
        ok: true,
        data: {
          sales: {
            totalRevenuePaise,
            totalOrders: orders.length,
            aovPaise,
          },
          inventory: {
            availablePouches: batches
              .filter((b) => b.status === 'VERIFIED')
              .reduce((s, b) => s + b.available_quantity, 0),
            quarantinedPouches: batches
              .filter((b) => b.status === 'QUARANTINED')
              .reduce((s, b) => s + b.available_quantity, 0),
          },
          customer: {
            totalCustomers: customers.length,
            repeatCustomers: customers.filter((c) => c._count.orders > 1).length,
          },
          operations: {
            codPct: orders.length > 0 ? Number(((codCount / orders.length) * 100).toFixed(2)) : 0,
            deliverySuccessPct:
              orders.length > 0 ? Number(((deliveredCount / orders.length) * 100).toFixed(2)) : 0,
            rtoPct: orders.length > 0 ? Number(((rtoCount / orders.length) * 100).toFixed(2)) : 0,
          },
          profitability,
        },
      })
    } catch (err) {
      next(err)
    }
  },
)

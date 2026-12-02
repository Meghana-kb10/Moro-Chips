import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { requireRoles, requireStaff } from '../middleware/rbac.js'
import { recordAuditLog } from '../services/auditService.js'
import { newId } from '../utils/orderNo.js'

export const growthRouter: ExpressRouter = Router()

// Loyalty & Rewards Balance + Ledger
growthRouter.get('/rewards', requireAuth, async (req, res, next) => {
  try {
    const [user, ledger, rulesRow] = await Promise.all([
      prisma.users.findUniqueOrThrow({
        where: { id: req.user!.id },
        select: { id: true, loyalty_points: true, referral_code: true },
      }),
      prisma.loyalty_transactions.findMany({
        where: { user_id: req.user!.id },
        orderBy: { created_at: 'desc' },
      }),
      prisma.platform_settings.findUnique({ where: { key: 'loyalty.rules' } }),
    ])

    let referralCode = user.referral_code
    if (!referralCode) {
      referralCode = `MORO${req.user!.phone.slice(-4)}${Math.floor(10 + Math.random() * 89)}`
      await prisma.users.update({
        where: { id: user.id },
        data: { referral_code: referralCode, updated_at: new Date() },
      })
    }

    res.json({
      ok: true,
      data: {
        balancePoints: user.loyalty_points,
        referralCode,
        rules: rulesRow?.value ?? null,
        transactions: ledger,
      },
    })
  } catch (err) {
    next(err)
  }
})

// Idempotent order reward credit (prevents duplicate reward credits)
growthRouter.post('/rewards/credit-order', requireAuth, async (req, res, next) => {
  try {
    const { orderId } = z.object({ orderId: z.string().min(1) }).parse(req.body)
    const order = await prisma.orders.findUnique({ where: { id: orderId } })
    if (!order || order.user_id !== req.user!.id) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
    }

    const existingCredit = await prisma.loyalty_transactions.findFirst({
      where: { user_id: req.user!.id, reference_id: order.id, delta_points: { gt: 0 } },
    })
    if (existingCredit) {
      return res.json({ ok: true, data: { alreadyCredited: true, transaction: existingCredit } })
    }

    const rulesRow = await prisma.platform_settings.findUnique({ where: { key: 'loyalty.rules' } })
    const cashbackBps = Number((rulesRow?.value as Record<string, unknown> | undefined)?.cashbackBps ?? 500)
    const earnedPoints = Math.max(1, Math.round((order.total_paise * cashbackBps) / (10000 * 100)))

    const result = await prisma.$transaction(async (tx) => {
      await tx.users.update({
        where: { id: req.user!.id },
        data: { loyalty_points: { increment: earnedPoints }, updated_at: new Date() },
      })
      const txn = await tx.loyalty_transactions.create({
        data: {
          id: newId('ltx'),
          user_id: req.user!.id,
          delta_points: earnedPoints,
          reason: `5% Crunch Credits on order ${order.order_number}`,
          reference_id: order.id,
        },
      })
      return txn
    })

    res.status(201).json({ ok: true, data: { alreadyCredited: false, transaction: result } })
  } catch (err) {
    next(err)
  }
})

// Server-authoritative coupon validator
growthRouter.post('/coupons/validate', async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(1),
        subtotalPaise: z.number().int().min(0),
        userId: z.string().optional(),
        hasPrepaidDiscount: z.boolean().optional().default(false),
      })
      .parse(req.body)

    const clean = body.code.trim().toUpperCase()
    const coupon = await prisma.coupons.findUnique({ where: { code: clean } })
    const now = new Date()

    if (!coupon || coupon.status !== 'ACTIVE' || coupon.start_date > now || coupon.expiry_date < now) {
      throw new AppError(400, 'INVALID_COUPON', 'Coupon code is invalid or expired')
    }
    if (body.subtotalPaise < coupon.minimum_order_paise) {
      throw new AppError(
        400,
        'MIN_ORDER_NOT_MET',
        `Minimum order ₹${(coupon.minimum_order_paise / 100).toFixed(0)} required for ${clean}`,
      )
    }
    if (body.hasPrepaidDiscount && !coupon.stackable) {
      throw new AppError(
        409,
        'COUPON_NON_STACKABLE',
        `${coupon.code} cannot stack with the ₹40 prepaid discount`,
      )
    }

    if (body.userId) {
      const userUses = await prisma.coupon_redemptions.count({
        where: { coupon_id: coupon.id, user_id: body.userId },
      })
      if (userUses >= coupon.per_user_limit) {
        throw new AppError(409, 'COUPON_LIMIT_REACHED', 'Per-customer usage limit reached')
      }
    }

    let discountPaise = 0
    if (coupon.discount_type === 'FIXED_PAISE') discountPaise = coupon.discount_value
    else if (coupon.discount_type === 'PERCENTAGE') {
      discountPaise = Math.round((body.subtotalPaise * coupon.discount_value) / 10000)
      if (coupon.maximum_discount_paise) {
        discountPaise = Math.min(discountPaise, coupon.maximum_discount_paise)
      }
    }

    res.json({
      ok: true,
      data: {
        code: coupon.code,
        discountType: coupon.discount_type,
        discountPaise,
        stackable: coupon.stackable,
      },
    })
  } catch (err) {
    next(err)
  }
})

// Admin Coupons Management
growthRouter.get(
  '/admin/coupons',
  requireAuth,
  requireStaff,
  requireRoles('MARKETING_MANAGER'),
  async (_req, res, next) => {
    try {
      const list = await prisma.coupons.findMany({
        include: { _count: { select: { coupon_redemptions: true } } },
        orderBy: { created_at: 'desc' },
      })
      res.json({ ok: true, data: list })
    } catch (err) {
      next(err)
    }
  },
)

growthRouter.post(
  '/admin/coupons',
  requireAuth,
  requireStaff,
  requireRoles('MARKETING_MANAGER'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          code: z.string().min(3).max(32),
          discountType: z.enum(['PERCENTAGE', 'FIXED_PAISE', 'FREE_SHIPPING']),
          discountValue: z.number().int().min(0),
          minimumOrderPaise: z.number().int().min(0).default(0),
          maximumDiscountPaise: z.number().int().positive().nullable().optional(),
          stackable: z.boolean().default(false),
          usageLimit: z.number().int().positive().nullable().optional(),
          expiryDays: z.number().int().min(1).max(365).default(90),
        })
        .parse(req.body)

      const now = new Date()
      const expiry = new Date(now.getTime() + body.expiryDays * 24 * 60 * 60 * 1000)
      const created = await prisma.coupons.create({
        data: {
          id: newId('cpn'),
          code: body.code.trim().toUpperCase(),
          discount_type: body.discountType,
          discount_value: body.discountValue,
          minimum_order_paise: body.minimumOrderPaise,
          maximum_discount_paise: body.maximumDiscountPaise ?? null,
          stackable: body.stackable,
          usage_limit: body.usageLimit ?? null,
          start_date: now,
          expiry_date: expiry,
          status: 'ACTIVE',
        },
      })

      await recordAuditLog({
        userId: req.user!.id,
        action: 'COUPON_CREATED',
        entityType: 'COUPON',
        entityId: created.id,
        newValues: { code: created.code, stackable: created.stackable },
        ipAddress: req.ip,
      })

      res.status(201).json({ ok: true, data: created })
    } catch (err) {
      next(err)
    }
  },
)

import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { requireRoles, requireStaff } from '../middleware/rbac.js'
import { quoteBoxFromDb } from '../services/pricingService.js'
import { newId } from '../utils/orderNo.js'

export const subscriptionsRouter: ExpressRouter = Router()

subscriptionsRouter.get('/subscriptions', requireAuth, async (req, res, next) => {
  try {
    const list = await prisma.subscriptions.findMany({
      where: { user_id: req.user!.id },
      orderBy: { created_at: 'desc' },
      include: { addresses: true },
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

subscriptionsRouter.post('/subscriptions', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        planName: z.string().min(3).max(120),
        boxTierCode: z.enum(['BOX_4', 'BOX_6', 'BOX_8', 'BOX_10']).default('BOX_10'),
        frequency: z.enum(['BI_WEEKLY', 'MONTHLY']),
        addressId: z.string().optional(),
        items: z.array(z.object({ skuOrId: z.string(), quantity: z.number().int().min(1).max(20) })),
      })
      .parse(req.body)

    const quote = await quoteBoxFromDb({ tierCode: body.boxTierCode, items: body.items })
    if (!quote.isComplete) {
      throw new AppError(422, 'INCOMPLETE_SUBSCRIPTION_BOX', `Select exact ${quote.requiredPackCount} packs`)
    }

    const days = body.frequency === 'BI_WEEKLY' ? 15 : 30
    const nextDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000)

    const created = await prisma.subscriptions.create({
      data: {
        id: newId('sub'),
        user_id: req.user!.id,
        address_id: body.addressId ?? null,
        plan_name: body.planName,
        box_tier_code: body.boxTierCode,
        frequency: body.frequency,
        products: quote.items,
        amount_paise: quote.pricing.payablePaise,
        payment_reference: 'SANDBOX_MANDATE_PENDING',
        next_delivery_date: nextDate,
        status: 'ACTIVE',
        updated_at: new Date(),
      },
    })

    res.status(201).json({ ok: true, data: created })
  } catch (err) {
    next(err)
  }
})

subscriptionsRouter.patch('/subscriptions/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const sub = await prisma.subscriptions.findUnique({ where: { id } })
    if (!sub || sub.user_id !== req.user!.id) {
      throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
    }

    const body = z
      .object({
        action: z.enum(['PAUSE', 'RESUME', 'SKIP', 'CANCEL', 'SWAP_ITEMS']).optional(),
        frequency: z.enum(['BI_WEEKLY', 'MONTHLY']).optional(),
        items: z.array(z.object({ skuOrId: z.string(), quantity: z.number().int().min(1).max(20) })).optional(),
      })
      .parse(req.body)

    let nextStatus = sub.status
    let nextDelivery = sub.next_delivery_date
    let nextProducts = sub.products
    let nextAmount = sub.amount_paise
    const nextFreq = body.frequency ?? sub.frequency

    if (body.action === 'PAUSE') nextStatus = 'PAUSED'
    else if (body.action === 'RESUME') nextStatus = 'ACTIVE'
    else if (body.action === 'CANCEL') nextStatus = 'CANCELLED'
    else if (body.action === 'SKIP') {
      const days = nextFreq === 'BI_WEEKLY' ? 15 : 30
      nextDelivery = new Date(sub.next_delivery_date.getTime() + days * 24 * 60 * 60 * 1000)
    } else if (body.action === 'SWAP_ITEMS' && body.items) {
      const quote = await quoteBoxFromDb({ tierCode: sub.box_tier_code, items: body.items })
      if (!quote.isComplete) {
        throw new AppError(422, 'INCOMPLETE_BOX', `Box swap requires ${quote.requiredPackCount} packs`)
      }
      nextProducts = quote.items
      nextAmount = quote.pricing.payablePaise
    }

    const updated = await prisma.subscriptions.update({
      where: { id: sub.id },
      data: {
        status: nextStatus,
        frequency: nextFreq,
        next_delivery_date: nextDelivery,
        products: nextProducts as object,
        amount_paise: nextAmount,
        updated_at: new Date(),
      },
    })

    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

subscriptionsRouter.get(
  '/admin/subscriptions',
  requireAuth,
  requireStaff,
  requireRoles('MARKETING_MANAGER', 'OPERATIONS_MANAGER'),
  async (_req, res, next) => {
    try {
      const list = await prisma.subscriptions.findMany({
        include: { users: { select: { name: true, phone: true } } },
        orderBy: { created_at: 'desc' },
      })
      res.json({ ok: true, data: list })
    } catch (err) {
      next(err)
    }
  },
)

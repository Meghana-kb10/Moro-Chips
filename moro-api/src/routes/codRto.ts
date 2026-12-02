import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { requireRoles, requireStaff } from '../middleware/rbac.js'
import { recordAuditLog } from '../services/auditService.js'
import { assessCodRisk } from '../services/codRiskService.js'
import { dispatchCustomerNotification } from '../services/notificationService.js'

export const codRtoRouter: ExpressRouter = Router()

codRtoRouter.post('/cod/evaluate', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        pincode: z.string().regex(/^\d{6}$/),
        street: z.string().min(2),
        orderTotalPaise: z.number().int().min(0),
      })
      .parse(req.body)

    const [user, codSetting, priorCancelled] = await Promise.all([
      prisma.users.findUniqueOrThrow({ where: { id: req.user!.id } }),
      prisma.platform_settings.findUnique({ where: { key: 'cod.rules' } }),
      prisma.orders.count({ where: { user_id: req.user!.id, order_status: 'CANCELLED' } }),
    ])

    const rules = (codSetting?.value as Record<string, unknown> | undefined) || {}
    const assessment = assessCodRisk({
      pincode: body.pincode,
      street: body.street,
      orderTotalRs: body.orderTotalPaise / 100,
      rtoStrikeCount: user.rto_strike_count + (priorCancelled >= 3 ? 1 : 0),
    })

    const maxCodPaise = Number(rules.maxCodOrderPaise ?? 250000)
    const exceedsMax = body.orderTotalPaise > maxCodPaise

    const outcome =
      !assessment.codAllowed || exceedsMax
        ? 'RESTRICT_COD_OFFER_PREPAID'
        : assessment.partialCodRequired
          ? 'REQUIRE_PARTIAL_PREPAID'
          : assessment.riskTier === 'Low' && assessment.score <= 25
            ? 'ALLOW_COD_WITH_FEE'
            : 'REQUEST_WHATSAPP_CONFIRMATION'

    res.json({
      ok: true,
      data: {
        ...assessment,
        codAllowed: assessment.codAllowed && !exceedsMax,
        outcome,
        codFeePaise: Number(rules.codFeePaise ?? 4900),
        partialPrepaidDepositPaise: Number(rules.partialCodDepositPaise ?? 10000),
      },
    })
  } catch (err) {
    next(err)
  }
})

// Customer confirms COD order once (prevents duplicate confirmations)
codRtoRouter.post('/orders/:id/cod-confirm', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const order = await prisma.orders.findUnique({ where: { id } })
    if (!order || order.user_id !== req.user!.id) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
    }

    if (order.cod_confirm_status === 'CONFIRMED') {
      throw new AppError(409, 'COD_ALREADY_CONFIRMED', 'COD order was already confirmed')
    }
    if (order.cod_confirm_status !== 'PENDING') {
      throw new AppError(400, 'COD_CONFIRM_NOT_REQUIRED', 'Order is not awaiting COD confirmation')
    }

    const updated = await prisma.orders.update({
      where: { id: order.id },
      data: {
        cod_confirm_status: 'CONFIRMED',
        order_status: 'PROCESSING',
        updated_at: new Date(),
      },
    })

    await dispatchCustomerNotification({
      userId: order.user_id,
      template: 'COD_CONFIRMATION',
      variables: { orderNumber: order.order_number },
      forceTransactional: true,
    })

    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

// Customer submits NDR reattempt delivery instructions
codRtoRouter.post('/orders/:id/ndr-instructions', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const body = z.object({ instructions: z.string().min(5).max(300) }).parse(req.body)
    const order = await prisma.orders.findUnique({
      where: { id },
      include: { shipments: true },
    })
    if (!order || order.user_id !== req.user!.id) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
    }

    await recordAuditLog({
      userId: req.user!.id,
      action: 'NDR_CUSTOMER_INSTRUCTIONS',
      entityType: 'ORDER',
      entityId: order.id,
      newValues: { instructions: body.instructions },
      ipAddress: req.ip,
    })

    res.json({ ok: true, data: { orderId: order.id, instructionsSaved: true } })
  } catch (err) {
    next(err)
  }
})

// Operations triggers NDR reattempt
codRtoRouter.post(
  '/admin/orders/:id/ndr-reattempt',
  requireAuth,
  requireStaff,
  requireRoles('OPERATIONS_MANAGER', 'CUSTOMER_SUPPORT'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id)
      const order = await prisma.orders.findUnique({
        where: { id },
        include: { shipments: true },
      })
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')

      await prisma.$transaction(async (tx) => {
        await tx.orders.update({
          where: { id: order.id },
          data: { order_status: 'OUT_FOR_DELIVERY', updated_at: new Date() },
        })
        if (order.shipments[0]) {
          await tx.shipments.update({
            where: { id: order.shipments[0].id },
            data: { shipment_status: 'OUT_FOR_DELIVERY', updated_at: new Date() },
          })
        }
        await recordAuditLog(
          {
            userId: req.user!.id,
            action: 'NDR_REATTEMPT_DISPATCHED',
            entityType: 'ORDER',
            entityId: order.id,
            ipAddress: req.ip,
          },
          tx,
        )
      })

      await dispatchCustomerNotification({
        userId: order.user_id,
        template: 'NDR_REATTEMPT',
        variables: { orderNumber: order.order_number },
      })

      res.json({ ok: true, data: { orderId: order.id, status: 'OUT_FOR_DELIVERY' } })
    } catch (err) {
      next(err)
    }
  },
)

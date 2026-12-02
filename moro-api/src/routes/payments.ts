import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import {
  initiatePaymentSession,
  processPaymentWebhook,
  verifyCashfreeSignature,
} from '../services/cashfreeService.js'

export const paymentsRouter: ExpressRouter = Router()

const createPaymentSchema = z.object({
  orderId: z.string().min(1),
})

paymentsRouter.post('/create', requireAuth, async (req, res, next) => {
  try {
    const { orderId } = createPaymentSchema.parse(req.body)
    const session = await initiatePaymentSession(orderId, req.user!.id)
    res.json({ ok: true, data: session })
  } catch (err) {
    next(err)
  }
})

paymentsRouter.post('/webhook', async (req, res, next) => {
  try {
    const signature = String(req.headers['x-webhook-signature'] || '')
    const timestamp = String(req.headers['x-webhook-timestamp'] || '')
    const rawBuf = (req as unknown as { rawBody?: Buffer }).rawBody
    const rawStr = rawBuf ? rawBuf.toString('utf8') : JSON.stringify(req.body)

    if (!signature || !timestamp || !verifyCashfreeSignature({ timestamp, rawBody: rawStr, signature })) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Cashfree HMAC webhook signature')
    }

    const body = req.body as Record<string, unknown>
    const externalEventId = String(body.eventId || body.id || `${body.providerPaymentId}-${body.type}`)
    const providerPaymentId = String(body.providerPaymentId || '')
    const eventType = String(body.type || 'PAYMENT_SUCCESS_WEBHOOK')
    const status = body.status === 'FAILED' ? 'FAILED' : 'SUCCESSFUL'

    const result = await processPaymentWebhook({
      externalEventId,
      eventType,
      providerPaymentId,
      paymentStatus: status,
      gatewayRef: typeof body.gatewayRef === 'string' ? body.gatewayRef : undefined,
      rawPayload: body,
    })

    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

paymentsRouter.post('/:id/sandbox-simulate', requireAuth, async (req, res, next) => {
  try {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        403,
        'SANDBOX_DISABLED',
        'Sandbox payment simulation is disabled in production.',
      )
    }

    const { outcome } = z
      .object({ outcome: z.enum(['SUCCESSFUL', 'FAILED']).default('SUCCESSFUL') })
      .parse(req.body ?? {})

    const paymentId = String(req.params.id)
    const payment = await prisma.payments.findUnique({
      where: { id: paymentId },
      include: { orders: { select: { user_id: true, order_number: true } } },
    })

    if (!payment || payment.orders.user_id !== req.user!.id) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found')
    }
    if (payment.provider !== 'CASHFREE') {
      throw new AppError(
        400,
        'NOT_CASHFREE_PAYMENT',
        'Sandbox simulator applies only to Cashfree UPI / Card / Partial COD deposits.',
      )
    }

    const result = await processPaymentWebhook({
      externalEventId: `sbx_${payment.id}_${Date.now()}`,
      eventType:
        outcome === 'SUCCESSFUL' ? 'PAYMENT_SUCCESS_WEBHOOK' : 'PAYMENT_FAILED_WEBHOOK',
      providerPaymentId: payment.provider_payment_id,
      paymentStatus: outcome,
      gatewayRef: `cf_sbx_${payment.orders.order_number}_${Date.now()}`,
      rawPayload: { sandbox: true, outcome, orderNumber: payment.orders.order_number },
    })

    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

paymentsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const paymentId = String(req.params.id)
    const payment = await prisma.payments.findUnique({
      where: { id: paymentId },
      include: { orders: { select: { user_id: true, order_number: true, order_status: true } } },
    })
    if (!payment || payment.orders.user_id !== req.user!.id) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found')
    }
    res.json({ ok: true, data: payment })
  } catch (err) {
    next(err)
  }
})

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'
import { newId } from '../utils/orderNo.js'

export function verifyCashfreeSignature(params: {
  timestamp: string
  rawBody: string
  signature: string
}): boolean {
  const secret = env.CASHFREE_SECRET_KEY || env.CASHFREE_WEBHOOK_SECRET
  const signedPayload = `${params.timestamp}${params.rawBody}`
  const expected = createHmac('sha256', secret).update(signedPayload).digest('base64')
  const a = Buffer.from(expected)
  const b = Buffer.from(params.signature.trim())
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function initiatePaymentSession(orderId: string, userId: string) {
  const order = await prisma.orders.findUnique({
    where: { id: orderId },
    include: { payments: true, users: true },
  })
  if (!order || order.user_id !== userId) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
  }
  const payment = order.payments[0]
  if (!payment) throw new AppError(404, 'PAYMENT_RECORD_MISSING', 'Payment record missing')
  if (payment.status === 'SUCCESSFUL') {
    return {
      paymentId: payment.id,
      status: payment.status,
      alreadyPaid: true,
    }
  }

  const updated = await prisma.payments.update({
    where: { id: payment.id },
    data: { status: 'INITIATED' },
  })

  const isLiveConfigured = Boolean(env.CASHFREE_APP_ID && env.CASHFREE_SECRET_KEY)

  return {
    paymentId: updated.id,
    orderId: order.id,
    orderNumber: order.order_number,
    amountPaise: updated.amount_paise,
    provider: updated.provider,
    providerOrderId: updated.provider_payment_id,
    mode: isLiveConfigured ? 'cashfree_sandbox_api' : 'sandbox_simulator',
    paymentSessionId: `session_${updated.provider_payment_id}`,
    status: updated.status,
  }
}

export async function processPaymentWebhook(params: {
  externalEventId: string
  eventType: string
  providerPaymentId: string
  paymentStatus: 'SUCCESSFUL' | 'FAILED'
  gatewayRef?: string
  rawPayload: unknown
}) {
  const payloadHash = createHash('sha256')
    .update(JSON.stringify(params.rawPayload ?? {}))
    .digest('hex')

  // Idempotent lookup in webhook_events
  const existingEvent = await prisma.webhook_events.findUnique({
    where: {
      provider_external_event_id: {
        provider: 'CASHFREE',
        external_event_id: params.externalEventId,
      },
    },
  })
  if (existingEvent) {
    return { processed: false, duplicate: true, eventId: existingEvent.id }
  }

  const payment = await prisma.payments.findUnique({
    where: {
      provider_provider_payment_id: {
        provider: 'CASHFREE',
        provider_payment_id: params.providerPaymentId,
      },
    },
  })
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Matching payment record not found')
  }

  return prisma.$transaction(async (tx) => {
    await tx.webhook_events.create({
      data: {
        id: newId('whk'),
        provider: 'CASHFREE',
        external_event_id: params.externalEventId,
        event_type: params.eventType,
        payload_hash: payloadHash,
      },
    })

    const nextPaymentStatus =
      params.paymentStatus === 'SUCCESSFUL' ? 'SUCCESSFUL' : 'FAILED'

    const updatedPayment = await tx.payments.update({
      where: { id: payment.id },
      data: {
        status: nextPaymentStatus,
        payment_reference: params.gatewayRef ?? `cf_ref_${Date.now()}`,
        metadata: params.rawPayload as object,
      },
    })

    await tx.orders.update({
      where: { id: payment.order_id },
      data: {
        payment_status: nextPaymentStatus,
        order_status: nextPaymentStatus === 'SUCCESSFUL' ? 'PAYMENT_CONFIRMED' : 'ORDER_PLACED',
        updated_at: new Date(),
      },
    })

    return {
      processed: true,
      duplicate: false,
      paymentId: updatedPayment.id,
      status: updatedPayment.status,
      orderId: payment.order_id,
    }
  })
}

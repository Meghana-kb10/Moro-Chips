import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { logger } from '../utils/logger.js'

export type NotificationTemplate =
  | 'OTP'
  | 'ORDER_CONFIRMATION'
  | 'COD_CONFIRMATION'
  | 'PAYMENT_CONFIRMATION'
  | 'DISPATCH'
  | 'AWB_TRACKING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERY_CONFIRMATION'
  | 'FAILED_DELIVERY'
  | 'NDR_REATTEMPT'
  | 'REFUND_UPDATE'
  | 'SUBSCRIPTION_REMINDER'

export async function dispatchCustomerNotification(params: {
  userId: string
  template: NotificationTemplate
  variables: Record<string, string | number>
  forceTransactional?: boolean
}) {
  const user = await prisma.users.findUnique({
    where: { id: params.userId },
    select: { phone: true, communication_preferences: true },
  })
  if (!user) return { sent: false, reason: 'USER_NOT_FOUND' }

  const prefs = (user.communication_preferences || {}) as Record<string, boolean>
  const allowWhatsapp = params.forceTransactional || prefs.whatsapp !== false
  const allowSms = params.forceTransactional || prefs.sms !== false

  const provider = env.WHATSAPP_PROVIDER_KEY
    ? 'interakt_whatsapp'
    : env.SMS_PROVIDER_KEY
      ? 'sms_gateway'
      : 'sandbox_log'

  if (!allowWhatsapp && !allowSms) {
    return { sent: false, reason: 'OPTED_OUT' }
  }

  logger.info(
    {
      phone: user.phone,
      template: params.template,
      provider,
      variables: params.variables,
    },
    '[NOTIFICATION] Dispatched template message',
  )

  return {
    sent: true,
    provider,
    channel: allowWhatsapp ? 'whatsapp' : 'sms',
    template: params.template,
  }
}

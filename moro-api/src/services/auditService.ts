import type { Prisma } from '@prisma/client'
import { prisma } from '../db/prisma.js'
import { newId } from '../utils/orderNo.js'

export async function recordAuditLog(
  params: {
    userId?: string | null
    action: string
    entityType: string
    entityId: string
    previousValues?: unknown
    newValues?: unknown
    ipAddress?: string
  },
  tx?: Prisma.TransactionClient,
) {
  const client = tx ?? prisma
  return client.audit_logs.create({
    data: {
      id: newId('aud'),
      user_id: params.userId ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      previous_values: (params.previousValues ?? undefined) as Prisma.InputJsonValue | undefined,
      new_values: (params.newValues ?? undefined) as Prisma.InputJsonValue | undefined,
      ip_address: params.ipAddress ?? null,
    },
  })
}

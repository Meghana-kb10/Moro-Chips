import type { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'

export const newId = (prefix = ''): string =>
  prefix ? `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}` : randomUUID()

export async function nextOrderNo(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<{ val: bigint }[]>`SELECT nextval('moro_order_seq')::bigint AS val`
  const next = Number(rows[0].val)
  return `MORO-${next}`
}

export async function nextInvoiceNo(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<{ val: bigint }[]>`SELECT nextval('moro_invoice_seq')::bigint AS val`
  const next = Number(rows[0].val)
  const now = new Date()
  const fy = `${String(now.getFullYear()).slice(2)}${String((now.getFullYear() + 1) % 100).padStart(2, '0')}`
  return `MRO/${fy}/${String(next).padStart(5, '0')}`
}

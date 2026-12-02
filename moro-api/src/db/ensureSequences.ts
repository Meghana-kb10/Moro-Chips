import { prisma } from './prisma.js'
import { logger } from '../utils/logger.js'
import { newId } from '../utils/orderNo.js'

let bootstrapPromise: Promise<void> | null = null

async function runSequenceAndCouponBootstrap(): Promise<void> {
  // Native lock-free PostgreSQL sequences for high-concurrency order & invoice numbering
  await prisma.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS moro_order_seq START WITH 3000 INCREMENT BY 1;`)
  await prisma.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS moro_invoice_seq START WITH 1500 INCREMENT BY 1;`)

  // Always inspect actual MAX values across BOTH order_number and invoice_number, and call setval(..., true) so last_value is never repeated
  const [maxOrderRows, maxInvRows, settingsOrd, settingsInv] = await Promise.all([
    prisma.$queryRaw<{ max_num: string | null }[]>`
      SELECT COALESCE(MAX(NULLIF(regexp_replace(order_number, '\\D', '', 'g'), '')::bigint), 2999)::text AS max_num
      FROM orders
      WHERE order_number ~ '^MORO-[0-9]+$'
    `,
    prisma.$queryRaw<{ max_num: string | null }[]>`
      SELECT COALESCE(MAX(NULLIF(split_part(invoice_number, '/', 3), '')::bigint), 1499)::text AS max_num
      FROM orders
      WHERE invoice_number ~ '^MRO/[0-9]+/[0-9]+$'
    `,
    prisma.platform_settings.findUnique({ where: { key: 'seq_order_number' } }),
    prisma.platform_settings.findUnique({ where: { key: 'seq_invoice_number' } }),
  ])

  const minOrd = Math.max(
    3000,
    Number(maxOrderRows[0]?.max_num ?? 2999),
    typeof settingsOrd?.value === 'number' ? settingsOrd.value : 3000,
  )
  const minInv = Math.max(
    1500,
    Number(maxInvRows[0]?.max_num ?? 1499),
    typeof settingsInv?.value === 'number' ? settingsInv.value : 1500,
  )

  await prisma.$executeRawUnsafe(
    `SELECT setval('moro_order_seq', GREATEST((SELECT last_value FROM moro_order_seq), ${minOrd}), true);`,
  )
  await prisma.$executeRawUnsafe(
    `SELECT setval('moro_invoice_seq', GREATEST((SELECT last_value FROM moro_invoice_seq), ${minInv}), true);`,
  )

  // Seed storefront coupons additively so UI promo codes validate directly against PostgreSQL
  const startDate = new Date('2025-01-01T00:00:00.000Z')
  const expiryDate = new Date('2030-12-31T23:59:59.000Z')
  const defaultCoupons = [
    {
      code: 'QR100-MORO',
      discount_type: 'FIXED_PAISE' as const,
      discount_value: 10000,
      minimum_order_paise: 75000,
      maximum_discount_paise: null,
      per_user_limit: 5,
      stackable: false,
    },
    {
      code: 'PREPAID40',
      discount_type: 'FIXED_PAISE' as const,
      discount_value: 4000,
      minimum_order_paise: 69900,
      maximum_discount_paise: null,
      per_user_limit: 10,
      stackable: true,
    },
    {
      code: 'MORO10',
      discount_type: 'PERCENTAGE' as const,
      discount_value: 1000,
      minimum_order_paise: 49900,
      maximum_discount_paise: 15000,
      per_user_limit: 5,
      stackable: true,
    },
  ]

  for (const cpn of defaultCoupons) {
    await prisma.coupons.upsert({
      where: { code: cpn.code },
      update: {},
      create: {
        id: newId('cpn'),
        code: cpn.code,
        discount_type: cpn.discount_type,
        discount_value: cpn.discount_value,
        minimum_order_paise: cpn.minimum_order_paise,
        maximum_discount_paise: cpn.maximum_discount_paise,
        per_user_limit: cpn.per_user_limit,
        stackable: cpn.stackable,
        start_date: startDate,
        expiry_date: expiryDate,
        status: 'ACTIVE',
      },
    })
  }
}

export function ensureSequencesReady(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = runSequenceAndCouponBootstrap().catch((err) => {
      bootstrapPromise = null
      logger.error({ err: (err as Error).message }, 'Sequence & default coupon bootstrap failed')
      throw err
    })
  }
  return bootstrapPromise
}

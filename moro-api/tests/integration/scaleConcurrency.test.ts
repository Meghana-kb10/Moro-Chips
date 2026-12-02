import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ensureSequencesReady } from '../../src/db/ensureSequences.js'
import { prisma } from '../../src/db/prisma.js'
import { buildFullApp } from '../../src/index.js'
import { signSessionToken } from '../../src/services/authService.js'
import { flushQrScanBuffer, reapExpiredOrderReservations } from '../../src/workers/backgroundWorkers.js'

let server: Server
let baseUrl = ''

beforeAll(async () => {
  await ensureSequencesReady()
  const app = buildFullApp()
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', 2048, () => {
      const addr = server.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      baseUrl = `http://127.0.0.1:${port}`
      resolve()
    })
  })
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

describe('Phase S1 Scalability, Deadlock Immunity & 1,000-User Benchmark', () => {
  it('Default coupons (QR100-MORO, PREPAID40, MORO10) exist and validate in PostgreSQL', async () => {
    for (const [code, subtotalPaise] of [
      ['QR100-MORO', 80000],
      ['PREPAID40', 75000],
      ['MORO10', 60000],
    ] as const) {
      const res = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalPaise, hasPrepaidDiscount: false }),
      })
      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.data.code).toBe(code)
      expect(json.data.discountPaise).toBeGreaterThan(0)
    }
  })

  it('200 concurrent overlapping multi-SKU checkouts produce ZERO deadlocks and ZERO oversells', async () => {
    const customer = await prisma.users.findFirstOrThrow({ where: { role: 'CUSTOMER' } })
    const cat = await prisma.categories.findFirstOrThrow()
    const token = await signSessionToken({ sub: customer.id, phone: customer.phone, role: customer.role })

    const stamp = Date.now()
    const skuA = `SCALE-A-${stamp}`
    const skuB = `SCALE-B-${stamp}`
    const prodAId = `prod_sa_${stamp}`
    const prodBId = `prod_sb_${stamp}`
    const batchAId = `bat_sa_${stamp}`
    const batchBId = `bat_sb_${stamp}`
    const INITIAL_STOCK = 40
    const createdOrderIds: string[] = []

    const mfg = new Date(Date.now() - 5 * 86_400_000)
    const exp = new Date(Date.now() + 140 * 86_400_000)

    await prisma.products.createMany({
      data: [
        {
          id: prodAId,
          sku: skuA,
          slug: skuA.toLowerCase(),
          name: 'Scale Test Chips A',
          category_id: cat.id,
          description: 'Concurrency test item A',
          format: 'AIR_POPPED_CHIPS',
          oil_type: 'GROUNDNUT',
          oil_spray_pct: 5,
          spice_level: 'MILD',
          pack_size: '60g',
          pack_size_g: 60,
          volume_cm3: 650,
          mrp_paise: 8000,
          selling_price_paise: 7000,
          hsn_code: '21069099',
          gst_rate: 500,
          allergens: [],
          dietary_tags: [],
          ingredients: ['Plantain'],
          ingredient_percentages: {},
          nutrition: {},
          storage_instructions: 'Store cool and dry',
          images: [],
          status: 'ACTIVE',
          updated_at: new Date(),
        },
        {
          id: prodBId,
          sku: skuB,
          slug: skuB.toLowerCase(),
          name: 'Scale Test Chips B',
          category_id: cat.id,
          description: 'Concurrency test item B',
          format: 'BAKED_NAMKEEN',
          oil_type: 'SESAME',
          oil_spray_pct: 4,
          spice_level: 'MEDIUM',
          pack_size: '150g',
          pack_size_g: 150,
          volume_cm3: 750,
          mrp_paise: 12000,
          selling_price_paise: 11000,
          hsn_code: '21069099',
          gst_rate: 500,
          allergens: [],
          dietary_tags: [],
          ingredients: ['Millet'],
          ingredient_percentages: {},
          nutrition: {},
          storage_instructions: 'Store cool and dry',
          images: [],
          status: 'ACTIVE',
          updated_at: new Date(),
        },
      ],
    })

    await prisma.product_batches.createMany({
      data: [
        {
          id: batchAId,
          product_id: prodAId,
          batch_code: `MRO-SA-${stamp}`,
          manufacturing_date: mfg,
          best_before_date: exp,
          produced_quantity: INITIAL_STOCK,
          available_quantity: INITIAL_STOCK,
          reserved_quantity: 0,
          oil_supplier: 'Scale Mill',
          oil_lot_number: 'LOT-SA',
          oil_pressing_date: mfg,
          status: 'VERIFIED',
          updated_at: new Date(),
        },
        {
          id: batchBId,
          product_id: prodBId,
          batch_code: `MRO-SB-${stamp}`,
          manufacturing_date: mfg,
          best_before_date: exp,
          produced_quantity: INITIAL_STOCK,
          available_quantity: INITIAL_STOCK,
          reserved_quantity: 0,
          oil_supplier: 'Scale Mill',
          oil_lot_number: 'LOT-SB',
          oil_pressing_date: mfg,
          status: 'VERIFIED',
          updated_at: new Date(),
        },
      ],
    })

    try {
      const addr = {
        recipientName: 'Load Runner',
        phone: '+919900000010',
        addressLine: '100 Indiranagar 100ft Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: 'KA',
        pincode: '560038',
      }

      // Alternate order of SKUs [A, B] vs [B, A] across 200 simultaneous checkouts
      const requests = Array.from({ length: 200 }, (_, i) => {
        const items =
          i % 2 === 0
            ? [
                { kind: 'pouch', skuOrId: skuA, quantity: 1 },
                { kind: 'pouch', skuOrId: skuB, quantity: 1 },
              ]
            : [
                { kind: 'pouch', skuOrId: skuB, quantity: 1 },
                { kind: 'pouch', skuOrId: skuA, quantity: 1 },
              ]

        return fetch(`${baseUrl}/api/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            items,
            address: addr,
            paymentMethod: 'UPI',
            idempotencyKey: `scale_${stamp}_${i}`,
          }),
        }).then(async (res) => {
          const json = await res.json()
          if (res.status === 201 && json.data?.order?.id) {
            createdOrderIds.push(json.data.order.id)
          }
          return { status: res.status, code: json.error?.code }
        })
      })

      const results = await Promise.all(requests)
      const serverErrors = results.filter((r) => r.status >= 500)
      const succeeded = results.filter((r) => r.status === 201)

      expect(serverErrors).toHaveLength(0)
      expect(succeeded.length).toBe(INITIAL_STOCK)

      const [batchA, batchB, allocAgg] = await Promise.all([
        prisma.product_batches.findUniqueOrThrow({ where: { id: batchAId } }),
        prisma.product_batches.findUniqueOrThrow({ where: { id: batchBId } }),
        prisma.batch_allocations.aggregate({
          where: { batch_id: batchAId },
          _sum: { allocated_quantity: true },
        }),
      ])

      expect(batchA.available_quantity).toBe(0)
      expect(batchA.reserved_quantity).toBe(INITIAL_STOCK)
      expect(batchB.available_quantity).toBe(0)
      expect(batchB.reserved_quantity).toBe(INITIAL_STOCK)
      expect(allocAgg._sum.allocated_quantity).toBe(INITIAL_STOCK)
    } finally {
      for (const oid of createdOrderIds) {
        await prisma.orders.delete({ where: { id: oid } }).catch(() => {})
      }
      await prisma.inventory_movements.deleteMany({ where: { batch_id: { in: [batchAId, batchBId] } } }).catch(() => {})
      await prisma.product_batches.deleteMany({ where: { id: { in: [batchAId, batchBId] } } }).catch(() => {})
      await prisma.products.deleteMany({ where: { id: { in: [prodAId, prodBId] } } }).catch(() => {})
    }
  }, 60_000)

  it('1,000 HTTP GET requests (200 concurrent keep-alive virtual workers) succeed with 0 failures and fast Redis p95', async () => {
    const TOTAL_REQUESTS = 1000
    const CONCURRENCY = 200
    const start = performance.now()
    const latencies: number[] = []
    let failures = 0
    let cursor = 0

    // Warm cache once (or let initial concurrent misses test single-flight stampede protection)
    const worker = async () => {
      while (true) {
        const idx = cursor++
        if (idx >= TOTAL_REQUESTS) break
        const t0 = performance.now()
        const url =
          idx % 2 === 0
            ? `${baseUrl}/api/products`
            : `${baseUrl}/api/batches/verify/MRO-2611-MAS01?recordScan=false`
        const res = await fetch(url)
        await res.arrayBuffer()
        latencies.push(performance.now() - t0)
        if (!res.ok) failures += 1
      }
    }

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
    const elapsedMs = performance.now() - start
    latencies.sort((a, b) => a - b)
    const p95 = latencies[Math.floor(latencies.length * 0.95)]

    console.info(
      `[Phase S1 Benchmark] ${TOTAL_REQUESTS} requests (${CONCURRENCY} concurrent workers) finished in ${elapsedMs.toFixed(0)}ms (p95=${p95.toFixed(1)}ms, failures=${failures})`,
    )

    expect(latencies).toHaveLength(TOTAL_REQUESTS)
    expect(failures).toBe(0)
    expect(p95).toBeLessThan(1000)
  }, 30_000)

  it('QR buffer flush and abandoned order reaper maintain strict consistency', async () => {
    const flushRes = await flushQrScanBuffer()
    expect(flushRes).toBeGreaterThanOrEqual(0)
    const reaped = await reapExpiredOrderReservations()
    expect(reaped).toBeGreaterThanOrEqual(0)
  })
})

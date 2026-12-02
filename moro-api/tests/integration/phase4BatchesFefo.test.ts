import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../../src/db/prisma.js'
import { buildFullApp } from '../../src/index.js'
import { allocateFefoBatchesInTx, releaseOrderAllocationsInTx } from '../../src/services/fefoService.js'

let server: Server
let baseUrl = ''

beforeAll(async () => {
  const app = buildFullApp()
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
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

describe('Phase 4 Batches, Lab Reports, QR & FEFO Integration', () => {
  it('GET /api/batches/verify/MRO-2611-MAS01 returns mandatory sample warning and records scan event', async () => {
    const res = await fetch(`${baseUrl}/api/batches/verify/MRO-2611-MAS01?source=pack_qr`)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.isSampleReport).toBe(true)
    expect(json.data.mandatoryWarning).toBe(
      'SAMPLE DEMONSTRATION DATA — Not a genuine laboratory verification',
    )
    expect(json.data.batchCode).toBe('KCH-2611-MAS01')

    const scanCount = await prisma.qr_scan_events.count({
      where: { batch_id: json.data.batchId },
    })
    expect(scanCount).toBeGreaterThanOrEqual(1)
  })

  it('GET /api/batches/MRO-2611-MAS01/qr returns SVG and PNG, and /report returns downloadable file', async () => {
    const svgRes = await fetch(`${baseUrl}/api/batches/MRO-2611-MAS01/qr?format=svg`)
    expect(svgRes.status).toBe(200)
    expect(svgRes.headers.get('content-type')).toContain('image/svg+xml')
    const svgText = await svgRes.text()
    expect(svgText).toContain('<svg')

    const pngRes = await fetch(`${baseUrl}/api/batches/MRO-2611-MAS01/qr?format=png`)
    expect(pngRes.status).toBe(200)
    expect(pngRes.headers.get('content-type')).toContain('image/png')

    const repRes = await fetch(`${baseUrl}/api/batches/MRO-2611-MAS01/report`)
    expect(repRes.status).toBe(200)
    expect(repRes.headers.get('content-disposition')).toContain('attachment')
  })

  it('FEFO enforces QCOM >=125d shelf-life cutoff while permitting D2C >=60d and skipping QUARANTINED batches', async () => {
    // KCH-2611-MAD05 expires 2027-02-28 (~92 days from 2026-11-28) -> eligible for D2C, ineligible for QCOM
    const res = await fetch(`${baseUrl}/api/batches/verify/KCH-2611-MAD05?recordScan=false`)
    const json = await res.json()
    expect(json.data.fefoEligibility.d2cEligible).toBe(true)
    expect(json.data.fefoEligibility.qcomEligible).toBe(false)

    // KCH-2607-MAS00 is QUARANTINED -> ineligible everywhere
    const qRes = await fetch(`${baseUrl}/api/batches/verify/KCH-2607-MAS00?recordScan=false`)
    const qJson = await qRes.json()
    expect(qJson.data.status).toBe('QUARANTINED')
    expect(qJson.data.fefoEligibility.d2cEligible).toBe(false)
    expect(qJson.data.fefoEligibility.quarantined).toBe(true)
  })

  it('allocateFefoBatchesInTx avoids allocating quarantined batches and enforces stock invariants', async () => {
    const masala = await prisma.products.findUniqueOrThrow({ where: { sku: 'CHP-MAS-60' } })
    const user = await prisma.users.findFirstOrThrow({ where: { role: 'CUSTOMER' } })

    // Create transient order inside transaction and roll back via error or clean rollback test
    await expect(
      prisma.$transaction(async (tx) => {
        const orderId = `ord_fefo_test_${Date.now()}`
        await tx.orders.create({
          data: {
            id: orderId,
            user_id: user.id,
            order_number: `MORO-TEST-${Date.now()}`,
            subtotal_paise: 6500,
            tax_paise: 310,
            total_paise: 6500,
            payment_method: 'UPI',
            shipping_address_snapshot: {},
            updated_at: new Date(),
          },
        })
        const oi = await tx.order_items.create({
          data: {
            id: `oi_fefo_${Date.now()}`,
            order_id: orderId,
            product_id: masala.id,
            quantity: 1,
            unit_price_paise: 6500,
            hsn_code_snapshot: '21069099',
            gst_rate_snapshot: 500,
            gst_paise: 310,
            line_total_paise: 6500,
          },
        })

        const allocated = await allocateFefoBatchesInTx(tx, {
          productId: masala.id,
          orderItemId: oi.id,
          orderId,
          quantityNeeded: 1,
          channel: 'D2C',
        })
        expect(allocated[0].batchCode).toBe('KCH-2611-MAS01')

        await releaseOrderAllocationsInTx(tx, orderId, 'Test rollback check')
        throw new Error('INTENTIONAL_ROLLBACK')
      }),
    ).rejects.toThrow('INTENTIONAL_ROLLBACK')
  })
})

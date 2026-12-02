import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '../../src/config/env.js'
import { prisma } from '../../src/db/prisma.js'
import { buildFullApp } from '../../src/index.js'
import { signSessionToken } from '../../src/services/authService.js'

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

describe('Phase 7 Smart COD/RTO, NDR & Complaints Food-Safety Integration', () => {
  it('evaluates Low/Medium/High COD outcomes, prevents duplicate COD confirmations, handles NDR & never auto-restocks returned food', async () => {
    const customer = await prisma.users.findFirstOrThrow({ where: { role: 'CUSTOMER' } })
    const ops = await prisma.users.findFirstOrThrow({ where: { role: 'OPERATIONS_MANAGER' } })
    const custTok = await signSessionToken({ sub: customer.id, phone: customer.phone, role: customer.role })
    const opsTok = await signSessionToken({ sub: ops.id, phone: ops.phone, role: ops.role })

    // Evaluate COD tiers
    const medRes = await fetch(`${baseUrl}/api/cod/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
      body: JSON.stringify({ pincode: '302019', street: '12B Vaishali Nagar Jaipur', orderTotalPaise: 70000 }),
    })
    expect((await medRes.json()).data.outcome).toBe('REQUIRE_PARTIAL_PREPAID')

    const highRes = await fetch(`${baseUrl}/api/cod/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
      body: JSON.stringify({ pincode: '800001', street: '22 Boring Road Patna', orderTotalPaise: 70000 }),
    })
    expect((await highRes.json()).data.outcome).toBe('RESTRICT_COD_OFFER_PREPAID')

    // Create COD order in Low-risk 560064
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
      body: JSON.stringify({
        items: [{ kind: 'pouch', skuOrId: 'CHP-SLTP-60', quantity: 1 }],
        address: {
          recipientName: 'COD Tester',
          phone: customer.phone,
          addressLine: '42 12th Main Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          stateCode: 'KA',
          pincode: '560064',
        },
        paymentMethod: 'COD',
      }),
    })
    const orderJson = await orderRes.json()
    const orderId = orderJson.data.order.id

    try {
      // Confirm COD once -> 200; duplicate confirm -> 409
      const confirm1 = await fetch(`${baseUrl}/api/orders/${orderId}/cod-confirm`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${custTok}` },
      })
      expect(confirm1.status).toBe(200)

      const confirm2 = await fetch(`${baseUrl}/api/orders/${orderId}/cod-confirm`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${custTok}` },
      })
      expect(confirm2.status).toBe(409)

      // Book shipment -> trigger NDR webhook -> dispatch reattempt
      const shipRes = await fetch(`${baseUrl}/api/admin/shipments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opsTok}` },
        body: JSON.stringify({ orderId }),
      })
      const awb = (await shipRes.json()).data.shipment.awb_number

      const ndrWh = await fetch(`${baseUrl}/api/webhooks/shipping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-shiprocket-token': env.SHIPROCKET_WEBHOOK_TOKEN },
        body: JSON.stringify({ eventId: `ndr_${Date.now()}`, awbNumber: awb, eventStatus: 'NDR_RAISED' }),
      })
      expect(ndrWh.status).toBe(200)

      const reattempt = await fetch(`${baseUrl}/api/admin/orders/${orderId}/ndr-reattempt`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${opsTok}` },
      })
      expect((await reattempt.json()).data.status).toBe('OUT_FOR_DELIVERY')

      // Complaint + returned food disposition -> MUST NOT auto-increment available_quantity
      const batch = await prisma.product_batches.findUniqueOrThrow({ where: { batch_code: 'KCH-2611-SLTP04' } })
      const prod = await prisma.products.findUniqueOrThrow({ where: { sku: 'CHP-SLTP-60' } })
      const availBeforeReturn = batch.available_quantity

      const cmpRes = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
        body: JSON.stringify({
          orderId,
          issueType: 'CRUSHED_PRODUCT',
          description: 'Outer corner dented in courier van',
          imageUrls: ['https://cdn.morochips.in/evidence/box1.jpg'],
        }),
      })
      expect(cmpRes.status).toBe(201)
      const cmpId = (await cmpRes.json()).data.id

      const resolveRes = await fetch(`${baseUrl}/api/admin/complaints/${cmpId}/resolve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opsTok}` },
        body: JSON.stringify({
          status: 'RESOLVED',
          resolutionNotes: 'Returned crushed pack held for QA disposal',
          returnedFoodProductId: prod.id,
          returnedBatchId: batch.id,
          returnedQty: 1,
        }),
      })
      expect(resolveRes.status).toBe(200)

      const batchAfter = await prisma.product_batches.findUniqueOrThrow({ where: { id: batch.id } })
      expect(batchAfter.available_quantity).toBe(availBeforeReturn)

      const unsellableCount = await prisma.inventory_movements.count({
        where: { reference_id: cmpId, movement_type: 'RETURN_UNSELLABLE' },
      })
      expect(unsellableCount).toBe(1)
    } finally {
      const items = await prisma.order_items.findMany({
        where: { order_id: orderId },
        include: { batch_allocations: true },
      })
      for (const item of items) {
        for (const alloc of item.batch_allocations) {
          await prisma.product_batches.update({
            where: { id: alloc.batch_id },
            data: {
              reserved_quantity: { decrement: alloc.allocated_quantity },
              available_quantity: { increment: alloc.allocated_quantity },
            },
          })
        }
      }
      await prisma.orders.delete({ where: { id: orderId } }).catch(() => {})
    }
  })
})

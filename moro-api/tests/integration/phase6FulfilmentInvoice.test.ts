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

describe('Phase 6 Carton Matching, Shiprocket & GST Invoice PDF Integration', () => {
  it('checks serviceability, creates order, books shipment with audited override, emits PDF invoice & label, and processes shipping webhook idempotently', async () => {
    const svcRes = await fetch(`${baseUrl}/api/shipments/serviceability?pincode=560064&weightG=1100`)
    expect(svcRes.status).toBe(200)
    const svcJson = await svcRes.json()
    expect(svcJson.data.serviceable).toBe(true)
    expect(svcJson.data.stateCode).toBe('KA')

    const customer = await prisma.users.findFirstOrThrow({ where: { role: 'CUSTOMER' } })
    const ops = await prisma.users.findFirstOrThrow({ where: { role: 'OPERATIONS_MANAGER' } })
    const custTok = await signSessionToken({ sub: customer.id, phone: customer.phone, role: customer.role })
    const opsTok = await signSessionToken({ sub: ops.id, phone: ops.phone, role: ops.role })

    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
      body: JSON.stringify({
        items: [{ kind: 'pouch', skuOrId: 'CHP-MAS-60', quantity: 2 }],
        address: {
          recipientName: 'Invoice Test User',
          phone: customer.phone,
          addressLine: '42 12th Main Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          stateCode: 'KA',
          pincode: '560064',
        },
        paymentMethod: 'UPI',
      }),
    })
    expect(orderRes.status).toBe(201)
    const orderJson = await orderRes.json()
    const orderId = orderJson.data.order.id

    try {
      // Download GST Tax Invoice PDF
      const invRes = await fetch(`${baseUrl}/api/orders/${orderId}/invoice.pdf`, {
        headers: { Authorization: `Bearer ${custTok}` },
      })
      expect(invRes.status).toBe(200)
      expect(invRes.headers.get('content-type')).toContain('application/pdf')
      const invBuf = Buffer.from(await invRes.arrayBuffer())
      expect(invBuf.subarray(0, 5).toString()).toBe('%PDF-')

      // Admin shipment creation with manual carton override -> triggers CARTON_OVERRIDE audit log
      const shipRes = await fetch(`${baseUrl}/api/admin/shipments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opsTok}` },
        body: JSON.stringify({
          orderId,
          overrideCartonCode: 'CARTON_1_5KG',
        }),
      })
      expect(shipRes.status).toBe(201)
      const shipJson = await shipRes.json()
      const shipmentId = shipJson.data.shipment.id
      const awbNumber = shipJson.data.shipment.awb_number
      expect(shipJson.data.cartonMatch.wasOverridden).toBe(true)

      const overrideLogs = await prisma.audit_logs.count({
        where: { action: 'CARTON_OVERRIDE', entity_id: shipmentId },
      })
      expect(overrideLogs).toBe(1)

      // Download Shipping Label PDF
      const lblRes = await fetch(`${baseUrl}/api/shipments/${shipmentId}/label.pdf`, {
        headers: { Authorization: `Bearer ${opsTok}` },
      })
      expect(lblRes.status).toBe(200)
      const lblBuf = Buffer.from(await lblRes.arrayBuffer())
      expect(lblBuf.subarray(0, 5).toString()).toBe('%PDF-')

      // Shipping webhook (idempotent)
      const whPayload = {
        eventId: `ship_evt_${Date.now()}`,
        awbNumber,
        eventStatus: 'DELIVERED',
      }
      const whRes = await fetch(`${baseUrl}/api/webhooks/shipping`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-shiprocket-token': env.SHIPROCKET_WEBHOOK_TOKEN,
        },
        body: JSON.stringify(whPayload),
      })
      expect(whRes.status).toBe(200)
      const whJson = await whRes.json()
      expect(whJson.data.processed).toBe(true)

      const dupRes = await fetch(`${baseUrl}/api/webhooks/shipping`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-shiprocket-token': env.SHIPROCKET_WEBHOOK_TOKEN,
        },
        body: JSON.stringify(whPayload),
      })
      const dupJson = await dupRes.json()
      expect(dupJson.data.duplicate).toBe(true)
    } finally {
      // Restore reserved stock cleanly before deleting test order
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

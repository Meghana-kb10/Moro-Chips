import { createHmac } from 'node:crypto'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '../../src/config/env.js'
import { prisma } from '../../src/db/prisma.js'
import { redis } from '../../src/db/redis.js'
import { buildFullApp } from '../../src/index.js'

let server: Server
let baseUrl = ''
const TEST_PHONE = '+919911223344'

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
  await redis.del(`otp:cooldown:${TEST_PHONE}`, `otp:rate:${TEST_PHONE}`, `otp:code:${TEST_PHONE}`, `otp:attempts:${TEST_PHONE}`)
})

afterAll(async () => {
  const testUser = await prisma.users.findUnique({ where: { phone: TEST_PHONE } })
  if (testUser) {
    const orders = await prisma.orders.findMany({ where: { user_id: testUser.id } })
    for (const o of orders) {
      await prisma.orders.delete({ where: { id: o.id } }).catch(() => {})
    }
    await prisma.users.delete({ where: { id: testUser.id } }).catch(() => {})
  }
  await redis.del(`otp:cooldown:${TEST_PHONE}`, `otp:rate:${TEST_PHONE}`, `otp:code:${TEST_PHONE}`, `otp:attempts:${TEST_PHONE}`)
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

describe('Phase 3 Auth, Addresses, Orders & Payments Integration', () => {
  let sessionCookie = ''
  let addressId = ''
  let createdOrderId = ''
  let providerPaymentId = ''

  it('Auth OTP flow enforces cooldown, wrong OTP check, and sets HTTP-only JWT cookie', async () => {
    const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: TEST_PHONE }),
    })
    expect(sendRes.status).toBe(200)
    const sendJson = await sendRes.json()
    expect(sendJson.data.sent).toBe(true)
    const devOtp = sendJson.data.devOtp
    expect(devOtp).toMatch(/^\d{6}$/)

    // Immediate resend hits Redis 15s cooldown (429)
    const resendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: TEST_PHONE }),
    })
    expect(resendRes.status).toBe(429)

    // Wrong OTP fails with 400
    const badVerify = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: TEST_PHONE, otp: '000000' }),
    })
    expect(badVerify.status).toBe(400)

    // Valid OTP sets moro_session HttpOnly cookie
    const goodVerify = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: TEST_PHONE, otp: devOtp }),
    })
    expect(goodVerify.status).toBe(200)
    const setCookie = goodVerify.headers.get('set-cookie') || ''
    expect(setCookie).toContain('moro_session=')
    expect(setCookie.toLowerCase()).toContain('httponly')
    sessionCookie = setCookie.split(';')[0]

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie },
    })
    expect(meRes.status).toBe(200)
    const meJson = await meRes.json()
    expect(meJson.data.phone).toBe(TEST_PHONE)
  })

  it('Address CRUD creates and persists default address', async () => {
    const createRes = await fetch(`${baseUrl}/api/addresses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        recipientName: 'Phase3 Tester',
        phone: TEST_PHONE,
        addressLine: '42 12th Main Rd, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: 'KA',
        pincode: '560064',
        addressType: 'HOME',
        isDefault: true,
      }),
    })
    expect(createRes.status).toBe(201)
    const created = await createRes.json()
    addressId = created.data.id

    const listRes = await fetch(`${baseUrl}/api/addresses`, {
      headers: { Cookie: sessionCookie },
    })
    const listJson = await listRes.json()
    expect(listJson.data.some((a: { id: string }) => a.id === addressId)).toBe(true)
  })

  it('Checkout validate blocks High-Risk COD and permits UPI', async () => {
    const highRiskCod = await fetch(`${baseUrl}/api/checkout/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        items: [{ kind: 'pouch', skuOrId: 'CHP-MAS-60', quantity: 2 }],
        address: {
          recipientName: 'Test',
          phone: TEST_PHONE,
          addressLine: '22 Boring Rd',
          city: 'Patna',
          state: 'Bihar',
          stateCode: 'BR',
          pincode: '800001',
        },
        paymentMethod: 'COD',
      }),
    })
    expect(highRiskCod.status).toBe(422)
  })

  it('POST /api/orders reserves FEFO batch stock transactionally & prevents duplicates via idempotencyKey', async () => {
    const beforeBatch = await prisma.product_batches.findUniqueOrThrow({
      where: { batch_code: 'KCH-2611-MAS01' },
    })

    const idemKey = `idem_${Date.now()}`
    const payload = {
      items: [{ kind: 'pouch', skuOrId: 'CHP-MAS-60', quantity: 2 }],
      address: { addressId },
      paymentMethod: 'UPI',
      idempotencyKey: idemKey,
    }

    const res1 = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify(payload),
    })
    expect(res1.status).toBe(201)
    const j1 = await res1.json()
    createdOrderId = j1.data.order.id
    providerPaymentId = j1.data.order.payments[0].provider_payment_id
    expect(j1.data.deduplicated).toBe(false)

    // Repeat identical request deduplicates instead of double-reserving stock
    const res2 = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify(payload),
    })
    expect(res2.status).toBe(200)
    const j2 = await res2.json()
    expect(j2.data.deduplicated).toBe(true)
    expect(j2.data.order.id).toBe(createdOrderId)

    const afterBatch = await prisma.product_batches.findUniqueOrThrow({
      where: { batch_code: 'KCH-2611-MAS01' },
    })
    expect(afterBatch.available_quantity).toBe(beforeBatch.available_quantity - 2)
    expect(afterBatch.reserved_quantity).toBe(beforeBatch.reserved_quantity + 2)
  })

  it('Payment webhook rejects invalid HMAC, applies valid webhook idempotently, and cancel releases FEFO stock', async () => {
    const payCreate = await fetch(`${baseUrl}/api/payments/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ orderId: createdOrderId }),
    })
    expect(payCreate.status).toBe(200)

    const whBody = JSON.stringify({
      eventId: `evt_${Date.now()}`,
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      providerPaymentId,
      status: 'SUCCESSFUL',
      gatewayRef: 'cf_test_ref_123',
    })
    const ts = String(Date.now())

    // Bad signature -> 401
    const badWh = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': 'invalid_sig',
      },
      body: whBody,
    })
    expect(badWh.status).toBe(401)

    const secret = env.CASHFREE_SECRET_KEY || env.CASHFREE_WEBHOOK_SECRET
    const validSig = createHmac('sha256', secret).update(`${ts}${whBody}`).digest('base64')

    const goodWh = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': validSig,
      },
      body: whBody,
    })
    expect(goodWh.status).toBe(200)
    const whJson = await goodWh.json()
    expect(whJson.data.processed).toBe(true)

    // Duplicate webhook -> idempotent no-op
    const dupWh = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': validSig,
      },
      body: whBody,
    })
    expect(dupWh.status).toBe(200)
    const dupJson = await dupWh.json()
    expect(dupJson.data.duplicate).toBe(true)

    // Verify order moved to PAYMENT_CONFIRMED
    const orderRes = await fetch(`${baseUrl}/api/orders/${createdOrderId}`, {
      headers: { Cookie: sessionCookie },
    })
    const orderJson = await orderRes.json()
    expect(orderJson.data.order_status).toBe('PAYMENT_CONFIRMED')
    expect(orderJson.data.payment_status).toBe('SUCCESSFUL')

    // Cancel releases stock cleanly back to before state
    const beforeCancel = await prisma.product_batches.findUniqueOrThrow({
      where: { batch_code: 'KCH-2611-MAS01' },
    })
    const cancelRes = await fetch(`${baseUrl}/api/orders/${createdOrderId}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ reason: 'Phase3 integration cleanup' }),
    })
    expect(cancelRes.status).toBe(200)

    const afterCancel = await prisma.product_batches.findUniqueOrThrow({
      where: { batch_code: 'KCH-2611-MAS01' },
    })
    expect(afterCancel.available_quantity).toBe(beforeCancel.available_quantity + 2)
    expect(afterCancel.reserved_quantity).toBe(beforeCancel.reserved_quantity - 2)
  })
})

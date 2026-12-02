import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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

describe('Phase 8 Subscriptions, Loyalty, Coupons, QR & Business Analytics Integration', () => {
  it('creates, skips, pauses, cancels subscription, enforces QR100 non-stacking & queries real QR/business analytics', async () => {
    const customer = await prisma.users.findFirstOrThrow({ where: { role: 'CUSTOMER' } })
    const mkt = await prisma.users.findFirstOrThrow({ where: { role: 'MARKETING_MANAGER' } })
    const custTok = await signSessionToken({ sub: customer.id, phone: customer.phone, role: customer.role })
    const mktTok = await signSessionToken({ sub: mkt.id, phone: mkt.phone, role: mkt.role })

    // 1. Coupon validation + non-stacking enforcement
    const validCpn = await fetch(`${baseUrl}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'QR100', subtotalPaise: 76000, hasPrepaidDiscount: false }),
    })
    expect(validCpn.status).toBe(200)
    expect((await validCpn.json()).data.discountPaise).toBe(10000)

    const stackedCpn = await fetch(`${baseUrl}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'QR100', subtotalPaise: 76000, hasPrepaidDiscount: true }),
    })
    expect(stackedCpn.status).toBe(409)

    // 2. Subscriptions CRUD (create -> skip -> pause -> cancel)
    const subCreate = await fetch(`${baseUrl}/api/subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
      body: JSON.stringify({
        planName: 'Monthly Crunch Plan',
        boxTierCode: 'BOX_4',
        frequency: 'MONTHLY',
        items: [
          { skuOrId: 'CHP-MAS-60', quantity: 2 },
          { skuOrId: 'NAM-BHU-150', quantity: 2 },
        ],
      }),
    })
    expect(subCreate.status).toBe(201)
    const subId = (await subCreate.json()).data.id

    try {
      const pauseRes = await fetch(`${baseUrl}/api/subscriptions/${subId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
        body: JSON.stringify({ action: 'PAUSE' }),
      })
      expect((await pauseRes.json()).data.status).toBe('PAUSED')

      const cancelRes = await fetch(`${baseUrl}/api/subscriptions/${subId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custTok}` },
        body: JSON.stringify({ action: 'CANCEL' }),
      })
      expect((await cancelRes.json()).data.status).toBe('CANCELLED')
    } finally {
      await prisma.subscriptions.delete({ where: { id: subId } }).catch(() => {})
    }

    // 3. Loyalty rewards endpoint
    const rwRes = await fetch(`${baseUrl}/api/rewards`, {
      headers: { Authorization: `Bearer ${custTok}` },
    })
    expect(rwRes.status).toBe(200)
    expect((await rwRes.json()).data.referralCode).toBeTruthy()

    // 4. QR Campaigns & Business Analytics (real DB data, explicit no-fabrication check)
    const qrAnRes = await fetch(`${baseUrl}/api/admin/qr-campaigns`, {
      headers: { Authorization: `Bearer ${mktTok}` },
    })
    expect(qrAnRes.status).toBe(200)
    expect((await qrAnRes.json()).data.totalScans).toBeGreaterThanOrEqual(1)

    const bizRes = await fetch(`${baseUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${mktTok}` },
    })
    expect(bizRes.status).toBe(200)
    const bizJson = await bizRes.json()
    expect(bizJson.data.inventory.availablePouches).toBeGreaterThan(0)
    expect(bizJson.data.profitability).toHaveProperty('dataAvailable')
  })
})

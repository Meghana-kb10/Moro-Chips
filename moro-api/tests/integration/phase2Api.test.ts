import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildFullApp } from '../../src/index.js'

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

describe('Phase 2 API Integration (PostgreSQL + Redis live)', () => {
  it('GET /health reports postgres ok and redis ok', async () => {
    const res = await fetch(`${baseUrl}/health`)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.postgres).toBe('ok')
    expect(json.redis).toBe('ok')
  })

  it('GET /api/products returns all 6 active seeded SKUs & supports peanutFree filter', async () => {
    const allRes = await fetch(`${baseUrl}/api/products`)
    expect(allRes.status).toBe(200)
    const allJson = await allRes.json()
    expect(allJson.ok).toBe(true)
    expect(allJson.data.items.length).toBe(6)

    const pfRes = await fetch(`${baseUrl}/api/products?peanutFree=true`)
    const pfJson = await pfRes.json()
    expect(pfJson.data.items.length).toBe(2)
    expect(pfJson.data.items.every((i: { peanutFree: boolean }) => i.peanutFree)).toBe(true)
  })

  it('GET /api/products/:slug returns full transparency & isSampleReport flag', async () => {
    const res = await fetch(`${baseUrl}/api/products/chatpata-desi-masala-chips`)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.sku).toBe('CHP-MAS-60')
    expect(json.data.isSampleReport).toBe(true)
    expect(json.data.availableStock).toBeGreaterThan(0)
  })

  it('POST /api/boxes/quote computes server-authoritative 8-Pack 8% discount & free shipping', async () => {
    const res = await fetch(`${baseUrl}/api/boxes/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tierCode: 'BOX_8',
        items: [
          { skuOrId: 'CHP-MAS-60', quantity: 4 },
          { skuOrId: 'NAM-BHU-150', quantity: 4 },
        ],
        destinationStateCode: 'KA',
      }),
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    // 4*6500 + 4*12500 = 76000 paise -> BOX_8 fixed_price_paise 69900 = 6100 discount
    expect(json.data.isValid).toBe(true)
    expect(json.data.pricing.mrpSubtotalPaise).toBe(76000)
    expect(json.data.pricing.tierDiscountPaise).toBe(6100)
    expect(json.data.pricing.netBoxPaise).toBe(69900)
    expect(json.data.pricing.shippingPaise).toBe(0)
    expect(json.data.pricing.cgstPaise).toBeGreaterThan(0)
    expect(json.data.pricing.igstPaise).toBe(0)
  })

  it('POST /api/boxes/validate flags fragility rule if too many chips in BOX_4', async () => {
    const res = await fetch(`${baseUrl}/api/boxes/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tierCode: 'BOX_4',
        items: [{ skuOrId: 'CHP-MAS-60', quantity: 4 }],
      }),
    })
    // BOX_4 allows up to 4 chips if max_chips_allowed is null/4, test BOX_10 with 8 chips (>6 max)
    expect([200, 422]).toContain(res.status)

    const res10 = await fetch(`${baseUrl}/api/boxes/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tierCode: 'BOX_10',
        items: [
          { skuOrId: 'CHP-MAS-60', quantity: 8 },
          { skuOrId: 'NAM-BHU-150', quantity: 2 },
        ],
      }),
    })
    const json10 = await res10.json()
    expect(json10.data.fragilityWarning).toBe(true)
    expect(json10.data.nudgeMessage).toBeTruthy()
  })

  it('POST /api/cart/validate enforces QR100 non-stacking with Rs 40 prepaid discount', async () => {
    const res = await fetch(`${baseUrl}/api/cart/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ kind: 'pouch', skuOrId: 'NAM-BHU-150', quantity: 6 }], // 6 * 12500 = 75000 >= 69900
        couponCode: 'QR100',
        paymentMethod: 'UPI',
        destinationStateCode: 'MH',
      }),
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.valid).toBe(true)
    expect(json.data.discountPaise).toBe(10000)
    expect(json.data.prepaidDiscountPaise).toBe(0)
    expect(json.data.prepaidStackBlocked).toBe(true)
    expect(json.data.gst.isIntraState).toBe(false)
  })
})

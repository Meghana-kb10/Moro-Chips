import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../../src/db/prisma.js'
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

describe('Phase W1 Persistent Cart & Content APIs', () => {
  it('PUT /api/cart issues moro_guest cookie, persists carts + cart_items in Postgres, and GET /api/cart restores it', async () => {
    const putRes = await fetch(`${baseUrl}/api/cart`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            kind: 'box',
            quantity: 1,
            tierCode: 'BOX_4',
            items: [
              { skuOrId: 'CHP-MAS-60', quantity: 2 },
              { skuOrId: 'NAM-BHU-150', quantity: 2 },
            ],
          },
          { kind: 'pouch', skuOrId: 'CHP-SLTP-60', quantity: 1 },
        ],
        couponCode: 'MORO10',
      }),
    })

    expect(putRes.status).toBe(200)
    const setCookie = putRes.headers.get('set-cookie') || ''
    expect(setCookie).toContain('moro_guest=')
    const guestCookie = setCookie.split(';')[0]
    const guestToken = guestCookie.replace('moro_guest=', '')

    try {
      const getRes = await fetch(`${baseUrl}/api/cart`, {
        headers: { Cookie: guestCookie },
      })
      expect(getRes.status).toBe(200)
      const getJson = await getRes.json()
      expect(getJson.data.appliedPromo).toBe('MORO10')
      expect(getJson.data.items.length).toBe(2)

      const dbCart = await prisma.carts.findUnique({
        where: { guest_token: guestToken },
        include: { cart_items: true },
      })
      expect(dbCart).not.toBeNull()
      expect(dbCart!.cart_items.length).toBeGreaterThanOrEqual(3)
    } finally {
      await prisma.carts.deleteMany({ where: { guest_token: guestToken } }).catch(() => {})
    }
  })

  it('GET /api/ingredients and GET /api/recipes return canonical backend content', async () => {
    const [ingRes, recRes] = await Promise.all([
      fetch(`${baseUrl}/api/ingredients`),
      fetch(`${baseUrl}/api/recipes`),
    ])
    expect(ingRes.status).toBe(200)
    expect(recRes.status).toBe(200)
    const ingJson = await ingRes.json()
    const recJson = await recRes.json()
    expect(ingJson.data.oils.length).toBeGreaterThanOrEqual(2)
    expect(recJson.data.length).toBeGreaterThanOrEqual(2)
  })
})

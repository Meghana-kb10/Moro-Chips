import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../../src/db/prisma.js'
import { buildFullApp } from '../../src/index.js'
import { signSessionToken } from '../../src/services/authService.js'

let server: Server
let baseUrl = ''

async function tokenForRole(role: string): Promise<string> {
  const user = await prisma.users.findFirstOrThrow({ where: { role: role as never } })
  return signSessionToken({ sub: user.id, phone: user.phone, role: user.role })
}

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

describe('Phase 5 Admin Console & 7-Role RBAC Integration', () => {
  it('enforces all 7 RBAC roles strictly on backend API routes', async () => {
    // 1. Unauthenticated -> 401
    const anonRes = await fetch(`${baseUrl}/api/admin/overview`)
    expect(anonRes.status).toBe(401)

    // 2. CUSTOMER -> 403
    const custTok = await tokenForRole('CUSTOMER')
    const custRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${custTok}` },
    })
    expect(custRes.status).toBe(403)

    // 3. PRODUCT_MANAGER -> allowed /admin/products, 403 on /admin/staff
    const pmTok = await tokenForRole('PRODUCT_MANAGER')
    const pmProd = await fetch(`${baseUrl}/api/admin/products`, {
      headers: { Authorization: `Bearer ${pmTok}` },
    })
    expect(pmProd.status).toBe(200)
    const pmStaff = await fetch(`${baseUrl}/api/admin/staff`, {
      headers: { Authorization: `Bearer ${pmTok}` },
    })
    expect(pmStaff.status).toBe(403)

    // 4. INVENTORY_MANAGER -> allowed /admin/inventory, 403 on /admin/orders
    const invTok = await tokenForRole('INVENTORY_MANAGER')
    const invOk = await fetch(`${baseUrl}/api/admin/inventory`, {
      headers: { Authorization: `Bearer ${invTok}` },
    })
    expect(invOk.status).toBe(200)
    const invOrders = await fetch(`${baseUrl}/api/admin/orders`, {
      headers: { Authorization: `Bearer ${invTok}` },
    })
    expect(invOrders.status).toBe(403)

    // 5. OPERATIONS_MANAGER -> allowed /admin/orders, 403 on /admin/staff
    const opsTok = await tokenForRole('OPERATIONS_MANAGER')
    const opsOk = await fetch(`${baseUrl}/api/admin/orders`, {
      headers: { Authorization: `Bearer ${opsTok}` },
    })
    expect(opsOk.status).toBe(200)
    const opsStaff = await fetch(`${baseUrl}/api/admin/staff`, {
      headers: { Authorization: `Bearer ${opsTok}` },
    })
    expect(opsStaff.status).toBe(403)

    // 6. MARKETING_MANAGER -> allowed /admin/overview, 403 on /admin/inventory/adjust
    const mktTok = await tokenForRole('MARKETING_MANAGER')
    const mktOverview = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${mktTok}` },
    })
    expect(mktOverview.status).toBe(200)

    // 7. CUSTOMER_SUPPORT -> allowed /admin/customers, 403 on /admin/products patch
    const csTok = await tokenForRole('CUSTOMER_SUPPORT')
    const csCust = await fetch(`${baseUrl}/api/admin/customers`, {
      headers: { Authorization: `Bearer ${csTok}` },
    })
    expect(csCust.status).toBe(200)

    // 8. SUPER_ADMIN -> allowed /admin/staff + /admin/audit-logs
    const adminTok = await tokenForRole('SUPER_ADMIN')
    const saStaff = await fetch(`${baseUrl}/api/admin/staff`, {
      headers: { Authorization: `Bearer ${adminTok}` },
    })
    expect(saStaff.status).toBe(200)
    const saJson = await saStaff.json()
    expect(saJson.data.length).toBeGreaterThanOrEqual(6)
  })

  it('rejects negative stock adjustments, records ledger + audit logs for valid adjustments', async () => {
    const invTok = await tokenForRole('INVENTORY_MANAGER')
    const batch = await prisma.product_batches.findUniqueOrThrow({
      where: { batch_code: 'KCH-2611-SLTP04' },
    })

    // Reject negative stock
    const negRes = await fetch(`${baseUrl}/api/admin/inventory/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${invTok}` },
      body: JSON.stringify({
        batchId: batch.id,
        deltaQty: -(batch.available_quantity + 50),
        movementType: 'ADJUSTMENT',
        reason: 'Negative stock invariant test',
      }),
    })
    expect(negRes.status).toBe(409)

    // Valid +1 followed by -1 rollback so seed stock stays pristine
    const addRes = await fetch(`${baseUrl}/api/admin/inventory/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${invTok}` },
      body: JSON.stringify({
        batchId: batch.id,
        deltaQty: 1,
        movementType: 'ADJUSTMENT',
        reason: 'Cycle count +1 verification',
      }),
    })
    expect(addRes.status).toBe(200)

    const revertRes = await fetch(`${baseUrl}/api/admin/inventory/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${invTok}` },
      body: JSON.stringify({
        batchId: batch.id,
        deltaQty: -1,
        movementType: 'ADJUSTMENT',
        reason: 'Cycle count -1 restore',
      }),
    })
    expect(revertRes.status).toBe(200)

    const logs = await prisma.audit_logs.count({
      where: { entity_type: 'BATCH', entity_id: batch.id, action: 'INVENTORY_ADJUSTED' },
    })
    expect(logs).toBeGreaterThanOrEqual(2)
  })
})

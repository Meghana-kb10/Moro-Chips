import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../../db/prisma.js'
import { requireAuth } from '../../middleware/auth.js'
import { AppError } from '../../middleware/errorHandler.js'
import { requireRoles, requireStaff } from '../../middleware/rbac.js'
import { recordAuditLog } from '../../services/auditService.js'
import { invalidateBatchCache, invalidateCatalogCache } from '../../services/cacheService.js'
import { releaseOrderAllocationsInTx } from '../../services/fefoService.js'
import { newId } from '../../utils/orderNo.js'

export const adminRouter: ExpressRouter = Router()
adminRouter.use(requireAuth, requireStaff)

// 8.1 Overview Dashboard KPIs (real DB queries only)
adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const now = new Date()
    const nearExpiryCutoff = new Date(now.getTime() + 65 * 24 * 60 * 60 * 1000)

    const [orders, customers, batches, products] = await Promise.all([
      prisma.orders.findMany({
        select: {
          id: true,
          order_number: true,
          total_paise: true,
          order_status: true,
          payment_method: true,
          payment_status: true,
          rto_risk_score: true,
          created_at: true,
        },
        orderBy: { created_at: 'desc' },
      }),
      prisma.users.findMany({
        where: { role: 'CUSTOMER' },
        select: { id: true, _count: { select: { orders: true } } },
      }),
      prisma.product_batches.findMany({
        include: { products: { select: { name: true, sku: true, low_stock_threshold: true } } },
      }),
      prisma.products.findMany({
        select: { id: true, name: true, sku: true, low_stock_threshold: true, status: true },
      }),
    ])

    const paidOrders = orders.filter((o) => o.order_status !== 'CANCELLED')
    const revenuePaise = paidOrders.reduce((s, o) => s + o.total_paise, 0)
    const aovPaise = paidOrders.length > 0 ? Math.round(revenuePaise / paidOrders.length) : 0
    const repeatCustomers = customers.filter((c) => c._count.orders > 1).length

    const stockByProduct = new Map<string, number>()
    for (const b of batches) {
      if (b.status === 'VERIFIED') {
        stockByProduct.set(b.product_id, (stockByProduct.get(b.product_id) ?? 0) + b.available_quantity)
      }
    }

    const lowStockProducts = products.filter(
      (p) => (stockByProduct.get(p.id) ?? 0) < p.low_stock_threshold,
    )
    const nearExpiryBatches = batches.filter(
      (b) => b.status === 'VERIFIED' && b.best_before_date <= nearExpiryCutoff,
    )

    res.json({
      ok: true,
      data: {
        revenuePaise,
        totalOrders: orders.length,
        pendingOrders: orders.filter((o) => o.order_status === 'ORDER_PLACED' || o.order_status === 'PROCESSING').length,
        deliveredOrders: orders.filter((o) => o.order_status === 'DELIVERED').length,
        cancelledOrders: orders.filter((o) => o.order_status === 'CANCELLED').length,
        codOrders: orders.filter((o) => o.payment_method === 'COD' || o.payment_method === 'PARTIAL_COD').length,
        highRtoRiskOrders: orders.filter((o) => o.rto_risk_score >= 70).length,
        aovPaise,
        totalCustomers: customers.length,
        repeatCustomers,
        totalAvailablePouches: Array.from(stockByProduct.values()).reduce((a, b) => a + b, 0),
        lowStockProducts,
        nearExpiryBatchesCount: nearExpiryBatches.length,
        recentOrders: orders.slice(0, 10),
      },
    })
  } catch (err) {
    next(err)
  }
})

// 8.2 Products & Categories Management
adminRouter.get('/products', requireRoles('PRODUCT_MANAGER', 'INVENTORY_MANAGER', 'OPERATIONS_MANAGER'), async (_req, res, next) => {
  try {
    const items = await prisma.products.findMany({
      include: { categories: true, product_batches: true },
      orderBy: { created_at: 'desc' },
    })
    res.json({ ok: true, data: items })
  } catch (err) {
    next(err)
  }
})

const productPatchSchema = z.object({
  sellingPricePaise: z.number().int().positive().optional(),
  mrpPaise: z.number().int().positive().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'OUT_OF_STOCK', 'INACTIVE']).optional(),
  lowStockThreshold: z.number().int().min(1).optional(),
  description: z.string().min(5).optional(),
})

adminRouter.patch('/products/:id', requireRoles('PRODUCT_MANAGER'), async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const prev = await prisma.products.findUnique({ where: { id } })
    if (!prev) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found')
    const body = productPatchSchema.parse(req.body)

    const updated = await prisma.$transaction(async (tx) => {
      const nextProd = await tx.products.update({
        where: { id },
        data: {
          ...(body.sellingPricePaise !== undefined && { selling_price_paise: body.sellingPricePaise }),
          ...(body.mrpPaise !== undefined && { mrp_paise: body.mrpPaise }),
          ...(body.status !== undefined && { status: body.status }),
          ...(body.lowStockThreshold !== undefined && { low_stock_threshold: body.lowStockThreshold }),
          ...(body.description !== undefined && { description: body.description }),
          updated_at: new Date(),
        },
      })
      await recordAuditLog(
        {
          userId: req.user!.id,
          action: 'PRODUCT_UPDATED',
          entityType: 'PRODUCT',
          entityId: id,
          previousValues: { selling_price_paise: prev.selling_price_paise, status: prev.status },
          newValues: body,
          ipAddress: req.ip,
        },
        tx,
      )
      return nextProd
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

adminRouter.get('/categories', requireRoles('PRODUCT_MANAGER'), async (_req, res, next) => {
  try {
    const list = await prisma.categories.findMany({ orderBy: { sort_order: 'asc' } })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

adminRouter.patch('/categories/:id', requireRoles('PRODUCT_MANAGER'), async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const body = z
      .object({
        name: z.string().min(2).optional(),
        sortOrder: z.number().int().optional(),
        status: z.enum(['DRAFT', 'ACTIVE', 'OUT_OF_STOCK', 'INACTIVE']).optional(),
      })
      .parse(req.body)
    const updated = await prisma.categories.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.sortOrder !== undefined && { sort_order: body.sortOrder }),
        ...(body.status !== undefined && { status: body.status }),
        updated_at: new Date(),
      },
    })
    await recordAuditLog({
      userId: req.user!.id,
      action: 'CATEGORY_UPDATED',
      entityType: 'CATEGORY',
      entityId: id,
      newValues: body,
      ipAddress: req.ip,
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

// 8.4 Inventory Management & Ledger
adminRouter.get('/inventory', requireRoles('INVENTORY_MANAGER', 'OPERATIONS_MANAGER'), async (_req, res, next) => {
  try {
    const movements = await prisma.inventory_movements.findMany({
      orderBy: { created_at: 'desc' },
      take: 100,
      include: {
        products: { select: { sku: true, name: true } },
        product_batches: { select: { batch_code: true } },
      },
    })
    res.json({ ok: true, data: movements })
  } catch (err) {
    next(err)
  }
})

adminRouter.post('/inventory/adjust', requireRoles('INVENTORY_MANAGER'), async (req, res, next) => {
  try {
    const body = z
      .object({
        batchId: z.string().min(1),
        deltaQty: z.number().int().refine((n) => n !== 0, 'Delta cannot be 0'),
        movementType: z.enum(['PRODUCTION_IN', 'ADJUSTMENT', 'DAMAGE', 'QUARANTINE']),
        reason: z.string().min(3),
      })
      .parse(req.body)

    const result = await prisma.$transaction(async (tx) => {
      const batch = await tx.product_batches.findUnique({ where: { id: body.batchId } })
      if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found')

      const nextAvail = batch.available_quantity + body.deltaQty
      if (nextAvail < 0) {
        throw new AppError(409, 'NEGATIVE_INVENTORY_FORBIDDEN', 'Available stock cannot go negative')
      }

      const updated = await tx.product_batches.update({
        where: { id: batch.id },
        data: {
          available_quantity: nextAvail,
          ...(body.movementType === 'QUARANTINE' && { status: 'QUARANTINED' }),
          updated_at: new Date(),
        },
      })

      const movement = await tx.inventory_movements.create({
        data: {
          id: newId('mov'),
          product_id: batch.product_id,
          batch_id: batch.id,
          movement_type: body.movementType,
          quantity: Math.abs(body.deltaQty),
          reference_type: 'ADMIN_ADJUSTMENT',
          reference_id: req.user!.id,
          reason: body.reason,
          created_by: req.user!.id,
        },
      })

      await recordAuditLog(
        {
          userId: req.user!.id,
          action: 'INVENTORY_ADJUSTED',
          entityType: 'BATCH',
          entityId: batch.id,
          previousValues: { available_quantity: batch.available_quantity, status: batch.status },
          newValues: { available_quantity: nextAvail, status: updated.status, reason: body.reason },
          ipAddress: req.ip,
        },
        tx,
      )
      return { batch: updated, movement }
    })

    await invalidateBatchCache(result.batch.batch_code)
    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

// 8.5 Batch & Lab Report Management
adminRouter.get('/batches', requireRoles('INVENTORY_MANAGER', 'OPERATIONS_MANAGER'), async (_req, res, next) => {
  try {
    const list = await prisma.product_batches.findMany({
      include: {
        products: { select: { sku: true, name: true } },
        lab_reports: { orderBy: { created_at: 'desc' } },
      },
      orderBy: { best_before_date: 'asc' },
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

adminRouter.post('/batches', requireRoles('INVENTORY_MANAGER', 'OPERATIONS_MANAGER'), async (req, res, next) => {
  try {
    const body = z
      .object({
        productId: z.string().min(1),
        batchCode: z.string().min(4).max(40).optional(),
        producedQuantity: z.number().int().min(10).max(100_000),
        oilSupplier: z.string().min(3).max(160),
        oilLotNumber: z.string().min(2).max(80).optional(),
        bestBeforeDays: z.number().int().min(60).max(365).optional().default(180),
      })
      .parse(req.body)

    const prod = await prisma.products.findFirst({
      where: { OR: [{ id: body.productId }, { sku: body.productId }] },
    })
    if (!prod) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found')

    const now = new Date()
    const expiry = new Date(now.getTime() + body.bestBeforeDays * 24 * 60 * 60 * 1000)
    const generatedCode =
      body.batchCode?.trim().toUpperCase() ||
      `MRO-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${prod.sku.split('-')[1] || 'BTH'}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`

    const created = await prisma.$transaction(async (tx) => {
      const batch = await tx.product_batches.create({
        data: {
          id: newId('bat'),
          product_id: prod.id,
          batch_code: generatedCode,
          manufacturing_date: now,
          best_before_date: expiry,
          produced_quantity: body.producedQuantity,
          available_quantity: body.producedQuantity,
          reserved_quantity: 0,
          oil_supplier: body.oilSupplier.trim(),
          oil_lot_number: body.oilLotNumber?.trim() || `LOT-${Date.now().toString().slice(-5)}`,
          oil_pressing_date: new Date(now.getTime() - 2 * 86_400_000),
          status: 'PENDING_TESTING',
          updated_at: now,
        },
        include: { products: { select: { sku: true, name: true } }, lab_reports: true },
      })

      await tx.inventory_movements.create({
        data: {
          id: newId('mov'),
          product_id: prod.id,
          batch_id: batch.id,
          movement_type: 'PRODUCTION_IN',
          quantity: body.producedQuantity,
          reference_type: 'BATCH_CREATED',
          reference_id: batch.id,
          reason: `Logged co-packer production lot ${generatedCode} in PENDING_TESTING`,
          created_by: req.user!.id,
        },
      })

      await recordAuditLog(
        {
          userId: req.user!.id,
          action: 'BATCH_CREATED',
          entityType: 'BATCH',
          entityId: batch.id,
          newValues: { batchCode: generatedCode, producedQuantity: body.producedQuantity, status: 'PENDING_TESTING' },
          ipAddress: req.ip,
        },
        tx,
      )
      return batch
    })

    await invalidateCatalogCache()
    res.status(201).json({ ok: true, data: created })
  } catch (err) {
    next(err)
  }
})

adminRouter.post('/batches/:id/lab-reports', requireRoles('INVENTORY_MANAGER', 'OPERATIONS_MANAGER'), async (req, res, next) => {
  try {
    const batchId = String(req.params.id)
    const body = z
      .object({
        laboratoryName: z.string().min(3),
        reportReference: z.string().min(3),
        testingDate: z.string(),
        reportFileUrl: z.string().regex(/\.(pdf|png|jpg|jpeg)$/i, 'Only PDF, PNG, JPG lab reports permitted'),
        testResults: z.record(z.unknown()),
        isSampleReport: z.boolean().default(true),
        approveBatch: z.boolean().optional().default(false),
      })
      .parse(req.body)

    const created = await prisma.$transaction(async (tx) => {
      const batch = await tx.product_batches.findUnique({ where: { id: batchId } })
      if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found')

      const prevReport = await tx.lab_reports.findFirst({
        where: { batch_id: batchId, verification_status: 'APPROVED' },
        orderBy: { created_at: 'desc' },
      })
      if (prevReport) {
        await tx.lab_reports.update({
          where: { id: prevReport.id },
          data: { verification_status: 'SUPERSEDED' },
        })
      }

      const report = await tx.lab_reports.create({
        data: {
          id: newId('lab'),
          batch_id: batchId,
          laboratory_name: body.laboratoryName,
          report_reference: body.reportReference,
          testing_date: new Date(body.testingDate),
          report_file_url: body.reportFileUrl,
          test_results: body.testResults as object,
          is_sample_report: body.isSampleReport,
          verification_status: body.approveBatch ? 'APPROVED' : 'PENDING',
          approved_by: body.approveBatch ? req.user!.id : null,
          replaces_report_id: prevReport?.id ?? null,
        },
      })

      if (body.approveBatch) {
        await tx.product_batches.update({
          where: { id: batchId },
          data: { status: 'VERIFIED', updated_at: new Date() },
        })
      }

      await recordAuditLog(
        {
          userId: req.user!.id,
          action: 'LAB_REPORT_RECORDED',
          entityType: 'LAB_REPORT',
          entityId: report.id,
          newValues: { batchId, ref: body.reportReference, approved: body.approveBatch },
          ipAddress: req.ip,
        },
        tx,
      )
      return { report, batchCode: batch.batch_code }
    })

    await invalidateBatchCache(created.batchCode)
    res.status(201).json({ ok: true, data: created.report })
  } catch (err) {
    next(err)
  }
})

// 8.6 Orders Management
adminRouter.get('/orders', requireRoles('OPERATIONS_MANAGER', 'CUSTOMER_SUPPORT'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
    const list = await prisma.orders.findMany({
      where: {
        ...(status ? { order_status: status as never } : {}),
        ...(search ? { order_number: { contains: search, mode: 'insensitive' } } : {}),
      },
      include: {
        users: { select: { name: true, phone: true } },
        order_items: {
          include: {
            products: { select: { sku: true, name: true } },
            batch_allocations: { include: { product_batches: { select: { batch_code: true } } } },
          },
        },
        payments: true,
        shipments: true,
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

adminRouter.patch('/orders/:id/status', requireRoles('OPERATIONS_MANAGER'), async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const { nextStatus, note } = z
      .object({
        nextStatus: z.enum([
          'PAYMENT_CONFIRMED',
          'PROCESSING',
          'PACKED',
          'SHIPPED',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
          'CANCELLED',
        ]),
        note: z.string().optional(),
      })
      .parse(req.body)

    const prev = await prisma.orders.findUnique({ where: { id } })
    if (!prev) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')

    const updated = await prisma.$transaction(async (tx) => {
      if (nextStatus === 'CANCELLED' && prev.order_status !== 'CANCELLED') {
        await releaseOrderAllocationsInTx(tx, prev.id, note || 'Admin cancelled', req.user!.id)
      }
      const next = await tx.orders.update({
        where: { id },
        data: { order_status: nextStatus, updated_at: new Date() },
      })
      await recordAuditLog(
        {
          userId: req.user!.id,
          action: 'ORDER_STATUS_UPDATED',
          entityType: 'ORDER',
          entityId: id,
          previousValues: { order_status: prev.order_status },
          newValues: { order_status: nextStatus, note },
          ipAddress: req.ip,
        },
        tx,
      )
      return next
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

// 8.7 Customer Management
adminRouter.get('/customers', requireRoles('CUSTOMER_SUPPORT', 'OPERATIONS_MANAGER'), async (_req, res, next) => {
  try {
    const customers = await prisma.users.findMany({
      where: { role: 'CUSTOMER' },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        loyalty_points: true,
        rto_strike_count: true,
        created_at: true,
        orders: { select: { id: true, order_number: true, total_paise: true, order_status: true } },
        customer_complaints: { select: { id: true, issue_type: true, status: true } },
        subscriptions: { select: { id: true, plan_name: true, status: true } },
      },
      orderBy: { created_at: 'desc' },
    })
    res.json({ ok: true, data: customers })
  } catch (err) {
    next(err)
  }
})

// 8.8 Staff & RBAC Management (SUPER_ADMIN only) + Audit Logs
adminRouter.get('/staff', requireRoles('SUPER_ADMIN'), async (_req, res, next) => {
  try {
    const users = await prisma.users.findMany({
      where: { role: { not: 'CUSTOMER' } },
      select: { id: true, name: true, phone: true, email: true, role: true, status: true },
      orderBy: { role: 'asc' },
    })
    res.json({ ok: true, data: users })
  } catch (err) {
    next(err)
  }
})

adminRouter.patch('/staff/:id/role', requireRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const { role } = z
      .object({
        role: z.enum([
          'SUPER_ADMIN',
          'PRODUCT_MANAGER',
          'INVENTORY_MANAGER',
          'OPERATIONS_MANAGER',
          'MARKETING_MANAGER',
          'CUSTOMER_SUPPORT',
          'CUSTOMER',
        ]),
      })
      .parse(req.body)

    const prev = await prisma.users.findUnique({ where: { id } })
    if (!prev) throw new AppError(404, 'USER_NOT_FOUND', 'User not found')

    const updated = await prisma.users.update({
      where: { id },
      data: { role, updated_at: new Date() },
      select: { id: true, phone: true, role: true },
    })
    await recordAuditLog({
      userId: req.user!.id,
      action: 'STAFF_ROLE_UPDATED',
      entityType: 'USER',
      entityId: id,
      previousValues: { role: prev.role },
      newValues: { role },
      ipAddress: req.ip,
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

adminRouter.get('/audit-logs', requireRoles('SUPER_ADMIN', 'OPERATIONS_MANAGER'), async (_req, res, next) => {
  try {
    const logs = await prisma.audit_logs.findMany({
      orderBy: { created_at: 'desc' },
      take: 100,
      include: { users: { select: { phone: true, role: true } } },
    })
    res.json({ ok: true, data: logs })
  } catch (err) {
    next(err)
  }
})

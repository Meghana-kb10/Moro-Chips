import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { generateGstInvoicePdf } from '../services/invoiceService.js'
import { cancelOrderForUser, createOrderTransactionally } from '../services/orderService.js'

export const ordersRouter: ExpressRouter = Router()
ordersRouter.use(requireAuth)

const createOrderSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(['pouch', 'box']),
      skuOrId: z.string().optional(),
      quantity: z.number().int().min(1).max(50),
      tierCode: z.string().optional(),
      items: z
        .array(
          z.object({
            skuOrId: z.string(),
            quantity: z.number().int().min(0).max(20),
          }),
        )
        .optional(),
    }),
  ),
  address: z.object({
    addressId: z.string().optional(),
    recipientName: z.string().optional(),
    phone: z.string().optional(),
    addressLine: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    stateCode: z.string().optional(),
    pincode: z.string().optional(),
    landmark: z.string().optional(),
  }),
  couponCode: z.string().nullable().optional(),
  paymentMethod: z.enum(['UPI', 'CARD', 'COD', 'PARTIAL_COD']),
  creditsToUsePaise: z.number().int().min(0).optional(),
  qrSourceBatchCode: z.string().optional(),
  idempotencyKey: z.string().min(6).max(120).optional(),
})

ordersRouter.post('/', async (req, res, next) => {
  try {
    const body = createOrderSchema.parse(req.body)
    const idempotencyKey =
      body.idempotencyKey || (req.headers['idempotency-key'] as string | undefined)
    const result = await createOrderTransactionally({
      userId: req.user!.id,
      ...body,
      idempotencyKey,
    })
    res.status(result.deduplicated ? 200 : 201).json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

ordersRouter.get('/', async (req, res, next) => {
  try {
    const list = await prisma.orders.findMany({
      where: { user_id: req.user!.id },
      orderBy: { created_at: 'desc' },
      include: {
        order_items: {
          include: {
            products: { select: { sku: true, name: true, pack_size: true } },
            batch_allocations: {
              include: { product_batches: { select: { batch_code: true } } },
            },
          },
        },
        payments: { select: { id: true, status: true, provider: true, amount_paise: true } },
        shipments: true,
      },
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

ordersRouter.get('/:id', async (req, res, next) => {
  try {
    const order = await prisma.orders.findFirst({
      where: {
        user_id: req.user!.id,
        OR: [{ id: req.params.id }, { order_number: req.params.id }],
      },
      include: {
        order_items: {
          include: {
            products: true,
            batch_allocations: {
              include: { product_batches: { select: { batch_code: true, best_before_date: true } } },
            },
          },
        },
        payments: true,
        shipments: { include: { carton_specs: true } },
        customer_complaints: true,
      },
    })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
    res.json({ ok: true, data: order })
  } catch (err) {
    next(err)
  }
})

ordersRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Customer request'
    const cancelled = await cancelOrderForUser(String(req.params.id), req.user!.id, reason)
    res.json({ ok: true, data: cancelled })
  } catch (err) {
    next(err)
  }
})

ordersRouter.get('/:id/invoice.pdf', async (req, res, next) => {
  try {
    const isStaff = req.user!.role !== 'CUSTOMER'
    const pdfBytes = await generateGstInvoicePdf(String(req.params.id), req.user!.id, isStaff)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="MORO-GST-Invoice-${String(req.params.id)}.pdf"`,
    )
    res.send(Buffer.from(pdfBytes))
  } catch (err) {
    next(err)
  }
})

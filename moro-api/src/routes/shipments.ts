import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { requireRoles, requireStaff } from '../middleware/rbac.js'
import {
  createShipmentForOrder,
  estimateServiceability,
  generateShippingLabelPdf,
  processShippingWebhook,
} from '../services/shiprocketService.js'

export const shipmentsRouter: ExpressRouter = Router()

shipmentsRouter.get('/shipments/serviceability', (req, res, next) => {
  try {
    const pincode = String(req.query.pincode || '')
    const weightG = req.query.weightG ? Number(req.query.weightG) : 1000
    const result = estimateServiceability(pincode, weightG)
    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

shipmentsRouter.post(
  '/admin/shipments',
  requireAuth,
  requireStaff,
  requireRoles('OPERATIONS_MANAGER'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          orderId: z.string().min(1),
          overrideCartonCode: z.string().optional(),
          courierName: z.string().optional(),
        })
        .parse(req.body)

      const data = await createShipmentForOrder({
        orderId: body.orderId,
        actorUserId: req.user!.id,
        overrideCartonCode: body.overrideCartonCode,
        courierName: body.courierName,
        ipAddress: req.ip,
      })
      res.status(201).json({ ok: true, data })
    } catch (err) {
      next(err)
    }
  },
)

shipmentsRouter.get('/shipments/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id)
    const shipment = await prisma.shipments.findUnique({
      where: { id },
      include: {
        carton_specs: true,
        orders: { select: { user_id: true, order_number: true, order_status: true } },
      },
    })
    if (!shipment) throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found')
    const isStaff = req.user!.role !== 'CUSTOMER'
    if (!isStaff && shipment.orders.user_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Access denied')
    }
    res.json({ ok: true, data: shipment })
  } catch (err) {
    next(err)
  }
})

shipmentsRouter.get('/shipments/:id/label.pdf', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const pdfBytes = await generateShippingLabelPdf(String(req.params.id))
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="MORO-Label-${req.params.id}.pdf"`)
    res.send(Buffer.from(pdfBytes))
  } catch (err) {
    next(err)
  }
})

shipmentsRouter.post('/webhooks/shipping', async (req, res, next) => {
  try {
    const token = String(req.headers['x-shiprocket-token'] || req.headers['x-api-key'] || '')
    if (token !== env.SHIPROCKET_WEBHOOK_TOKEN) {
      throw new AppError(401, 'INVALID_SHIPPING_WEBHOOK_TOKEN', 'Invalid Shiprocket webhook token')
    }

    const body = z
      .object({
        eventId: z.string().min(1),
        awbNumber: z.string().min(1),
        eventStatus: z.enum([
          'IN_TRANSIT',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
          'NDR_RAISED',
          'RTO_INITIATED',
          'RTO_DELIVERED',
        ]),
        ndrReason: z.string().optional(),
      })
      .parse(req.body)

    const result = await processShippingWebhook({
      externalEventId: body.eventId,
      awbNumber: body.awbNumber,
      eventStatus: body.eventStatus,
      ndrReason: body.ndrReason,
      rawPayload: req.body,
    })
    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

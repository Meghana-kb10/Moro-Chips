import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { requireRoles, requireStaff } from '../middleware/rbac.js'
import { recordAuditLog } from '../services/auditService.js'
import { dispatchCustomerNotification } from '../services/notificationService.js'
import { newId } from '../utils/orderNo.js'

export const complaintsRouter: ExpressRouter = Router()

const createComplaintSchema = z.object({
  orderId: z.string().min(1),
  orderItemId: z.string().optional(),
  issueType: z.enum([
    'DAMAGED_PACKAGE',
    'CRUSHED_PRODUCT',
    'STALE_PRODUCT',
    'MISSING_PRODUCT',
    'WRONG_PRODUCT',
    'OTHER',
  ]),
  description: z.string().min(5).max(800),
  imageUrls: z
    .array(z.string().regex(/\.(png|jpg|jpeg|webp)$/i, 'Only valid image evidence URLs allowed'))
    .max(5)
    .optional()
    .default([]),
})

complaintsRouter.post('/complaints', requireAuth, async (req, res, next) => {
  try {
    const body = createComplaintSchema.parse(req.body)
    const order = await prisma.orders.findUnique({ where: { id: body.orderId } })
    if (!order || order.user_id !== req.user!.id) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
    }

    const created = await prisma.customer_complaints.create({
      data: {
        id: newId('cmp'),
        user_id: req.user!.id,
        order_id: order.id,
        order_item_id: body.orderItemId ?? null,
        issue_type: body.issueType,
        description: body.description,
        image_urls: body.imageUrls,
        status: 'SUBMITTED',
        updated_at: new Date(),
      },
    })

    res.status(201).json({ ok: true, data: created })
  } catch (err) {
    next(err)
  }
})

complaintsRouter.get('/complaints', requireAuth, async (req, res, next) => {
  try {
    const list = await prisma.customer_complaints.findMany({
      where: { user_id: req.user!.id },
      orderBy: { created_at: 'desc' },
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

complaintsRouter.get(
  '/admin/complaints',
  requireAuth,
  requireStaff,
  requireRoles('CUSTOMER_SUPPORT', 'OPERATIONS_MANAGER'),
  async (_req, res, next) => {
    try {
      const list = await prisma.customer_complaints.findMany({
        include: {
          users: { select: { name: true, phone: true } },
          orders: { select: { order_number: true, total_paise: true } },
        },
        orderBy: { created_at: 'desc' },
      })
      res.json({ ok: true, data: list })
    } catch (err) {
      next(err)
    }
  },
)

complaintsRouter.patch(
  '/admin/complaints/:id/resolve',
  requireAuth,
  requireStaff,
  requireRoles('CUSTOMER_SUPPORT', 'OPERATIONS_MANAGER'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id)
      const body = z
        .object({
          status: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESOLVED']),
          resolutionNotes: z.string().min(3),
          creditPoints: z.number().int().min(0).max(1000).optional().default(0),
          returnedFoodProductId: z.string().optional(),
          returnedBatchId: z.string().optional(),
          returnedQty: z.number().int().positive().optional(),
        })
        .parse(req.body)

      const prev = await prisma.customer_complaints.findUnique({ where: { id } })
      if (!prev) throw new AppError(404, 'COMPLAINT_NOT_FOUND', 'Complaint not found')

      const updated = await prisma.$transaction(async (tx) => {
        const next = await tx.customer_complaints.update({
          where: { id },
          data: {
            status: body.status,
            resolution_notes: body.resolutionNotes,
            updated_at: new Date(),
          },
        })

        // IMPORTANT FOOD INVENTORY RULE (§10.5):
        // Returned food products NEVER auto-restock into available_quantity.
        // Recorded strictly under RETURN_UNSELLABLE pending physical QA inspection.
        if (body.returnedFoodProductId && body.returnedQty) {
          await tx.inventory_movements.create({
            data: {
              id: newId('mov'),
              product_id: body.returnedFoodProductId,
              batch_id: body.returnedBatchId ?? null,
              movement_type: 'RETURN_UNSELLABLE',
              quantity: body.returnedQty,
              reference_type: 'COMPLAINT_RETURN',
              reference_id: id,
              reason: `Returned food quarantined (never auto-restocked): ${body.resolutionNotes}`,
              created_by: req.user!.id,
            },
          })
        }

        if ((body.status === 'APPROVED' || body.status === 'RESOLVED') && body.creditPoints > 0) {
          await tx.users.update({
            where: { id: prev.user_id },
            data: { loyalty_points: { increment: body.creditPoints }, updated_at: new Date() },
          })
          await tx.loyalty_transactions.create({
            data: {
              id: newId('ltx'),
              user_id: prev.user_id,
              delta_points: body.creditPoints,
              reason: `Complaint resolution credit (${prev.issue_type})`,
              reference_id: id,
            },
          })
        }

        await recordAuditLog(
          {
            userId: req.user!.id,
            action: 'COMPLAINT_UPDATED',
            entityType: 'COMPLAINT',
            entityId: id,
            previousValues: { status: prev.status },
            newValues: body,
            ipAddress: req.ip,
          },
          tx,
        )

        return next
      })

      if (body.status === 'APPROVED' || body.status === 'RESOLVED') {
        await dispatchCustomerNotification({
          userId: prev.user_id,
          template: 'REFUND_UPDATE',
          variables: { complaintId: id, status: body.status },
        })
      }

      res.json({ ok: true, data: updated })
    } catch (err) {
      next(err)
    }
  },
)

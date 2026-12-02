import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { assessCodRisk } from '../services/codRiskService.js'
import { newId } from '../utils/orderNo.js'

export const addressesRouter: ExpressRouter = Router()
addressesRouter.use(requireAuth)

const addressInputSchema = z.object({
  recipientName: z.string().min(2).max(120),
  phone: z.string().min(10).max(16),
  addressLine: z.string().min(5).max(300),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  stateCode: z.string().length(2),
  pincode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode'),
  landmark: z.string().max(160).optional(),
  addressType: z.enum(['HOME', 'OFFICE', 'OTHER']).default('HOME'),
  isDefault: z.boolean().optional().default(false),
})

addressesRouter.get('/', async (req, res, next) => {
  try {
    const list = await prisma.addresses.findMany({
      where: { user_id: req.user!.id },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    next(err)
  }
})

addressesRouter.post('/', async (req, res, next) => {
  try {
    const body = addressInputSchema.parse(req.body)
    const quality = assessCodRisk({
      pincode: body.pincode,
      street: body.addressLine,
      orderTotalRs: 700,
    })

    const created = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.addresses.updateMany({
          where: { user_id: req.user!.id },
          data: { is_default: false },
        })
      }
      return tx.addresses.create({
        data: {
          id: newId('addr'),
          user_id: req.user!.id,
          recipient_name: body.recipientName.trim(),
          phone: body.phone.trim(),
          address_line: body.addressLine.trim(),
          city: body.city.trim(),
          state: body.state.trim(),
          state_code: body.stateCode.toUpperCase(),
          pincode: body.pincode,
          landmark: body.landmark?.trim(),
          address_type: body.addressType,
          quality_score: quality.addressQualityScore,
          is_default: body.isDefault,
        },
      })
    })
    res.status(201).json({ ok: true, data: created })
  } catch (err) {
    next(err)
  }
})

addressesRouter.patch('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.addresses.findUnique({ where: { id: req.params.id } })
    if (!existing || existing.user_id !== req.user!.id) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found')
    }
    const body = addressInputSchema.partial().parse(req.body)
    const updated = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.addresses.updateMany({
          where: { user_id: req.user!.id },
          data: { is_default: false },
        })
      }
      return tx.addresses.update({
        where: { id: req.params.id },
        data: {
          ...(body.recipientName !== undefined && { recipient_name: body.recipientName.trim() }),
          ...(body.phone !== undefined && { phone: body.phone.trim() }),
          ...(body.addressLine !== undefined && { address_line: body.addressLine.trim() }),
          ...(body.city !== undefined && { city: body.city.trim() }),
          ...(body.state !== undefined && { state: body.state.trim() }),
          ...(body.stateCode !== undefined && { state_code: body.stateCode.toUpperCase() }),
          ...(body.pincode !== undefined && { pincode: body.pincode }),
          ...(body.landmark !== undefined && { landmark: body.landmark.trim() }),
          ...(body.addressType !== undefined && { address_type: body.addressType }),
          ...(body.isDefault !== undefined && { is_default: body.isDefault }),
        },
      })
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

addressesRouter.post('/:id/default', async (req, res, next) => {
  try {
    const existing = await prisma.addresses.findUnique({ where: { id: req.params.id } })
    if (!existing || existing.user_id !== req.user!.id) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found')
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.addresses.updateMany({
        where: { user_id: req.user!.id },
        data: { is_default: false },
      })
      return tx.addresses.update({
        where: { id: req.params.id },
        data: { is_default: true },
      })
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})

addressesRouter.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.addresses.findUnique({ where: { id: req.params.id } })
    if (!existing || existing.user_id !== req.user!.id) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found')
    }
    await prisma.addresses.delete({ where: { id: req.params.id } })
    res.json({ ok: true, data: { deleted: true } })
  } catch (err) {
    next(err)
  }
})

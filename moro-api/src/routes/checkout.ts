import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth.js'
import { validateCheckoutForUser } from '../services/orderService.js'

export const checkoutRouter: ExpressRouter = Router()
checkoutRouter.use(requireAuth)

const checkoutSchema = z.object({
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
})

checkoutRouter.post('/validate', async (req, res, next) => {
  try {
    const body = checkoutSchema.parse(req.body)
    const result = await validateCheckoutForUser({
      userId: req.user!.id,
      ...body,
    })
    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

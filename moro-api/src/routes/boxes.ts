import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { listBoxTiers, quoteBoxFromDb } from '../services/pricingService.js'

export const boxesRouter: ExpressRouter = Router()

const boxQuoteSchema = z.object({
  tierCode: z.string().min(1),
  items: z.array(
    z.object({
      skuOrId: z.string().min(1),
      quantity: z.number().int().min(0).max(20),
    }),
  ),
  couponCode: z.string().nullable().optional(),
  destinationStateCode: z.string().length(2).optional(),
})

boxesRouter.get('/tiers', async (_req, res, next) => {
  try {
    const tiers = await listBoxTiers()
    res.json({ ok: true, data: tiers })
  } catch (err) {
    next(err)
  }
})

boxesRouter.post('/quote', async (req, res, next) => {
  try {
    const body = boxQuoteSchema.parse(req.body)
    const quote = await quoteBoxFromDb(body)
    res.json({ ok: true, data: quote })
  } catch (err) {
    next(err)
  }
})

boxesRouter.post('/validate', async (req, res, next) => {
  try {
    const body = boxQuoteSchema.parse(req.body)
    const quote = await quoteBoxFromDb(body)
    res.status(quote.isValid ? 200 : 422).json({ ok: quote.isValid, data: quote })
  } catch (err) {
    next(err)
  }
})

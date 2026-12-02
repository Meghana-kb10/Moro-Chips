import { randomUUID } from 'node:crypto'
import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { redis } from '../db/redis.js'
import { optionalAuth } from '../middleware/auth.js'
import { validateCartFromDb } from '../services/pricingService.js'
import { newId } from '../utils/orderNo.js'

export const cartRouter: ExpressRouter = Router()

const cartLineSchema = z.object({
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
})

const cartValidateSchema = z.object({
  items: z.array(cartLineSchema),
  couponCode: z.string().nullable().optional(),
  paymentMethod: z.enum(['UPI', 'CARD', 'COD', 'PARTIAL_COD']).optional(),
  destinationStateCode: z.string().length(2).optional(),
})

cartRouter.post('/validate', async (req, res, next) => {
  try {
    const body = cartValidateSchema.parse(req.body)
    const result = await validateCartFromDb(body)
    res.json({ ok: result.valid, data: result })
  } catch (err) {
    next(err)
  }
})

async function findCartForSession(userId?: string, guestToken?: string) {
  if (userId) {
    const userCart = await prisma.carts.findFirst({
      where: { user_id: userId },
      include: { cart_items: { include: { products: { select: { id: true, sku: true, slug: true, name: true } } } } },
      orderBy: { updated_at: 'desc' },
    })
    if (userCart) return userCart
  }
  if (guestToken) {
    return prisma.carts.findUnique({
      where: { guest_token: guestToken },
      include: { cart_items: { include: { products: { select: { id: true, sku: true, slug: true, name: true } } } } },
    })
  }
  return null
}

function serializeDbCart(
  cart: NonNullable<Awaited<ReturnType<typeof findCartForSession>>> | null,
) {
  if (!cart) {
    return {
      items: [],
      appliedPromo: null as string | null,
      boxTier: null as string | null,
    }
  }

  const lines: z.infer<typeof cartLineSchema>[] = []
  const boxItems = cart.cart_items.filter((ci) => ci.is_box_item && ci.quantity > 0)
  const pouchItems = cart.cart_items.filter((ci) => !ci.is_box_item && ci.quantity > 0)

  for (const ci of pouchItems) {
    lines.push({
      kind: 'pouch',
      skuOrId: ci.products.sku,
      quantity: ci.quantity,
    })
  }

  if (boxItems.length > 0) {
    const boxTotal = boxItems.reduce((s, ci) => s + ci.quantity, 0)
    const tierCode =
      cart.box_tier ||
      (boxTotal >= 10 ? 'BOX_10' : boxTotal >= 8 ? 'BOX_8' : boxTotal >= 6 ? 'BOX_6' : 'BOX_4')
    lines.push({
      kind: 'box',
      quantity: 1,
      tierCode,
      items: boxItems.map((ci) => ({ skuOrId: ci.products.sku, quantity: ci.quantity })),
    })
  }

  return {
    items: lines,
    appliedPromo: cart.coupon_code ?? null,
    boxTier: cart.box_tier ?? null,
  }
}

cartRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const guestToken =
      typeof req.cookies?.moro_guest === 'string' ? req.cookies.moro_guest : undefined
    const cart = await findCartForSession(req.user?.id, guestToken)
    let payload = serializeDbCart(cart)

    if (cart) {
      try {
        const rawStruct = await redis.get(`moro:cart:struct:${cart.id}`)
        if (rawStruct) {
          const parsed = JSON.parse(rawStruct) as z.infer<typeof cartLineSchema>[]
          if (Array.isArray(parsed)) {
            payload = { ...payload, items: parsed }
          }
        }
      } catch {
        // Fallback smoothly to serialized DB lines
      }
    }

    const validation =
      payload.items.length > 0
        ? await validateCartFromDb({
            items: payload.items,
            couponCode: payload.appliedPromo,
          })
        : null

    res.json({
      ok: true,
      data: {
        ...payload,
        validation,
      },
    })
  } catch (err) {
    next(err)
  }
})

cartRouter.put('/', optionalAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        items: z.array(cartLineSchema),
        couponCode: z.string().nullable().optional(),
      })
      .parse(req.body)

    let guestToken =
      typeof req.cookies?.moro_guest === 'string' && req.cookies.moro_guest.length > 0
        ? req.cookies.moro_guest
        : ''

    if (!req.user?.id && !guestToken) {
      guestToken = `gst_${randomUUID().replace(/-/g, '')}`
      res.cookie('moro_guest', guestToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 30 * 24 * 60 * 60 * 1000,
        path: '/',
      })
    }

    const products = await prisma.products.findMany({ where: { status: 'ACTIVE' } })
    const byKey = new Map(products.flatMap((p) => [[p.id, p], [p.sku, p], [p.slug, p]]))

    const pouchMap = new Map<string, number>()
    const boxMap = new Map<string, number>()
    let firstBoxTier: string | null = null

    for (const line of body.items) {
      if (line.kind === 'pouch' && line.skuOrId) {
        const prod = byKey.get(line.skuOrId)
        if (prod && line.quantity > 0) {
          pouchMap.set(prod.id, (pouchMap.get(prod.id) ?? 0) + line.quantity)
        }
      } else if (line.kind === 'box' && line.items) {
        if (!firstBoxTier && line.tierCode) firstBoxTier = line.tierCode
        for (const bi of line.items) {
          const prod = byKey.get(bi.skuOrId)
          if (prod && bi.quantity > 0) {
            boxMap.set(prod.id, (boxMap.get(prod.id) ?? 0) + bi.quantity * line.quantity)
          }
        }
      }
    }

    const now = new Date()
    const cleanCoupon = body.couponCode ? body.couponCode.trim().toUpperCase() : null

    const saved = await prisma.$transaction(async (tx) => {
      let existing = req.user?.id
        ? await tx.carts.findFirst({ where: { user_id: req.user.id }, orderBy: { updated_at: 'desc' } })
        : await tx.carts.findUnique({ where: { guest_token: guestToken } })

      if (!existing) {
        existing = await tx.carts.create({
          data: {
            id: newId('cart'),
            user_id: req.user?.id ?? null,
            guest_token: req.user?.id ? null : guestToken,
            box_tier: firstBoxTier,
            coupon_code: cleanCoupon,
            updated_at: now,
          },
        })
      } else {
        existing = await tx.carts.update({
          where: { id: existing.id },
          data: {
            box_tier: firstBoxTier,
            coupon_code: cleanCoupon,
            updated_at: now,
          },
        })
        await tx.cart_items.deleteMany({ where: { cart_id: existing.id } })
      }

      const toInsert: {
        id: string
        cart_id: string
        product_id: string
        quantity: number
        is_box_item: boolean
      }[] = []

      for (const [productId, quantity] of pouchMap.entries()) {
        toInsert.push({
          id: newId('ci'),
          cart_id: existing.id,
          product_id: productId,
          quantity,
          is_box_item: false,
        })
      }
      for (const [productId, quantity] of boxMap.entries()) {
        toInsert.push({
          id: newId('ci'),
          cart_id: existing.id,
          product_id: productId,
          quantity,
          is_box_item: true,
        })
      }

      if (toInsert.length > 0) {
        await tx.cart_items.createMany({ data: toInsert })
      }

      return tx.carts.findUniqueOrThrow({
        where: { id: existing.id },
        include: { cart_items: { include: { products: { select: { id: true, sku: true, slug: true, name: true } } } } },
      })
    })

    await redis
      .set(`moro:cart:struct:${saved.id}`, JSON.stringify(body.items), 'EX', 30 * 24 * 60 * 60)
      .catch(() => {})

    const payload = { ...serializeDbCart(saved), items: body.items }
    const validation =
      payload.items.length > 0
        ? await validateCartFromDb({
            items: body.items,
            couponCode: cleanCoupon,
          })
        : null

    res.json({
      ok: true,
      data: {
        ...payload,
        validation,
      },
    })
  } catch (err) {
    next(err)
  }
})

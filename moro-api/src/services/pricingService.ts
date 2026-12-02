import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'
import { getCatalogCacheVersion, getOrSetCached } from './cacheService.js'
import { extractFivePercentGst } from './gstService.js'

export interface BoxLineInput {
  skuOrId: string
  quantity: number
}

export interface CartLineInput {
  kind: 'pouch' | 'box'
  skuOrId?: string
  quantity: number
  tierCode?: string
  items?: BoxLineInput[]
}

export async function listBoxTiers() {
  const ver = await getCatalogCacheVersion()
  return getOrSetCached(`moro:cache:box-tiers:v${ver}`, 60, () =>
    prisma.box_tier_configs.findMany({
      where: { is_active: true },
      orderBy: { sort_order: 'asc' },
    }),
  )
}

export async function quoteBoxFromDb(params: {
  tierCode: string
  items: BoxLineInput[]
  couponCode?: string | null
  destinationStateCode?: string
}) {
  const tier = await prisma.box_tier_configs.findUnique({ where: { code: params.tierCode } })
  if (!tier || !tier.is_active) {
    throw new AppError(400, 'INVALID_BOX_TIER', `Box tier "${params.tierCode}" is invalid or inactive`)
  }

  const shippingCfg = await prisma.platform_settings.findUnique({
    where: { key: 'shipping.free_threshold' },
  })
  const thresholdPaise = Number(
    (shippingCfg?.value as Record<string, unknown> | undefined)?.thresholdPaise ?? 69900,
  )
  const standardShippingPaise = Number(
    (shippingCfg?.value as Record<string, unknown> | undefined)?.standardShippingPaise ?? 5900,
  )

  const thresholdRow = await prisma.platform_settings.findUnique({ where: { key: 'fefo.thresholds' } })
  const d2cMinDays = Number(
    (thresholdRow?.value as Record<string, unknown> | undefined)?.d2cMinRemainingDays ?? 60,
  )

  const activeProducts = await prisma.products.findMany({
    where: { status: 'ACTIVE' },
    include: {
      product_batches: {
        where: { status: 'VERIFIED' },
      },
    },
  })

  const productByKey = new Map<string, (typeof activeProducts)[number]>()
  for (const p of activeProducts) {
    productByKey.set(p.id, p)
    productByKey.set(p.sku, p)
    productByKey.set(p.slug, p)
  }

  let totalPacks = 0
  let chipCount = 0
  let namkeenCount = 0
  let totalVolumeCm3 = 0
  let pouchMassG = 0
  let mrpSubtotalPaise = 0
  const stockErrors: string[] = []

  const resolvedItems: {
    productId: string
    sku: string
    name: string
    quantity: number
    unitPricePaise: number
    linePaise: number
  }[] = []

  for (const line of params.items) {
    if (line.quantity <= 0) continue
    if (!Number.isInteger(line.quantity)) {
      throw new AppError(400, 'INVALID_QUANTITY', 'Pack quantity must be a whole integer')
    }

    const p = productByKey.get(line.skuOrId)
    if (!p) {
      throw new AppError(400, 'UNKNOWN_PRODUCT', `Unknown or inactive product "${line.skuOrId}"`)
    }

    const eligibleStock = p.product_batches
      .filter((b) => {
        const days = Math.ceil((b.best_before_date.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        return b.available_quantity > 0 && days >= d2cMinDays
      })
      .reduce((sum, b) => sum + b.available_quantity, 0)

    if (eligibleStock < line.quantity) {
      stockErrors.push(`${p.name} has only ${eligibleStock} eligible pouches in stock`)
    }

    totalPacks += line.quantity
    totalVolumeCm3 += p.volume_cm3 * line.quantity
    pouchMassG += (p.pack_size_g + 12) * line.quantity
    if (p.format === 'AIR_POPPED_CHIPS') chipCount += line.quantity
    else namkeenCount += line.quantity

    const linePaise = p.selling_price_paise * line.quantity
    mrpSubtotalPaise += linePaise
    resolvedItems.push({
      productId: p.id,
      sku: p.sku,
      name: p.name,
      quantity: line.quantity,
      unitPricePaise: p.selling_price_paise,
      linePaise,
    })
  }

  const tierDiscountPaise = Math.round((mrpSubtotalPaise * tier.discount_bps) / 10000)
  const afterTierPaise =
    tier.fixed_price_paise && totalPacks === tier.pack_count
      ? Math.min(tier.fixed_price_paise, mrpSubtotalPaise - tierDiscountPaise)
      : mrpSubtotalPaise - tierDiscountPaise

  const cartons = await prisma.carton_specs.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { max_volume_cm3: 'asc' },
  })
  const carton =
    cartons.find((c) => totalVolumeCm3 <= Math.round(c.max_volume_cm3 * 0.88)) ??
    cartons[cartons.length - 1]

  const emptyG = carton?.empty_weight_g ?? 240
  const deadWeightG = pouchMassG + emptyG
  const volWeightG = carton
    ? Math.round(((carton.length * carton.width * carton.height) / 5000) * 1000)
    : deadWeightG
  const billedWeightG = Math.ceil(Math.max(deadWeightG, volWeightG) / 500) * 500
  const billedKg = billedWeightG / 1000

  const freeShippingThreshold = tier.free_shipping_min_paise ?? thresholdPaise
  const shippingPaise =
    totalPacks === 0
      ? 0
      : afterTierPaise >= freeShippingThreshold || (tier.pack_count >= 8 && totalPacks === tier.pack_count)
        ? 0
        : tier.shipping_charge_paise > 0
          ? tier.shipping_charge_paise
          : standardShippingPaise

  const fragilityExceeded =
    typeof tier.max_chips_allowed === 'number' && chipCount > tier.max_chips_allowed

  const nudgeMessage = fragilityExceeded
    ? `Box crush protection: max ${tier.max_chips_allowed} airy chip bags recommended for ${tier.name}; swap extra chips for dense 150g baked namkeens.`
    : chipCount >= 7 || billedKg > 2.0
      ? 'Volumetric Nudge: 7+ airy 60g chips raise your courier slab above 2.0 kg. Swap 2 chips for 150g namkeens.'
      : null

  const gst = extractFivePercentGst(
    (afterTierPaise + shippingPaise) / 100,
    params.destinationStateCode ?? 'KA',
  )

  return {
    tierCode: tier.code,
    tierName: tier.name,
    requiredPackCount: tier.pack_count,
    selectedPackCount: totalPacks,
    isComplete: totalPacks === tier.pack_count,
    isValid: totalPacks === tier.pack_count && stockErrors.length === 0 && !fragilityExceeded,
    stockErrors,
    fragilityWarning: fragilityExceeded,
    nudgeMessage,
    chipCount,
    namkeenCount,
    items: resolvedItems,
    pricing: {
      mrpSubtotalPaise,
      tierDiscountPaise: mrpSubtotalPaise - afterTierPaise,
      netBoxPaise: afterTierPaise,
      shippingPaise,
      payablePaise: afterTierPaise + shippingPaise,
      gstIncludedPaise: gst.gstPaise,
      cgstPaise: gst.cgstPaise,
      sgstPaise: gst.sgstPaise,
      igstPaise: gst.igstPaise,
      freeShippingUnlocked: shippingPaise === 0 && totalPacks > 0,
      freeGiftUnlocked: afterTierPaise >= 89900,
    },
    volumetric: {
      cartonCode: carton?.code ?? 'CARTON_2KG_A',
      cartonDims: carton ? `${carton.length} × ${carton.width} × ${carton.height} cm` : '26 × 20 × 16 cm',
      totalVolumeCm3,
      deadWeightKg: Number((deadWeightG / 1000).toFixed(2)),
      volKg: Number((volWeightG / 1000).toFixed(2)),
      billedKg,
    },
  }
}

export async function validateCartFromDb(params: {
  items: CartLineInput[]
  couponCode?: string | null
  paymentMethod?: 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD'
  destinationStateCode?: string
}) {
  if (!params.items.length) {
    return {
      valid: false,
      errors: ['Cart is empty'],
      subtotalPaise: 0,
      discountPaise: 0,
      prepaidDiscountPaise: 0,
      shippingPaise: 0,
      totalPaise: 0,
      freeGiftTitle: null as string | null,
      gst: extractFivePercentGst(0, params.destinationStateCode ?? 'KA'),
    }
  }

  let subtotalPaise = 0
  let totalVolumeCm3 = 0
  let deadWeightG = 0
  const errors: string[] = []

  const products = await prisma.products.findMany({ where: { status: 'ACTIVE' } })
  const byKey = new Map(products.flatMap((p) => [[p.id, p], [p.sku, p], [p.slug, p]]))

  for (const line of params.items) {
    if (line.quantity <= 0) continue
    if (line.kind === 'pouch' && line.skuOrId) {
      const p = byKey.get(line.skuOrId)
      if (!p) {
        errors.push(`Unknown product ${line.skuOrId}`)
        continue
      }
      subtotalPaise += p.selling_price_paise * line.quantity
      totalVolumeCm3 += p.volume_cm3 * line.quantity
      deadWeightG += (p.pack_size_g + 12) * line.quantity
    } else if (line.kind === 'box' && line.tierCode && line.items) {
      const boxQuote = await quoteBoxFromDb({
        tierCode: line.tierCode,
        items: line.items,
        destinationStateCode: params.destinationStateCode,
      })
      if (!boxQuote.isValid) {
        errors.push(...boxQuote.stockErrors)
        if (!boxQuote.isComplete) {
          errors.push(`Box ${line.tierCode} requires ${boxQuote.requiredPackCount} packs`)
        }
      }
      subtotalPaise += boxQuote.pricing.netBoxPaise * line.quantity
      totalVolumeCm3 += boxQuote.volumetric.totalVolumeCm3 * line.quantity
      deadWeightG += Math.round(boxQuote.volumetric.deadWeightKg * 1000) * line.quantity
    }
  }

  let discountPaise = 0
  let appliedCoupon: { code: string; stackable: boolean } | null = null
  if (params.couponCode) {
    const clean = params.couponCode.trim().toUpperCase()
    const coupon = await prisma.coupons.findUnique({ where: { code: clean } })
    const now = new Date()
    if (!coupon || coupon.status !== 'ACTIVE' || coupon.start_date > now || coupon.expiry_date < now) {
      errors.push(`Coupon "${clean}" is invalid or expired`)
    } else if (subtotalPaise < coupon.minimum_order_paise) {
      errors.push(
        `Coupon "${clean}" requires minimum order of ₹${(coupon.minimum_order_paise / 100).toFixed(0)}`,
      )
    } else {
      if (coupon.discount_type === 'FIXED_PAISE') {
        discountPaise = coupon.discount_value
      } else if (coupon.discount_type === 'PERCENTAGE') {
        discountPaise = Math.round((subtotalPaise * coupon.discount_value) / 10000)
        if (coupon.maximum_discount_paise) {
          discountPaise = Math.min(discountPaise, coupon.maximum_discount_paise)
        }
      }
      appliedCoupon = { code: coupon.code, stackable: coupon.stackable }
    }
  }

  // Prepaid ₹40 discount at ₹699+ — does NOT stack with non-stackable coupons (QR100/QR100-MORO)
  const isPrepaid = params.paymentMethod === 'UPI' || params.paymentMethod === 'CARD'
  const prepaidEligible = isPrepaid && subtotalPaise >= 69900
  const prepaidDiscountPaise =
    prepaidEligible && (!appliedCoupon || appliedCoupon.stackable) ? 4000 : 0

  const afterDiscounts = Math.max(0, subtotalPaise - discountPaise - prepaidDiscountPaise)
  const shippingPaise = subtotalPaise >= 69900 || subtotalPaise === 0 ? 0 : 4900
  const totalPaise = afterDiscounts + shippingPaise
  const freeGiftTitle = subtotalPaise >= 89900 ? 'Free 60g Chatpata Desi Masala Pouch' : null
  const gst = extractFivePercentGst(totalPaise / 100, params.destinationStateCode ?? 'KA')

  return {
    valid: errors.length === 0,
    errors,
    appliedCoupon: appliedCoupon?.code ?? null,
    subtotalPaise,
    discountPaise,
    prepaidDiscountPaise,
    prepaidStackBlocked: Boolean(prepaidEligible && appliedCoupon && !appliedCoupon.stackable),
    shippingPaise,
    totalPaise,
    freeGiftTitle,
    totalVolumeCm3,
    deadWeightKg: Number((deadWeightG / 1000).toFixed(2)),
    gst,
  }
}

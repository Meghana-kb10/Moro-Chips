import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'

interface PackingRules {
  maxChipPouches?: number
  maxNamkeenPouches?: number
}

export async function recommendCartonForOrder(orderId: string, overrideCartonCode?: string) {
  const order = await prisma.orders.findUnique({
    where: { id: orderId },
    include: {
      order_items: {
        include: { products: true },
      },
    },
  })
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')

  const cartons = await prisma.carton_specs.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { max_volume_cm3: 'asc' },
  })
  if (cartons.length === 0) throw new AppError(500, 'NO_CARTONS', 'No active carton specs configured')

  let totalVolumeCm3 = 0
  let itemsWeightG = 0
  let chipPouches = 0
  let namkeenPouches = 0

  for (const item of order.order_items) {
    totalVolumeCm3 += item.products.volume_cm3 * item.quantity
    itemsWeightG += (item.products.pack_size_g + 12) * item.quantity
    if (item.products.format === 'AIR_POPPED_CHIPS') chipPouches += item.quantity
    else namkeenPouches += item.quantity
  }

  // Filter strictly using 3D inner usable volume (~88% fill clearance), max weight & chip/namkeen fragility limits
  const suitable = cartons.find((c) => {
    const usableCm3 = Math.round(c.max_volume_cm3 * 0.92)
    const rules = (c.packing_rules || {}) as PackingRules
    const maxChips = rules.maxChipPouches ?? 99
    const maxNamkeens = rules.maxNamkeenPouches ?? 99
    const grossG = itemsWeightG + c.empty_weight_g

    return (
      totalVolumeCm3 <= usableCm3 &&
      grossG <= c.maximum_weight &&
      chipPouches <= maxChips &&
      namkeenPouches <= maxNamkeens
    )
  })

  const recommended = suitable ?? cartons[cartons.length - 1]

  if (overrideCartonCode) {
    const override = cartons.find((c) => c.code === overrideCartonCode)
    if (!override) throw new AppError(400, 'INVALID_CARTON', `Unknown carton ${overrideCartonCode}`)
    const grossG = itemsWeightG + override.empty_weight_g
    const volG = Math.round(((override.length * override.width * override.height) / 5000) * 1000)
    const billedWeightG = Math.ceil(Math.max(grossG, volG) / 500) * 500

    return {
      recommendedCartonCode: recommended.code,
      selectedCarton: override,
      wasOverridden: override.code !== recommended.code,
      totalVolumeCm3,
      deadWeightG: grossG,
      volumetricWeightG: volG,
      billedWeightG,
    }
  }

  const grossG = itemsWeightG + recommended.empty_weight_g
  const volG = Math.round(((recommended.length * recommended.width * recommended.height) / 5000) * 1000)
  const billedWeightG = Math.ceil(Math.max(grossG, volG) / 500) * 500

  return {
    recommendedCartonCode: recommended.code,
    selectedCarton: recommended,
    wasOverridden: false,
    totalVolumeCm3,
    deadWeightG: grossG,
    volumetricWeightG: volG,
    billedWeightG,
  }
}

import { CARTON_SPECS, type CartonSpec } from '../data/cartons'
import type { Product } from '../types'

export interface VolumetricSummary {
  totalVolumeCm3: number
  fillPct: number
  deadWeightKg: number
  volKg: number
  billedKg: number
  slabLabel: string
  carton: CartonSpec
  chipCount: number
  namkeenCount: number
  nudgeMessage: string | null
  needsAutoBalance: boolean
}

export function computeVolumetricSummary(
  items: { product: Product; quantity: number }[],
): VolumetricSummary {
  let totalVolumeCm3 = 0
  let pouchMassG = 0
  let chipCount = 0
  let namkeenCount = 0

  for (const { product, quantity } of items) {
    if (quantity <= 0) continue
    totalVolumeCm3 += product.volumeCm3 * quantity
    pouchMassG += product.grossWeightG * quantity
    if (product.format === 'Air-Popped Chips') chipCount += quantity
    else namkeenCount += quantity
  }

  const carton =
    CARTON_SPECS.find((c) => totalVolumeCm3 <= c.usableInnerCm3) ||
    CARTON_SPECS[CARTON_SPECS.length - 1]

  const deadWeightKg = Number(((pouchMassG + carton.emptyWeightG) / 1000).toFixed(2))
  const volKg = carton.volKg
  const billedKg = Math.ceil(Math.max(volKg, deadWeightKg) * 2) / 2
  const fillPct = Math.min(
    100,
    Math.round((totalVolumeCm3 / carton.usableInnerCm3) * 100),
  )

  const needsAutoBalance = chipCount >= 7 || billedKg > 2.0
  const nudgeMessage = needsAutoBalance
    ? 'Volumetric Nudge: 7+ airy 60g chip bags push your courier slab above 2.0 kg. Swap 2 chips for dense 150g zipper namkeens to lock into our crush-proof 2.0 kg carton.'
    : chipCount >= 4 && chipCount > namkeenCount + 1
      ? 'Tip: Pair dense 150g baked namkeens with airy 60g chips for tighter 5-ply crush protection and ₹699 free shipping.'
      : null

  return {
    totalVolumeCm3,
    fillPct,
    deadWeightKg,
    volKg,
    billedKg,
    slabLabel: `${billedKg.toFixed(1)} kg slab`,
    carton,
    chipCount,
    namkeenCount,
    nudgeMessage,
    needsAutoBalance,
  }
}

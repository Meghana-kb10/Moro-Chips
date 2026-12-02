// Carton specs - mirrors frontend src/data/cartons.ts
export interface CartonSpec {
  code: string
  dims: string
  lengthCm: number
  widthCm: number
  heightCm: number
  volKg: number
  usableInnerCm3: number
  emptyWeightG: number
  costRs: number
}

function makeCarton(
  code: string,
  lengthCm: number,
  widthCm: number,
  heightCm: number,
  emptyWeightG: number,
  costRs: number,
): CartonSpec {
  const volKg = Number(((lengthCm * widthCm * heightCm) / 5000).toFixed(3))
  const usableInnerCm3 = Math.round((lengthCm - 1.2) * (widthCm - 1.2) * (heightCm - 1.2) * 0.92)
  return { code, dims: `${lengthCm} × ${widthCm} × ${heightCm} cm`, lengthCm, widthCm, heightCm, volKg, usableInnerCm3, emptyWeightG, costRs }
}

export const CARTON_SPECS: CartonSpec[] = [
  makeCarton('MORO-S-1KG',    23, 17, 12.5, 185, 22),
  makeCarton('MORO-M-1.5KG',  26, 19, 15.0, 240, 28),
  makeCarton('MORO-L-2KG',    28, 21, 16.5, 300, 34),
  makeCarton('MORO-XL-2KG',   28, 22, 16.0, 330, 38),
  makeCarton('MORO-XXL-3KG',  31, 24, 19.0, 430, 46),
]

export interface VolumetricItem {
  volumeCm3: number
  grossWeightG: number
  format: string
  quantity: number
}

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

export function computeVolumetricSummary(items: VolumetricItem[]): VolumetricSummary {
  let totalVolumeCm3 = 0
  let pouchMassG = 0
  let chipCount = 0
  let namkeenCount = 0

  for (const item of items) {
    if (item.quantity <= 0) continue
    totalVolumeCm3 += item.volumeCm3 * item.quantity
    pouchMassG += item.grossWeightG * item.quantity
    if (item.format === 'Air-Popped Chips') chipCount += item.quantity
    else namkeenCount += item.quantity
  }

  const carton =
    CARTON_SPECS.find((c) => totalVolumeCm3 <= c.usableInnerCm3) ??
    CARTON_SPECS[CARTON_SPECS.length - 1]

  const deadWeightKg = Number(((pouchMassG + carton.emptyWeightG) / 1000).toFixed(2))
  const volKg = carton.volKg
  const billedKg = Math.ceil(Math.max(volKg, deadWeightKg) * 2) / 2
  const fillPct = Math.min(100, Math.round((totalVolumeCm3 / carton.usableInnerCm3) * 100))
  const needsAutoBalance = chipCount >= 7 || billedKg > 2.0

  const nudgeMessage = needsAutoBalance
    ? 'Volumetric Nudge: 7+ airy 60g chip bags push your courier slab above 2.0 kg. Swap 2 chips for dense 150g zipper namkeens.'
    : chipCount >= 4 && chipCount > namkeenCount + 1
      ? 'Tip: Pair dense 150g baked namkeens with airy 60g chips for tighter crush protection and ₹699 free shipping.'
      : null

  return {
    totalVolumeCm3, fillPct, deadWeightKg, volKg, billedKg,
    slabLabel: `${billedKg.toFixed(1)} kg slab`,
    carton, chipCount, namkeenCount, nudgeMessage, needsAutoBalance,
  }
}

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
  const usableInnerCm3 = Math.round(
    (lengthCm - 1.2) * (widthCm - 1.2) * (heightCm - 1.2) * 0.92,
  )
  return {
    code,
    dims: `${lengthCm} × ${widthCm} × ${heightCm} cm`,
    lengthCm,
    widthCm,
    heightCm,
    volKg,
    usableInnerCm3,
    emptyWeightG,
    costRs,
  }
}

export const CARTON_SPECS: CartonSpec[] = [
  makeCarton('MORO-S-1KG', 23, 17, 12.5, 185, 22),
  makeCarton('MORO-M-1.5KG', 26, 19, 15.0, 240, 28),
  makeCarton('MORO-L-2KG', 28, 21, 16.5, 300, 34),
  makeCarton('MORO-XL-2KG', 28, 22, 16.0, 330, 38),
  makeCarton('MORO-XXL-3KG', 31, 24, 19.0, 430, 46),
]

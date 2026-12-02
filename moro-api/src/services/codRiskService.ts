// COD/RTO risk scoring - mirrors frontend src/lib/rtoRisk.ts
export type CodRiskTier = 'Low' | 'Medium' | 'High'

export interface RtoAssessment {
  riskTier: CodRiskTier
  score: number
  addressQualityScore: number
  addressWarnings: string[]
  codAllowed: boolean
  partialCodRequired: boolean
  codFeeRs: number
  city: string
  state: string
  stateCode: string
  etaDays: string
}

const PINCODE_TIERS: Record<string, { city: string; state: string; stateCode: string; etaDays: string; tier: CodRiskTier }> = {
  '560': { city: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', etaDays: '1–2 working days', tier: 'Low' },
  '400': { city: 'Mumbai', state: 'Maharashtra', stateCode: 'MH', etaDays: '2–3 working days', tier: 'Low' },
  '411': { city: 'Pune', state: 'Maharashtra', stateCode: 'MH', etaDays: '2–3 working days', tier: 'Low' },
  '110': { city: 'New Delhi', state: 'Delhi', stateCode: 'DL', etaDays: '2–3 working days', tier: 'Low' },
  '500': { city: 'Hyderabad', state: 'Telangana', stateCode: 'TS', etaDays: '1–2 working days', tier: 'Low' },
  '600': { city: 'Chennai', state: 'Tamil Nadu', stateCode: 'TN', etaDays: '1–2 working days', tier: 'Low' },
  '302': { city: 'Jaipur', state: 'Rajasthan', stateCode: 'RJ', etaDays: '3–4 working days', tier: 'Medium' },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh', stateCode: 'UP', etaDays: '3–5 working days', tier: 'Medium' },
  '800': { city: 'Patna', state: 'Bihar', stateCode: 'BR', etaDays: '4–6 working days', tier: 'High' },
}

function lookupPincode(pin: string) {
  const prefix = pin.slice(0, 3)
  return (
    PINCODE_TIERS[prefix] ?? {
      city: 'Other',
      state: 'India',
      stateCode: 'OT',
      etaDays: '5–7 working days',
      tier: 'Medium' as CodRiskTier,
    }
  )
}

export function assessCodRisk(params: {
  pincode: string
  street: string
  orderTotalRs: number
  rtoStrikeCount?: number
}): RtoAssessment {
  const pin = params.pincode.replace(/\D/g, '').slice(0, 6)
  const pinMeta = lookupPincode(pin)
  const streetTrim = params.street.trim()

  const addressWarnings: string[] = []
  let addressQualityScore = 100

  if (!/\d/.test(streetTrim)) {
    addressWarnings.push('Add house, flat, or building number')
    addressQualityScore -= 30
  }
  if (streetTrim.length < 14) {
    addressWarnings.push('Add street/sector name or nearby landmark')
    addressQualityScore -= 25
  }

  let score = pinMeta.tier === 'High' ? 82 : pinMeta.tier === 'Medium' ? 52 : 18
  if (addressQualityScore < 70) score += 18
  if (params.orderTotalRs > 1500) score += 10
  if ((params.rtoStrikeCount ?? 0) > 0) score += 35

  const riskTier: CodRiskTier = score >= 75 ? 'High' : score >= 45 ? 'Medium' : 'Low'

  return {
    riskTier,
    score: Math.min(100, score),
    addressQualityScore: Math.max(20, addressQualityScore),
    addressWarnings,
    codAllowed: riskTier !== 'High',
    partialCodRequired: riskTier === 'Medium',
    codFeeRs: riskTier === 'High' ? 0 : 49,
    city: pinMeta.city,
    state: pinMeta.state,
    stateCode: pinMeta.stateCode,
    etaDays: pinMeta.etaDays,
  }
}

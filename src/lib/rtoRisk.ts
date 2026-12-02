import { lookupPincode } from '../data/moroData'
import type { CodRiskTier } from '../types'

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

  let score = pinMeta.riskTier === 'High' ? 82 : pinMeta.riskTier === 'Medium' ? 52 : 18
  if (addressQualityScore < 70) score += 18
  if (params.orderTotalRs > 1500) score += 10
  if ((params.rtoStrikeCount || 0) > 0) score += 35

  const riskTier: CodRiskTier =
    score >= 75 ? 'High' : score >= 45 ? 'Medium' : 'Low'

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

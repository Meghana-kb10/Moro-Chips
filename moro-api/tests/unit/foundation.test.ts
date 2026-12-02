import { describe, expect, it } from 'vitest'
import { assessCodRisk } from '../../src/services/codRiskService.js'
import { extractFivePercentGst } from '../../src/services/gstService.js'
import { computeVolumetricSummary } from '../../src/services/volumetricService.js'

describe('Foundation Pure Business Logic', () => {
  it('extractFivePercentGst computes exact integer paise CGST+SGST for intra-state KA', () => {
    const res = extractFivePercentGst(659, 'KA')
    expect(res.grossPaise).toBe(65900)
    expect(res.taxablePaise + res.gstPaise).toBe(res.grossPaise)
    expect(res.cgstPaise + res.sgstPaise).toBe(res.gstPaise)
    expect(res.igstPaise).toBe(0)
    expect(res.isIntraState).toBe(true)
  })

  it('extractFivePercentGst computes IGST for inter-state MH', () => {
    const res = extractFivePercentGst(889, 'MH')
    expect(res.isIntraState).toBe(false)
    expect(res.cgstPaise).toBe(0)
    expect(res.sgstPaise).toBe(0)
    expect(res.igstPaise).toBe(res.gstPaise)
    expect(res.taxablePaise + res.igstPaise).toBe(88900)
  })

  it('assessCodRisk classifies Low / Medium / High risk accurately', () => {
    const low = assessCodRisk({ pincode: '560064', street: '42 12th Main Rd, Indiranagar', orderTotalRs: 650 })
    expect(low.riskTier).toBe('Low')
    expect(low.codAllowed).toBe(true)
    expect(low.partialCodRequired).toBe(false)

    const med = assessCodRisk({ pincode: '302019', street: '14A Vaishali Nagar Sector 3', orderTotalRs: 700 })
    expect(med.riskTier).toBe('Medium')
    expect(med.partialCodRequired).toBe(true)

    const high = assessCodRisk({ pincode: '800001', street: '22 Boring Road Patna', orderTotalRs: 700 })
    expect(high.riskTier).toBe('High')
    expect(high.codAllowed).toBe(false)
  })

  it('computeVolumetricSummary detects ChipNudge threshold at >=7 airy chips', () => {
    const summary = computeVolumetricSummary([
      { volumeCm3: 860, grossWeightG: 72, format: 'Air-Popped Chips', quantity: 8 },
    ])
    expect(summary.chipCount).toBe(8)
    expect(summary.needsAutoBalance).toBe(true)
    expect(summary.nudgeMessage).toBeTruthy()
  })
})

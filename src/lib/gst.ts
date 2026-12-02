import { BRAND_CONFIG } from '../config/brand.config'

export interface GstSplitPaise {
  grossPaise: number
  taxablePaise: number
  gstPaise: number
  cgstPaise: number
  sgstPaise: number
  igstPaise: number
  isIntraState: boolean
}

export function extractFivePercentGst(
  grossRupees: number,
  destinationStateCode: string,
): GstSplitPaise {
  const grossPaise = Math.max(0, Math.round(grossRupees * 100))
  const taxablePaise = Math.round((grossPaise * 100) / 105)
  const gstPaise = grossPaise - taxablePaise
  const isIntraState =
    destinationStateCode.toUpperCase() === BRAND_CONFIG.originStateCode.toUpperCase()

  if (isIntraState) {
    const cgstPaise = Math.floor(gstPaise / 2)
    const sgstPaise = gstPaise - cgstPaise
    return {
      grossPaise,
      taxablePaise,
      gstPaise,
      cgstPaise,
      sgstPaise,
      igstPaise: 0,
      isIntraState: true,
    }
  }

  return {
    grossPaise,
    taxablePaise,
    gstPaise,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: gstPaise,
    isIntraState: false,
  }
}

export function formatPaiseAsRupees(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`
}

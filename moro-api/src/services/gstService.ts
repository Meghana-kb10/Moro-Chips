// GST extraction - mirrors frontend src/lib/gst.ts exactly
const ORIGIN_STATE = (process.env.ORIGIN_STATE ?? 'KA').toUpperCase()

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
  const isIntraState = destinationStateCode.toUpperCase() === ORIGIN_STATE

  if (isIntraState) {
    const cgstPaise = Math.floor(gstPaise / 2)
    const sgstPaise = gstPaise - cgstPaise
    return { grossPaise, taxablePaise, gstPaise, cgstPaise, sgstPaise, igstPaise: 0, isIntraState: true }
  }

  return { grossPaise, taxablePaise, gstPaise, cgstPaise: 0, sgstPaise: 0, igstPaise: gstPaise, isIntraState: false }
}

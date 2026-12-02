export const BRAND_CONFIG = {
  brandName: 'Moro Chips',
  shortMark: 'MORO',
  tagline: 'Zero palm oil. 100% cold-pressed.',
  domain: 'morochips.in',
  supportEmail: 'care@morochips.in',
  whatsappNumber: '+91 98450 21842',
  currency: '₹',
  fssaiRelabellerNo: '10026043001842',
  fssaiRelabellerAddress: 'Moro Foods India Pvt. Ltd., Indiranagar, Bengaluru, KA 560038',
  fssaiCopackerNo: '10022047000914',
  fssaiCopackerAddress: 'Nutromode Clean-Label Park, Medchal, Hyderabad, TS 501401',
  gstin: '29AABCM4821Q1Z7',
  originStateCode: 'KA',
  freeShippingThresholdPaise: 69900,
  freeGiftThresholdPaise: 89900,
} as const

export type BrandConfig = typeof BRAND_CONFIG

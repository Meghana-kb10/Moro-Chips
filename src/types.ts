import type { CartonSpec } from './data/cartons'

export type Page =
  | 'home'
  | 'shop'
  | 'product'
  | 'box'
  | 'trace'
  | 'decode'
  | 'recipes'
  | 'account'
  | 'orderDetail'
  | 'staff'
  | 'checkout'

export type ProductFormat = 'Air-Popped Chips' | 'Baked Namkeen'
export type OilType = 'CP Groundnut' | 'CP White Sesame'
export type SpiceLevel = 'Mild' | 'Medium' | 'Chatpata'
export type BoxTierSize = 4 | 6 | 8 | 10
export type CravingTag =
  | '4pm-chai'
  | 'office-desk'
  | 'kids-tiffin'
  | 'peanut-free'
  | 'high-protein'

export interface IngredientPart {
  name: string
  pct: number
  note?: string
}

export interface Product {
  id: number
  skuCode: string
  slug: string
  name: string
  shortName: string
  format: ProductFormat
  oilType: OilType
  oilSprayPct: number
  detail: string
  description: string
  price: number
  weight: string
  weightG: number
  grossWeightG: number
  volumeCm3: number
  hsnCode: string
  color: string
  tint: string
  badge: string
  spiceLevel: SpiceLevel
  peanutFree: boolean
  glutenFree: boolean
  onionGarlicFree: boolean
  cravingTags: CravingTag[]
  ingredients: IngredientPart[]
  allergens: string
  mayContain: string
  origin: string
  rating: number
  reviewCount: number
  nutrition: {
    energy: string
    fat: string
    saturatedFat: number
    transFatG: number
    carbsG: number
    totalSugarsG: number
    addedSugarsG: number
    protein: number
    fibre: number
    sodiumMg: number
  }
  vsFried: {
    friedFatG: number
    friedSfaG: number
    friedSodiumMg: number
  }
  batchCode: string
  stock: number
}

export type CartItem =
  | {
      kind: 'pouch'
      id: string
      productId: number
      quantity: number
    }
  | {
      kind: 'box'
      id: string
      tierSize: BoxTierSize
      counts: Record<number, number>
      quantity: number
      isSubscription?: boolean
      cadenceDays?: 15 | 30
    }

export interface BatchTimelineStep {
  time: string
  title: string
  detail: string
}

export interface LabReport {
  labName: string
  nablCertNo: string
  reportDate: string
  palmOilDetected: boolean
  peroxideValueMeq: number
  ffaPct: number
  aflatoxinPpb: number
  moisturePct: number
}

export type BatchStatus = 'ACTIVE' | 'QUARANTINED_QA' | 'HOLD_LOW_LIFE'

export interface BatchRecord {
  code: string
  batchNumber: string
  productId: number
  productName: string
  status: BatchStatus
  mfgDate: string
  expiryDate: string
  daysRemaining: number
  batchSize: number
  qtyAvailable: number
  qtyReserved: number
  oilMillLot: string
  oilPressedDate: string
  origin: string
  roastNote: string
  ingredients: string
  allergens: string
  laminateBarrier: string
  lab: LabReport
  timeline: BatchTimelineStep[]
}

export type OrderStatus = 'Paid' | 'Preparing' | 'Dispatched' | 'Delivered'
export type CodRiskTier = 'Low' | 'Medium' | 'High'

export interface OrderRecord {
  id: string
  serverId?: string
  invoiceNumber?: string
  backendStatus?: string
  paymentStatus?: string
  shipmentId?: string
  awbNumber?: string
  customerName: string
  customerPhone: string
  customerEmail: string
  placedOn: string
  itemsSummary: string
  pouchCount: number
  itemDetails: string
  subtotal: number
  deliveryFee: number
  codFee: number
  discount: number
  prepaidDiscount: number
  creditsUsed: number
  freeGiftTitle?: string
  cgst: number
  sgst: number
  igst: number
  total: number
  cogs: number
  freightCost: number
  paymentMode: 'UPI Intent' | 'Card' | 'Verified COD' | 'Partial COD'
  codRiskTier: CodRiskTier
  cartonCode: string
  cartonDims: string
  billedKg?: number
  allocatedBatches: string[]
  status: OrderStatus
  ndrTriggered?: boolean
  deliveryMethod: string
  address: string
  stateCode: string
  qrSourceBatch?: string
}

export interface AddressRecord {
  id: string
  label: string
  recipient: string
  street: string
  city: string
  state: string
  stateCode: string
  pincode: string
  phone: string
  isDefault: boolean
}

export interface SubscriptionRecord {
  id: string
  status: 'Active' | 'Paused'
  cadenceDays: 15 | 30
  nextChargeDate: string
  preDebitNoticeAt: string
  counts: Record<number, number>
  totalPrice: number
}

export interface LoyaltyEntry {
  id: string
  date: string
  reason: string
  amount: number
  type: 'credit' | 'debit'
}

export interface BreakageClaim {
  id: string
  orderId: string
  batchCode: string
  note: string
  refundAmount: number
  status: string
  createdAt: string
}

export interface CustomerProfile {
  id?: string
  role?: string
  referralCode?: string
  firstName: string
  lastName: string
  email: string
  phone: string
  favouriteCategory: string
  signedIn: boolean
}

export interface DecoderEntry {
  id: string
  term: string
  code?: string
  category: 'Oils' | 'Additives' | 'Processing' | 'FoPNL Guide'
  verdict: 'MORO Standard' | 'Avoided in MORO' | 'Regulatory Context'
  summary: string
  detail: string
}

export type StaffTab =
  | 'Overview'
  | 'Orders'
  | 'Batches'
  | 'Products'
  | 'Complaints'
  | 'Q-Com & QR'
  | 'Audit Logs'
export type AccountTab = 'Orders' | 'Subscriptions' | 'Crunch Credits' | 'Addresses' | 'Profile'

export type { CartonSpec }

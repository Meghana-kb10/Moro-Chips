import { BRAND_CONFIG } from '../config/brand.config'
import { computeVolumetricSummary, type VolumetricSummary } from '../lib/volumetric'
import type {
  AddressRecord,
  BatchRecord,
  BoxTierSize,
  CartItem,
  CodRiskTier,
  CustomerProfile,
  DecoderEntry,
  LoyaltyEntry,
  OrderRecord,
  Product,
  SubscriptionRecord,
} from '../types'
import { CARTON_SPECS } from './cartons'

export { CARTON_SPECS }

export const BRAND = {
  name: BRAND_CONFIG.shortMark,
  fullName: BRAND_CONFIG.brandName,
  tagline: BRAND_CONFIG.tagline,
  currency: BRAND_CONFIG.currency,
  relabellerFssai: BRAND_CONFIG.fssaiRelabellerNo,
  copackerFssai: BRAND_CONFIG.fssaiCopackerNo,
  gstin: BRAND_CONFIG.gstin,
  warehouseStateCode: BRAND_CONFIG.originStateCode,
} as const

export const FREE_DELIVERY_THRESHOLD = 699
export const FREE_GIFT_THRESHOLD = 899
export const STANDARD_DELIVERY_FEE = 49
export const EXPRESS_DELIVERY_FEE = 99
export const COD_HANDLING_FEE = 49
export const PARTIAL_COD_DEPOSIT = 100
export const PREPAID_DISCOUNT_AMOUNT = 40

export const BOX_TIERS: Record<
  BoxTierSize,
  { label: string; discountRate: number; badge: string }
> = {
  4: { label: '4-Pack Trial Taster', discountRate: 0, badge: 'Starter' },
  6: { label: '6-Pack Smart BYOB', discountRate: 0.05, badge: 'Save 5%' },
  8: { label: '8-Pack Family Crunch', discountRate: 0.08, badge: 'Save 8% · Popular' },
  10: { label: '10-Pack Value Box', discountRate: 0.12, badge: 'Save 12% · Best' },
}

export const PROMO_CODES: Record<
  string,
  { label: string; type: 'flat' | 'percent'; value: number; minSubtotal: number }
> = {
  'QR100-MORO': {
    label: '₹100 OFF Q-Com QR welcome offer',
    type: 'flat',
    value: 100,
    minSubtotal: 699,
  },
  QR100: {
    label: '₹100 OFF Q-Com QR welcome offer',
    type: 'flat',
    value: 100,
    minSubtotal: 699,
  },
  PREPAID40: {
    label: '₹40 OFF instant prepaid discount',
    type: 'flat',
    value: 40,
    minSubtotal: 699,
  },
  MORO10: {
    label: '10% OFF order',
    type: 'percent',
    value: 0.1,
    minSubtotal: 380,
  },
}

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 1,
    skuCode: 'CHP-MAS-60',
    slug: 'chatpata-desi-masala-chips',
    name: 'Chatpata Desi Masala',
    shortName: 'Desi Masala',
    format: 'Air-Popped Chips',
    oilType: 'CP Groundnut',
    oilSprayPct: 11,
    detail: 'Air-popped potato & chickpea, bold amchur tang',
    description:
      'Expanded under brief pressure with zero frying oil, then warm-drum misted with cold-pressed Saurashtra groundnut oil and tumbled with sun-dried mango powder, roasted cumin, and Kashmiri chilli.',
    price: 65,
    weight: '60g',
    weightG: 60,
    grossWeightG: 72,
    volumeCm3: 860,
    hsnCode: '21069099',
    color: '#bc4b2d',
    tint: '#f8e6df',
    badge: 'Air-Popped',
    spiceLevel: 'Chatpata',
    peanutFree: false,
    glutenFree: true,
    onionGarlicFree: false,
    cravingTags: ['4pm-chai', 'office-desk'],
    ingredients: [
      {
        name: 'Dehydrated Potato & Chickpea Flour',
        pct: 58,
        note: 'High-protein legume & potato base expanded oil-free',
      },
      { name: 'Rice Flour', pct: 19, note: 'Provides airy, crisp snap' },
      {
        name: 'Cold-Pressed Groundnut Oil',
        pct: 11,
        note: 'Wood-pressed <45°C, misted warm at 58°C',
      },
      {
        name: 'Whole Spices (Amchur, Cumin, Kashmiri Chilli, Black Salt)',
        pct: 11.5,
        note: 'Zero maltodextrin or INS 627/631 flavour enhancers',
      },
      {
        name: 'Natural Mixed Tocopherols (INS 307b)',
        pct: 0.5,
        note: 'Plant Vitamin E replacing synthetic TBHQ (INS 319)',
      },
    ],
    allergens: 'Contains: Peanuts (Cold-Pressed Groundnut Oil).',
    mayContain: 'Processed in a facility handling sesame & tree nuts.',
    origin: 'Saurashtra Groundnut Mill & Hyderabad Co-Packer',
    rating: 4.8,
    reviewCount: 342,
    nutrition: {
      energy: '418 kcal',
      fat: '11.0g',
      saturatedFat: 1.9,
      transFatG: 0,
      carbsG: 68.5,
      totalSugarsG: 2.1,
      addedSugarsG: 0,
      protein: 10.0,
      fibre: 6.4,
      sodiumMg: 460,
    },
    vsFried: { friedFatG: 34.0, friedSfaG: 17.5, friedSodiumMg: 800 },
    batchCode: 'MRO-2611-MAS01',
    stock: 140,
  },
  {
    id: 2,
    skuCode: 'CHP-SLTP-60',
    slug: 'himalayan-pink-salt-pepper-chips',
    name: 'Pink Salt & Pepper',
    shortName: 'Salt & Pepper',
    format: 'Air-Popped Chips',
    oilType: 'CP Groundnut',
    oilSprayPct: 11,
    detail: 'Jowar & potato crisp, cracked Tellicherry pepper',
    description:
      'Air-popped sorghum (jowar) and potato crisps misted with wood-pressed groundnut oil, finished simply with Tellicherry black pepper and pink rock salt. Zero onion or garlic.',
    price: 65,
    weight: '60g',
    weightG: 60,
    grossWeightG: 72,
    volumeCm3: 860,
    hsnCode: '21069099',
    color: '#8f6b4a',
    tint: '#f3ebe1',
    badge: 'Onion-Garlic Free',
    spiceLevel: 'Mild',
    peanutFree: false,
    glutenFree: true,
    onionGarlicFree: true,
    cravingTags: ['kids-tiffin', 'office-desk'],
    ingredients: [
      { name: 'Jowar, Potato & Rice Blend', pct: 79, note: 'Ancient millet & potato crisp base' },
      { name: 'Cold-Pressed Groundnut Oil', pct: 11, note: 'Unrefined MUFA-rich groundnut oil' },
      {
        name: 'Cracked Tellicherry Pepper & Pink Salt',
        pct: 9.5,
        note: 'Kid-friendly mild seasoning, zero onion/garlic',
      },
      { name: 'Natural Mixed Tocopherols (INS 307b)', pct: 0.5, note: 'Natural Vitamin E' },
    ],
    allergens: 'Contains: Peanuts (Cold-Pressed Groundnut Oil). Onion & garlic free.',
    mayContain: 'Processed in a facility handling sesame.',
    origin: 'Saurashtra Groundnut Mill & Hyderabad Co-Packer',
    rating: 4.7,
    reviewCount: 218,
    nutrition: {
      energy: '412 kcal',
      fat: '11.0g',
      saturatedFat: 1.9,
      transFatG: 0,
      carbsG: 70.1,
      totalSugarsG: 1.5,
      addedSugarsG: 0,
      protein: 8.2,
      fibre: 6.1,
      sodiumMg: 420,
    },
    vsFried: { friedFatG: 33.5, friedSfaG: 17.5, friedSodiumMg: 760 },
    batchCode: 'MRO-2611-MAS01',
    stock: 115,
  },
  {
    id: 3,
    skuCode: 'CHP-CUR-60',
    slug: 'curry-leaf-roasted-garlic-chips',
    name: 'Curry Leaf & Garlic',
    shortName: 'Curry Leaf',
    format: 'Air-Popped Chips',
    oilType: 'CP White Sesame',
    oilSprayPct: 11,
    detail: 'Ragi & rice popped crisps in white sesame oil',
    description:
      '100% peanut-free popped ragi and rice chips atomized with antioxidant-rich Erode cold-pressed white sesame oil, roasted curry leaves, and mellow roasted garlic.',
    price: 65,
    weight: '60g',
    weightG: 60,
    grossWeightG: 72,
    volumeCm3: 860,
    hsnCode: '21069099',
    color: '#5d6e50',
    tint: '#e7eee1',
    badge: 'Peanut-Free',
    spiceLevel: 'Medium',
    peanutFree: true,
    glutenFree: true,
    onionGarlicFree: false,
    cravingTags: ['peanut-free', '4pm-chai', 'office-desk'],
    ingredients: [
      { name: 'Ragi, Rice & Chickpea Flour', pct: 78, note: 'Calcium-rich finger millet base' },
      {
        name: 'Cold-Pressed White Sesame Oil',
        pct: 11,
        note: 'Erode chekku sesame oil rich in natural sesamol',
      },
      { name: 'Curry Leaves, Roasted Garlic & Pepper', pct: 10.5, note: 'Aromatic South Indian tadka' },
      { name: 'Natural Mixed Tocopherols (INS 307b)', pct: 0.5, note: 'Vitamin E freshness lock' },
    ],
    allergens: 'Contains: Sesame. 100% Peanut-Free & Gluten-Free.',
    mayContain: 'Dedicated peanut-free production run (swab verified).',
    origin: 'Erode Chekku White Sesame Mill & Hyderabad Co-Packer',
    rating: 4.9,
    reviewCount: 289,
    nutrition: {
      energy: '415 kcal',
      fat: '11.0g',
      saturatedFat: 1.7,
      transFatG: 0,
      carbsG: 69.0,
      totalSugarsG: 1.8,
      addedSugarsG: 0,
      protein: 9.1,
      fibre: 6.8,
      sodiumMg: 450,
    },
    vsFried: { friedFatG: 34.0, friedSfaG: 17.5, friedSodiumMg: 780 },
    batchCode: 'MRO-2611-CUR02',
    stock: 96,
  },
  {
    id: 4,
    skuCode: 'NAM-BHU-150',
    slug: 'bikaneri-millet-bhujia',
    name: 'Bikaneri Millet Bhujia',
    shortName: 'Millet Bhujia',
    format: 'Baked Namkeen',
    oilType: 'CP Groundnut',
    oilSprayPct: 13,
    detail: 'Dry-baked besan, moth & jowar sev · zipper pouch',
    description:
      'Classic Bikaneri warmth without the deep-fry heaviness. Oven-baked besan, moth bean, and jowar strands misted warm with 13% cold-pressed groundnut oil and clove-cardamom masala.',
    price: 125,
    weight: '150g',
    weightG: 150,
    grossWeightG: 166,
    volumeCm3: 640,
    hsnCode: '21069099',
    color: '#b17639',
    tint: '#f6ead9',
    badge: 'High Protein',
    spiceLevel: 'Medium',
    peanutFree: false,
    glutenFree: true,
    onionGarlicFree: true,
    cravingTags: ['4pm-chai', 'high-protein'],
    ingredients: [
      { name: 'Moth Bean, Besan & Jowar Flour', pct: 76, note: '13.2g protein/100g baked sev' },
      { name: 'Cold-Pressed Groundnut Oil', pct: 13, note: 'Applied post-bake at 60°C' },
      { name: 'Clove, Black Pepper, Ginger, Cardamom & Salt', pct: 10.5, note: 'Authentic spice warmth' },
      { name: 'Natural Mixed Tocopherols (INS 307b)', pct: 0.5, note: 'Plant antioxidant' },
    ],
    allergens: 'Contains: Peanuts (Cold-Pressed Groundnut Oil). Onion & garlic free.',
    mayContain: 'Processed in a facility handling sesame.',
    origin: 'Jodhpur Clean-Label Oven Line & Saurashtra Mill',
    rating: 4.8,
    reviewCount: 416,
    nutrition: {
      energy: '436 kcal',
      fat: '14.0g',
      saturatedFat: 2.2,
      transFatG: 0,
      carbsG: 61.5,
      totalSugarsG: 2.0,
      addedSugarsG: 0,
      protein: 13.2,
      fibre: 7.5,
      sodiumMg: 470,
    },
    vsFried: { friedFatG: 36.2, friedSfaG: 17.5, friedSodiumMg: 820 },
    batchCode: 'MRO-2611-BHU03',
    stock: 108,
  },
  {
    id: 5,
    skuCode: 'NAM-MAD-150',
    slug: 'madras-crunch-millet-mixture',
    name: 'Madras Millet Mixture',
    shortName: 'Madras Mix',
    format: 'Baked Namkeen',
    oilType: 'CP White Sesame',
    oilSprayPct: 13,
    detail: 'Peanut-free baked ragi, poha & chana · zipper pouch',
    description:
      'South Indian tea-time crunch baked crisp and tumbled in Erode cold-pressed white sesame oil with crisp curry leaves, roasted Bengal gram, and crushed black pepper.',
    price: 125,
    weight: '150g',
    weightG: 150,
    grossWeightG: 166,
    volumeCm3: 640,
    hsnCode: '21069099',
    color: '#6f4935',
    tint: '#efe5de',
    badge: 'Peanut-Free',
    spiceLevel: 'Chatpata',
    peanutFree: true,
    glutenFree: true,
    onionGarlicFree: true,
    cravingTags: ['peanut-free', '4pm-chai', 'high-protein'],
    ingredients: [
      { name: 'Ragi Sev, Poha & Roasted Chana', pct: 77, note: 'Dense baked crunch (640 cm³)' },
      { name: 'Cold-Pressed White Sesame Oil', pct: 13, note: 'Nut-free Erode sesame mist' },
      { name: 'Curry Leaves, Asafoetida, Chilli & Sea Salt', pct: 9.5, note: 'Onion & garlic free' },
      { name: 'Natural Mixed Tocopherols (INS 307b)', pct: 0.5, note: 'Natural preservation' },
    ],
    allergens: 'Contains: Sesame. 100% Peanut-Free & Onion-Garlic Free.',
    mayContain: 'Dedicated peanut-free run.',
    origin: 'Erode White Sesame Mill & Hyderabad Co-Packer',
    rating: 4.9,
    reviewCount: 374,
    nutrition: {
      energy: '428 kcal',
      fat: '13.0g',
      saturatedFat: 2.0,
      transFatG: 0,
      carbsG: 63.0,
      totalSugarsG: 2.2,
      addedSugarsG: 0,
      protein: 12.1,
      fibre: 7.2,
      sodiumMg: 450,
    },
    vsFried: { friedFatG: 35.0, friedSfaG: 17.5, friedSodiumMg: 790 },
    batchCode: 'MRO-2611-CUR02',
    stock: 84,
  },
  {
    id: 6,
    skuCode: 'NAM-PUD-150',
    slug: 'pudina-chana-makhana-crunch',
    name: 'Pudina Chana & Makhana',
    shortName: 'Pudina Mix',
    format: 'Baked Namkeen',
    oilType: 'CP Groundnut',
    oilSprayPct: 10,
    detail: '16g protein · dry-roasted chana, foxnuts & mint',
    description:
      'Dry-roasted high-protein Bengal gram, Mithila lotus seeds (makhana), pumpkin seeds, and a light 4% roasted peanut crumble misted with 10% cold-pressed groundnut oil and garden mint.',
    price: 125,
    weight: '150g',
    weightG: 150,
    grossWeightG: 166,
    volumeCm3: 640,
    hsnCode: '21069099',
    color: '#4e6b48',
    tint: '#e5efe2',
    badge: '16g Protein',
    spiceLevel: 'Mild',
    peanutFree: false,
    glutenFree: true,
    onionGarlicFree: true,
    cravingTags: ['high-protein', 'kids-tiffin', 'office-desk'],
    ingredients: [
      {
        name: 'Dry-Roasted Chana, Makhana & Pumpkin Seeds',
        pct: 77,
        note: '16g protein & 8.4g fibre per 100g',
      },
      { name: 'Cold-Pressed Groundnut Oil', pct: 10, note: 'Lowest oil mist in line-up' },
      {
        name: 'Garden Mint, Amchur, Black Salt & 4% Peanut Crumble',
        pct: 12.5,
        note: 'Peanuts capped at 4% to keep SFA ≤2.1g',
      },
      { name: 'Natural Mixed Tocopherols (INS 307b)', pct: 0.5, note: 'Natural Vitamin E' },
    ],
    allergens: 'Contains: Peanuts (Oil & 4% roasted crumble). Onion & garlic free.',
    mayContain: 'Processed in a facility handling sesame.',
    origin: 'Mithila Makhana Co-op & Hyderabad Co-Packer',
    rating: 4.7,
    reviewCount: 195,
    nutrition: {
      energy: '422 kcal',
      fat: '14.0g',
      saturatedFat: 2.1,
      transFatG: 0,
      carbsG: 56.5,
      totalSugarsG: 1.9,
      addedSugarsG: 0,
      protein: 16.0,
      fibre: 8.4,
      sodiumMg: 440,
    },
    vsFried: { friedFatG: 32.0, friedSfaG: 17.5, friedSodiumMg: 720 },
    batchCode: 'MRO-2611-BHU03',
    stock: 46,
  },
]

const LAMINATE_SPEC = '12μm Matte PET / 12μm High-OD VMPET / 80μm LLDPE + N₂ Flushed'

export const INITIAL_BATCHES: BatchRecord[] = [
  {
    code: 'MRO-2611-MAS01',
    batchNumber: 'MAS01',
    productId: 1,
    productName: 'Chatpata Desi Masala',
    status: 'ACTIVE',
    mfgDate: '20 Nov 2026',
    expiryDate: '19 May 2027',
    daysRemaining: 172,
    batchSize: 2500,
    qtyAvailable: 140,
    qtyReserved: 12,
    oilMillLot: 'Saurashtra Wood-Pressed Groundnut Mill, Rajkot — Pressed 14 Nov 2026',
    oilPressedDate: '14 Nov 2026',
    origin: 'Rajkot Wood-Pressed Mill · Hyderabad Air-Pop Line',
    roastNote: 'Oil-free pressure pop + 58°C warm-drum cold-pressed groundnut spray (11%)',
    ingredients:
      'Dehydrated potato & chickpea (58%), rice flour (19%), cold-pressed groundnut oil (11%), whole spice blend (11.5%), tocopherols (0.5%).',
    allergens: 'Contains: Peanuts (Cold-Pressed Groundnut Oil).',
    laminateBarrier: LAMINATE_SPEC,
    lab: {
      labName: 'ISO/IEC 17025 Accredited Lab — Certificate TC-8412',
      nablCertNo: 'TC-8412-26-1101',
      reportDate: '23 Nov 2026',
      palmOilDetected: false,
      peroxideValueMeq: 2.4,
      ffaPct: 0.22,
      aflatoxinPpb: 0.8,
      moisturePct: 2.3,
    },
    timeline: [
      { time: '07:40', title: 'Oil mill lot checked', detail: 'Rajkot lot pressed 14 Nov passed PV <2.0 & FFA 0.20%.' },
      { time: '10:15', title: 'Air-popped & atomized', detail: 'Popped oil-free; cooled to 58°C before 11% groundnut mist.' },
      { time: '14:30', title: 'N₂ VMPET sealed & NABL tested', detail: 'GC-FID confirmed 0.00% palm oil; moisture 2.3%.' },
    ],
  },
  {
    code: 'MRO-2611-CUR02',
    batchNumber: 'CUR02',
    productId: 3,
    productName: 'Curry Leaf & Garlic',
    status: 'ACTIVE',
    mfgDate: '22 Nov 2026',
    expiryDate: '21 May 2027',
    daysRemaining: 174,
    batchSize: 2000,
    qtyAvailable: 96,
    qtyReserved: 6,
    oilMillLot: 'Erode Chekku White Sesame Mill, TN — Pressed 12 Nov 2026',
    oilPressedDate: '12 Nov 2026',
    origin: 'Erode Chekku White Sesame Mill · Hyderabad Co-Packer',
    roastNote: 'Oil-free ragi pop + 55°C cold-pressed white sesame misting (11%)',
    ingredients:
      'Ragi, rice & chickpea flour (78%), cold-pressed white sesame oil (11%), curry leaves, roasted garlic (10.5%), tocopherols (0.5%).',
    allergens: 'Contains: Sesame. 100% Peanut-Free.',
    laminateBarrier: LAMINATE_SPEC,
    lab: {
      labName: 'ISO/IEC 17025 Accredited Lab — Certificate TC-8412',
      nablCertNo: 'TC-8412-26-1142',
      reportDate: '25 Nov 2026',
      palmOilDetected: false,
      peroxideValueMeq: 1.8,
      ffaPct: 0.19,
      aflatoxinPpb: 0.6,
      moisturePct: 2.1,
    },
    timeline: [
      { time: '08:00', title: 'Dedicated peanut-free swab', detail: 'Zero peanut residue verified prior to sesame run.' },
      { time: '11:10', title: 'Popped & sesame misted', detail: 'Tumbled with crisp curry leaves & roasted garlic at 55°C.' },
      { time: '15:20', title: 'NABL lab cleared', detail: 'GC-FID 0.00% palm oil; PV 1.8 meq/kg; moisture 2.1%.' },
    ],
  },
  {
    code: 'MRO-2611-BHU03',
    batchNumber: 'BHU03',
    productId: 4,
    productName: 'Bikaneri Millet Bhujia',
    status: 'ACTIVE',
    mfgDate: '19 Nov 2026',
    expiryDate: '18 May 2027',
    daysRemaining: 171,
    batchSize: 1500,
    qtyAvailable: 108,
    qtyReserved: 8,
    oilMillLot: 'Saurashtra Wood-Pressed Groundnut Mill, Rajkot — Pressed 14 Nov 2026',
    oilPressedDate: '14 Nov 2026',
    origin: 'Jodhpur Clean-Label Oven Line · Rajkot Mill',
    roastNote: 'Hot-air baked strands to 2.3% moisture + 13% cold-pressed groundnut spray',
    ingredients:
      'Moth bean, besan & jowar flour (76%), cold-pressed groundnut oil (13%), clove, cardamom, pepper, black salt (10.5%), tocopherols (0.5%).',
    allergens: 'Contains: Peanuts (Cold-Pressed Groundnut Oil).',
    laminateBarrier: LAMINATE_SPEC,
    lab: {
      labName: 'ISO/IEC 17025 Accredited Lab — Certificate TC-8412',
      nablCertNo: 'TC-8412-26-1109',
      reportDate: '22 Nov 2026',
      palmOilDetected: false,
      peroxideValueMeq: 2.4,
      ffaPct: 0.22,
      aflatoxinPpb: 0.8,
      moisturePct: 2.3,
    },
    timeline: [
      { time: '07:15', title: 'Besan-millet dry baking', detail: 'Extruded and oven-baked dry without any frying bath.' },
      { time: '10:50', title: 'Cold-pressed misting', detail: '13% Rajkot groundnut oil + whole spice dust applied at 60°C.' },
      { time: '14:15', title: 'Zipper pouch N₂ seal', detail: 'Sealed in 150g VMPET zipper pouches; passed NABL GC-FID & PV.' },
    ],
  },
  {
    code: 'MRO-2607-OLD01',
    batchNumber: 'OLD01',
    productId: 6,
    productName: 'Pudina Chana & Makhana',
    status: 'HOLD_LOW_LIFE',
    mfgDate: '21 Jul 2026',
    expiryDate: '18 Jan 2027',
    daysRemaining: 51,
    batchSize: 1000,
    qtyAvailable: 18,
    qtyReserved: 0,
    oilMillLot: 'Saurashtra Wood-Pressed Groundnut Mill — Pressed 14 Jul 2026',
    oilPressedDate: '14 Jul 2026',
    origin: 'Hyderabad Co-Packer · Rajkot Mill',
    roastNote: 'Auto-quarantined (<55 days remaining shelf life under FEFO rule)',
    ingredients:
      'Dry-roasted chana, makhana & pumpkin seeds (77%), cold-pressed groundnut oil (10%), mint, amchur, 4% peanut crumble.',
    allergens: 'Contains: Peanuts.',
    laminateBarrier: LAMINATE_SPEC,
    lab: {
      labName: 'ISO/IEC 17025 Accredited Lab — Certificate TC-8412',
      nablCertNo: 'TC-8412-26-0611',
      reportDate: '24 Jul 2026',
      palmOilDetected: false,
      peroxideValueMeq: 3.4,
      ffaPct: 0.34,
      aflatoxinPpb: 1.1,
      moisturePct: 2.6,
    },
    timeline: [
      { time: 'Jul 21', title: 'Batch manufactured', detail: 'Released for D2C dispatch.' },
      { time: 'Sep 25', title: 'Crossed 125d Q-Com gate', detail: 'Locked from Blinkit/Zepto inwarding.' },
      { time: 'Nov 24', title: 'FEFO Auto-Quarantine', detail: 'Dropped under 55 days remaining; blocked from D2C picks.' },
    ],
  },
]

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'MORO-2842',
    customerName: 'Ananya Rao',
    customerPhone: '+91 98450 21842',
    customerEmail: 'ananya.rao@example.in',
    placedOn: '28 Nov 2026',
    itemsSummary: '8-Pack Family · 4+4',
    pouchCount: 8,
    itemDetails:
      'Chatpata Desi Masala × 2, Curry Leaf & Garlic × 2, Bikaneri Millet Bhujia × 2, Madras Millet Mixture × 2',
    subtotal: 699,
    deliveryFee: 0,
    codFee: 0,
    discount: 0,
    prepaidDiscount: 40,
    creditsUsed: 0,
    cgst: 15.69,
    sgst: 15.69,
    igst: 0,
    total: 659,
    cogs: 246,
    freightCost: 145,
    paymentMode: 'UPI Intent',
    codRiskTier: 'Low',
    cartonCode: 'MORO-L-2KG',
    cartonDims: '28 × 21 × 16.5 cm',
    billedKg: 2.0,
    allocatedBatches: ['MRO-2611-MAS01', 'MRO-2611-CUR02', 'MRO-2611-BHU03'],
    status: 'Preparing',
    deliveryMethod: 'Free 5-ply surface delivery (2–3 days)',
    address: '42 12th Main Rd, Indiranagar, Bengaluru, Karnataka 560064',
    stateCode: 'KA',
    qrSourceBatch: 'MRO-2611-MAS01',
  },
  {
    id: 'MORO-2841',
    customerName: 'Rohan Mehta',
    customerPhone: '+91 98201 77410',
    customerEmail: 'rohan.mehta@example.in',
    placedOn: '27 Nov 2026',
    itemsSummary: '10-Pack Sub · 4+6',
    pouchCount: 10,
    itemDetails:
      'Pink Salt & Pepper × 2, Curry Leaf & Garlic × 2, Pudina Chana & Makhana × 3, Bikaneri Millet Bhujia × 3',
    subtotal: 889,
    deliveryFee: 0,
    codFee: 0,
    discount: 0,
    prepaidDiscount: 0,
    creditsUsed: 0,
    cgst: 0,
    sgst: 0,
    igst: 42.33,
    total: 889,
    cogs: 330,
    freightCost: 145,
    paymentMode: 'UPI Intent',
    codRiskTier: 'Low',
    cartonCode: 'MORO-L-2KG',
    cartonDims: '28 × 21 × 16.5 cm',
    billedKg: 2.0,
    allocatedBatches: ['MRO-2611-MAS01', 'MRO-2611-CUR02', 'MRO-2611-BHU03'],
    status: 'Dispatched',
    deliveryMethod: 'Free subscription dispatch (2–4 days)',
    address: '802 Sea Breeze, Pali Hill, Bandra West, Mumbai, Maharashtra 400001',
    stateCode: 'MH',
  },
  {
    id: 'MORO-2840',
    customerName: 'Vikram Nair',
    customerPhone: '+91 98112 66409',
    customerEmail: 'vikram.nair@example.in',
    placedOn: '26 Nov 2026',
    itemsSummary: '6-Pack Smart · 3+3',
    pouchCount: 6,
    itemDetails:
      'Chatpata Desi Masala × 2, Pink Salt & Pepper × 1, Madras Millet Mixture × 2, Bikaneri Millet Bhujia × 1',
    subtotal: 542,
    deliveryFee: 39,
    codFee: 49,
    discount: 0,
    prepaidDiscount: 0,
    creditsUsed: 0,
    cgst: 0,
    sgst: 0,
    igst: 30.0,
    total: 630,
    cogs: 185,
    freightCost: 118,
    paymentMode: 'Verified COD',
    codRiskTier: 'Low',
    cartonCode: 'MORO-M-1.5KG',
    cartonDims: '26 × 19 × 15.0 cm',
    billedKg: 1.5,
    allocatedBatches: ['MRO-2611-MAS01', 'MRO-2611-BHU03'],
    status: 'Paid',
    deliveryMethod: 'Standard surface (2–4 days)',
    address: 'B-18 Defence Colony, New Delhi, Delhi 110001',
    stateCode: 'DL',
  },
  {
    id: 'MORO-2839',
    customerName: 'Meera Iyer',
    customerPhone: '+91 98401 55102',
    customerEmail: 'meera.iyer@example.in',
    placedOn: '22 Nov 2026',
    itemsSummary: '4-Pack Trial · 2+2',
    pouchCount: 4,
    itemDetails: 'Curry Leaf & Garlic × 2, Madras Millet Mixture × 2',
    subtotal: 380,
    deliveryFee: 49,
    codFee: 0,
    discount: 0,
    prepaidDiscount: 0,
    creditsUsed: 0,
    cgst: 0,
    sgst: 0,
    igst: 20.43,
    total: 429,
    cogs: 123,
    freightCost: 88,
    paymentMode: 'UPI Intent',
    codRiskTier: 'Low',
    cartonCode: 'MORO-S-1KG',
    cartonDims: '23 × 17 × 12.5 cm',
    billedKg: 1.0,
    allocatedBatches: ['MRO-2611-CUR02'],
    status: 'Delivered',
    deliveryMethod: 'Standard surface (2–4 days)',
    address: '15 Boat Club Rd, RA Puram, Chennai, Tamil Nadu 600028',
    stateCode: 'TN',
  },
]

export const INITIAL_ADDRESSES: AddressRecord[] = [
  {
    id: 'addr-1',
    label: 'Home',
    recipient: 'Ananya Rao',
    street: '42 12th Main Rd, Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    stateCode: 'KA',
    pincode: '560064',
    phone: '+91 98450 21842',
    isDefault: true,
  },
  {
    id: 'addr-2',
    label: 'Office',
    recipient: 'Ananya Rao',
    street: '9th Floor, Prestige Shantiniketan, Whitefield',
    city: 'Bengaluru',
    state: 'Karnataka',
    stateCode: 'KA',
    pincode: '560048',
    phone: '+91 98450 21842',
    isDefault: false,
  },
]

export const INITIAL_SUBSCRIPTIONS: SubscriptionRecord[] = [
  {
    id: 'SUB-904',
    status: 'Active',
    cadenceDays: 30,
    nextChargeDate: '22 Dec 2026',
    preDebitNoticeAt: '21 Dec 2026 (24h RBI pre-debit notice)',
    counts: { 1: 2, 3: 2, 4: 3, 5: 3 },
    totalPrice: 889,
  },
]

export const INITIAL_LOYALTY: LoyaltyEntry[] = [
  {
    id: 'lc-1',
    date: '22 Nov 2026',
    reason: '5% Crunch Credits earned on order MORO-2839',
    amount: 45,
    type: 'credit',
  },
  {
    id: 'lc-2',
    date: '15 Nov 2026',
    reason: 'Welcome verified review bonus',
    amount: 100,
    type: 'credit',
  },
]

export const INITIAL_PROFILE: CustomerProfile = {
  firstName: 'Ananya',
  lastName: 'Rao',
  email: 'ananya.rao@example.in',
  phone: '+91 98450 21842',
  favouriteCategory: 'Peanut-Free & High-Protein',
  signedIn: true,
}

export const DECODER_ENTRIES: DecoderEntry[] = [
  {
    id: 'cp-groundnut',
    term: 'Saurashtra Wood-Pressed Groundnut Oil',
    category: 'Oils',
    verdict: 'MORO Standard',
    summary: 'Pressed <45°C, ~48% heart-friendly MUFA, ~17% SFA, smoke point 160–180°C.',
    detail:
      'Never used for 190°C continuous frying in Moro Chips. Misted post-bake at 55–60°C (10%–13%), keeping natural Vitamin E intact and oil-derived saturated fat at 1.9g/100g.',
  },
  {
    id: 'cp-sesame',
    term: 'Erode Chekku White Sesame Oil',
    category: 'Oils',
    verdict: 'MORO Standard',
    summary: 'Pressed <45°C, rich in natural sesamol & sesamin antioxidants; 100% peanut-free.',
    detail:
      'Powers our peanut-free SKUs (Curry Leaf & Garlic Chips, Madras Millet Mixture). Delivers 9–18 months natural oxidative stability without synthetic TBHQ.',
  },
  {
    id: 'cp-sunflower',
    term: 'Cold-Pressed Sunflower Oil',
    category: 'Oils',
    verdict: 'Avoided in MORO',
    summary: '~65% polyunsaturated omega-6 linoleic acid; oxidizes rapidly on dry snacks.',
    detail:
      'Even unrefined cold-pressed sunflower oil has a low smoke point (107–160°C) and turns rancid in 2–3 months on high-surface-area chips. We explicitly exclude it.',
  },
  {
    id: 'cp-coconut',
    term: 'Cold-Pressed Coconut Oil (for Savories)',
    category: 'Oils',
    verdict: 'Regulatory Context',
    summary: '~82% saturated fat — triggers red HIGH FAT hexagon even when sprayed.',
    detail:
      'Spraying 12% coconut oil produces 9.84g SFA/100g. We avoid coconut oil across our savory line so every pack stays clear of FoPNL red fat warnings.',
  },
  {
    id: 'rbd-palmolein',
    term: 'RBD Palmolein (Refined Palm Oil)',
    category: 'Oils',
    verdict: 'Avoided in MORO',
    summary: '~45%–50% saturated fat; chemically bleached & deodorized for 190°C frying.',
    detail:
      'Every Moro batch runs an independent GC-FID fatty acid profile verifying 0.00% palmolein blending.',
  },
  {
    id: 'tbhq',
    term: 'TBHQ (Tertiary Butylhydroquinone)',
    code: 'INS 319',
    category: 'Additives',
    verdict: 'Avoided in MORO',
    summary: 'Synthetic petroleum antioxidant common in fried chips.',
    detail:
      'Replaced entirely by Natural Mixed Tocopherols (INS 307b, Vitamin E) plus N₂-flushed High-OD VMPET barrier pouches.',
  },
  {
    id: 'ins-627-631',
    term: 'Flavor Enhancers & Maltodextrin',
    code: 'INS 627 / 631',
    category: 'Additives',
    verdict: 'Avoided in MORO',
    summary: 'Synthetic disodium guanylate/inosinate paired with high-GI maltodextrin carriers.',
    detail:
      'We build authentic Indian masala tang using amchur, roasted cumin, Kashmiri chilli, and black salt—zero flavour enhancers.',
  },
  {
    id: 'fopnl-2026',
    term: 'Supreme Court FoPNL Red Hexagons (Nov 2026)',
    category: 'FoPNL Guide',
    verdict: 'Regulatory Context',
    summary: 'Mandatory front-of-pack "HIGH FAT / HIGH SUGAR / HIGH SALT" red hexagons.',
    detail:
      'Ordered by the Supreme Court of India on 26 Nov 2026. All 6 Moro SKUs are formulated ≤2.2g saturated fat, ≤2.2g total sugar, and ≤470mg sodium per 100g to carry 0 red warnings.',
  },
]

export const PINCODE_DIRECTORY: Record<
  string,
  { city: string; state: string; stateCode: string; etaDays: string; riskTier: CodRiskTier }
> = {
  '560064': { city: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', etaDays: '1–2 working days', riskTier: 'Low' },
  '560038': { city: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', etaDays: '1–2 working days', riskTier: 'Low' },
  '560001': { city: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', etaDays: '1–2 working days', riskTier: 'Low' },
  '560048': { city: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', etaDays: '1–2 working days', riskTier: 'Low' },
  '400001': { city: 'Mumbai', state: 'Maharashtra', stateCode: 'MH', etaDays: '2–3 working days', riskTier: 'Low' },
  '400050': { city: 'Mumbai', state: 'Maharashtra', stateCode: 'MH', etaDays: '2–3 working days', riskTier: 'Low' },
  '110001': { city: 'New Delhi', state: 'Delhi', stateCode: 'DL', etaDays: '2–3 working days', riskTier: 'Low' },
  '110024': { city: 'New Delhi', state: 'Delhi', stateCode: 'DL', etaDays: '2–3 working days', riskTier: 'Low' },
  '500081': { city: 'Hyderabad', state: 'Telangana', stateCode: 'TS', etaDays: '1–2 working days', riskTier: 'Low' },
  '600028': { city: 'Chennai', state: 'Tamil Nadu', stateCode: 'TN', etaDays: '1–2 working days', riskTier: 'Low' },
  '411001': { city: 'Pune', state: 'Maharashtra', stateCode: 'MH', etaDays: '2–3 working days', riskTier: 'Low' },
  '302019': { city: 'Jaipur', state: 'Rajasthan', stateCode: 'RJ', etaDays: '3–4 working days', riskTier: 'Medium' },
  '302001': { city: 'Jaipur', state: 'Rajasthan', stateCode: 'RJ', etaDays: '3–4 working days', riskTier: 'Medium' },
  '226001': { city: 'Lucknow', state: 'Uttar Pradesh', stateCode: 'UP', etaDays: '3–5 working days', riskTier: 'Medium' },
  '800001': { city: 'Patna', state: 'Bihar', stateCode: 'BR', etaDays: '4–6 working days', riskTier: 'High' },
}

export function lookupPincode(pincode: string): {
  city: string
  state: string
  stateCode: string
  etaDays: string
  riskTier: CodRiskTier
} {
  const clean = pincode.trim()
  if (PINCODE_DIRECTORY[clean]) return PINCODE_DIRECTORY[clean]
  if (/^(560|400|110|500|600|411)/.test(clean)) {
    return {
      city: 'Metro Zone',
      state: clean.startsWith('560')
        ? 'Karnataka'
        : clean.startsWith('400') || clean.startsWith('411')
          ? 'Maharashtra'
          : clean.startsWith('110')
            ? 'Delhi'
            : clean.startsWith('500')
              ? 'Telangana'
              : 'Tamil Nadu',
      stateCode: clean.startsWith('560')
        ? 'KA'
        : clean.startsWith('400') || clean.startsWith('411')
          ? 'MH'
          : clean.startsWith('110')
            ? 'DL'
            : clean.startsWith('500')
              ? 'TS'
              : 'TN',
      etaDays: '2–3 working days',
      riskTier: 'Low',
    }
  }
  if (/^(800|82|83|201|24)/.test(clean)) {
    return {
      city: 'Regional Hub',
      state: 'High-RTO Zone',
      stateCode: 'BR',
      etaDays: '4–6 working days',
      riskTier: 'High',
    }
  }
  return {
    city: 'Pan-India Surface',
    state: 'Other State',
    stateCode: 'RJ',
    etaDays: '3–5 working days',
    riskTier: 'Medium',
  }
}

export function money(value: number): string {
  return `${BRAND.currency}${new Intl.NumberFormat('en-IN').format(Math.round(value))}`
}

export function unitRate100g(product: Product): string {
  return `${BRAND.currency}${((product.price / product.weightG) * 100).toFixed(2)}/100g`
}

export function getBoxCountsTotal(counts: Record<number, number>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0)
}

export function computeBoxPricing(
  counts: Record<number, number>,
  tierSize: BoxTierSize,
  catalog: Product[] = INITIAL_PRODUCTS,
  isSubscription = false,
): {
  rawTotal: number
  savings: number
  finalTotal: number
  pouchCount: number
  volumetric: VolumetricSummary
} {
  let rawTotal = 0
  let pouchCount = 0
  const pairs: { product: Product; quantity: number }[] = []

  for (const product of catalog) {
    const qty = counts[product.id] || 0
    if (qty <= 0) continue
    rawTotal += product.price * qty
    pouchCount += qty
    pairs.push({ product, quantity: qty })
  }

  const baseRate = BOX_TIERS[tierSize].discountRate
  const effectiveRate = isSubscription && tierSize === 10 ? 0.12 : baseRate
  const savings = pouchCount === tierSize ? Math.round(rawTotal * effectiveRate) : 0
  const finalTotal = rawTotal - savings

  return {
    rawTotal,
    savings,
    finalTotal,
    pouchCount,
    volumetric: computeVolumetricSummary(pairs),
  }
}

export function summarizeBoxCounts(
  counts: Record<number, number>,
  catalog: Product[] = INITIAL_PRODUCTS,
): string {
  return catalog
    .filter((p) => (counts[p.id] || 0) > 0)
    .map((p) => `${p.name} × ${counts[p.id]}`)
    .join(', ')
}

export function computeCartTotals(
  items: CartItem[],
  catalog: Product[] = INITIAL_PRODUCTS,
): {
  subtotal: number
  pouchCount: number
  itemCount: number
  volumetric: VolumetricSummary
  freeGiftEligible: boolean
} {
  let subtotal = 0
  let pouchCount = 0
  let itemCount = 0
  const qtyById: Record<number, number> = {}

  for (const item of items) {
    if (item.kind === 'pouch') {
      const product = catalog.find((p) => p.id === item.productId)
      if (!product) continue
      subtotal += product.price * item.quantity
      pouchCount += item.quantity
      itemCount += item.quantity
      qtyById[product.id] = (qtyById[product.id] || 0) + item.quantity
    } else {
      const box = computeBoxPricing(
        item.counts,
        item.tierSize,
        catalog,
        item.isSubscription,
      )
      subtotal += box.finalTotal * item.quantity
      pouchCount += box.pouchCount * item.quantity
      itemCount += item.quantity
      for (const product of catalog) {
        const c = item.counts[product.id] || 0
        if (c > 0) qtyById[product.id] = (qtyById[product.id] || 0) + c * item.quantity
      }
    }
  }

  const pairs = catalog
    .filter((p) => (qtyById[p.id] || 0) > 0)
    .map((p) => ({ product: p, quantity: qtyById[p.id] }))

  return {
    subtotal,
    pouchCount,
    itemCount,
    volumetric: computeVolumetricSummary(pairs),
    freeGiftEligible: subtotal >= FREE_GIFT_THRESHOLD,
  }
}

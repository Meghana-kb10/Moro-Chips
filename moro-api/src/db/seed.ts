import { ensureSequencesReady } from './ensureSequences.js'
import { prisma } from './prisma.js'
import { newId } from '../utils/orderNo.js'

const now = new Date()

async function seedUsers(): Promise<string> {
  const usersData = [
    {
      name: 'Rajesh Kumar',
      phone: '+919800000001',
      email: 'admin@morochips.in',
      role: 'SUPER_ADMIN' as const,
      referral_code: 'STAFF0001',
    },
    {
      name: 'Ananya Nair',
      phone: '+919800000002',
      email: 'product@morochips.in',
      role: 'PRODUCT_MANAGER' as const,
      referral_code: 'STAFF0002',
    },
    {
      name: 'Vikram Kulkarni',
      phone: '+919800000003',
      email: 'inventory@morochips.in',
      role: 'INVENTORY_MANAGER' as const,
      referral_code: 'STAFF0003',
    },
    {
      name: 'Deepak Verma',
      phone: '+919800000004',
      email: 'ops@morochips.in',
      role: 'OPERATIONS_MANAGER' as const,
      referral_code: 'STAFF0004',
    },
    {
      name: 'Meera Iyer',
      phone: '+919800000005',
      email: 'marketing@morochips.in',
      role: 'MARKETING_MANAGER' as const,
      referral_code: 'STAFF0005',
    },
    {
      name: 'Rohan Sharma',
      phone: '+919800000006',
      email: 'support@morochips.in',
      role: 'CUSTOMER_SUPPORT' as const,
      referral_code: 'STAFF0006',
    },
    {
      name: 'Priya Menon',
      phone: '+919900000010',
      email: 'priya.demo@morochips.in',
      role: 'CUSTOMER' as const,
      referral_code: 'MOROPRIYA10',
    },
  ]

  let adminId = ''
  for (const u of usersData) {
    const user = await prisma.users.upsert({
      where: { phone: u.phone },
      update: {},
      create: {
        id: newId('usr'),
        name: u.name,
        phone: u.phone,
        email: u.email,
        role: u.role,
        status: 'ACTIVE',
        referral_code: u.referral_code,
        updated_at: now,
      },
    })
    if (u.role === 'SUPER_ADMIN') adminId = user.id
  }
  return adminId
}

async function seedPlatformSettings(adminId: string): Promise<void> {
  const settings = [
    {
      key: 'fefo.thresholds',
      category: 'INVENTORY',
      value: { d2cMinRemainingDays: 60, qcomMinRemainingDays: 125, quarantineReviewDays: 55 },
      description:
        'Configurable FEFO remaining shelf-life thresholds for D2C, Quick-Commerce, and Quarantine review.',
    },
    {
      key: 'shipping.free_threshold',
      category: 'COMMERCE',
      value: { thresholdPaise: 69900, standardShippingPaise: 5900 },
      description: 'Free shipping order threshold in paise.',
    },
    {
      key: 'cod.rules',
      category: 'COD_RTO',
      value: {
        codEnabled: true,
        codFeePaise: 4900,
        lowRiskMaxScore: 30,
        maxCodOrderPaise: 250000,
        mediumRiskMaxScore: 65,
        partialCodDepositPaise: 10000,
      },
      description: 'Configurable COD/RTO risk scoring rules and fees.',
    },
    {
      key: 'gst.seller',
      category: 'TAX',
      value: {
        gstin: '29AABCM0000F1Z5',
        legalName: 'MORO Foods India Pvt. Ltd. (Placeholder)',
        originStateCode: 'KA',
        defaultGstRateBps: 500,
        fssaiRelabellerLicense: '10026043000000 (Sample)',
      },
      description: 'Seller GST and FSSAI configuration.',
    },
    {
      key: 'checkout.reservation',
      category: 'INVENTORY',
      value: { prepaidHoldMinutes: 15, codConfirmHoldHours: 24, prepaidIncentivePaise: 4000 },
      description: 'Checkout inventory reservation timeouts.',
    },
    {
      key: 'loyalty.rules',
      category: 'LOYALTY',
      value: {
        cashbackBps: 500,
        pointValuePaise: 100,
        reviewRewardPoints: 25,
        minOrderRedeemPaise: 50000,
      },
      description: 'Crunch Credits earn/redeem rules.',
    },
  ]

  for (const s of settings) {
    await prisma.platform_settings.upsert({
      where: { key: s.key },
      update: {},
      create: {
        key: s.key,
        category: s.category,
        value: s.value,
        description: s.description,
        updated_by: adminId || null,
        updated_at: now,
      },
    })
  }
}

async function seedCartonsAndBoxTiers(): Promise<void> {
  const cartons = [
    {
      name: '5-Ply 1.0 kg Trial Shipper',
      code: 'CARTON_1KG',
      length: 22,
      width: 16,
      height: 12,
      max_volume_cm3: 4224,
      maximum_weight: 1000,
      empty_weight_g: 160,
      cost_paise: 2200,
      packing_rules: { maxChipPouches: 4, maxNamkeenPouches: 4 },
    },
    {
      name: '5-Ply 1.5 kg Smart Shipper',
      code: 'CARTON_1_5KG',
      length: 24,
      width: 18,
      height: 14,
      max_volume_cm3: 6048,
      maximum_weight: 1500,
      empty_weight_g: 200,
      cost_paise: 2600,
      packing_rules: { maxChipPouches: 5, maxNamkeenPouches: 6 },
    },
    {
      name: '5-Ply 2.0 kg Family Shipper',
      code: 'CARTON_2KG_A',
      length: 26,
      width: 20,
      height: 16,
      max_volume_cm3: 8320,
      maximum_weight: 2000,
      empty_weight_g: 240,
      cost_paise: 3200,
      packing_rules: { maxChipPouches: 6, maxNamkeenPouches: 8 },
    },
    {
      name: '5-Ply 2.0 kg Value & Sub Shipper',
      code: 'CARTON_2KG_B',
      length: 28,
      width: 22,
      height: 16,
      max_volume_cm3: 9856,
      maximum_weight: 2200,
      empty_weight_g: 270,
      cost_paise: 3800,
      packing_rules: { maxChipPouches: 6, maxNamkeenPouches: 10 },
    },
  ]

  for (const c of cartons) {
    await prisma.carton_specs.upsert({
      where: { code: c.code },
      update: {},
      create: { id: newId('ctn'), ...c, status: 'ACTIVE' },
    })
  }

  const tiers = [
    {
      code: 'BOX_4',
      name: '4-Pack Trial',
      pack_count: 4,
      discount_bps: 0,
      fixed_price_paise: 38000,
      shipping_charge_paise: 4900,
      free_shipping_min_paise: 69900,
      max_chips_allowed: 4,
      carton_code: 'CARTON_1KG',
      sort_order: 1,
    },
    {
      code: 'BOX_6',
      name: '6-Pack Smart',
      pack_count: 6,
      discount_bps: 500,
      fixed_price_paise: null,
      shipping_charge_paise: 3900,
      free_shipping_min_paise: 69900,
      max_chips_allowed: 5,
      carton_code: 'CARTON_1_5KG',
      sort_order: 2,
    },
    {
      code: 'BOX_8',
      name: '8-Pack Family Crunch',
      pack_count: 8,
      discount_bps: 800,
      fixed_price_paise: 69900,
      shipping_charge_paise: 0,
      free_shipping_min_paise: 69900,
      max_chips_allowed: 6,
      carton_code: 'CARTON_2KG_A',
      sort_order: 3,
    },
    {
      code: 'BOX_10',
      name: '10-Pack Value / Sub',
      pack_count: 10,
      discount_bps: 1200,
      fixed_price_paise: 88900,
      shipping_charge_paise: 0,
      free_shipping_min_paise: 69900,
      max_chips_allowed: 6,
      carton_code: 'CARTON_2KG_B',
      sort_order: 4,
    },
  ]

  for (const t of tiers) {
    await prisma.box_tier_configs.upsert({
      where: { code: t.code },
      update: {},
      create: { id: newId('tier'), ...t, is_active: true },
    })
  }
}

async function seedCatalogAndBatches(adminId: string): Promise<void> {
  const categorySpecs = [
    {
      name: 'Air-popped Chips',
      slug: 'air-popped-chips',
      description: 'Popped with heat & pressure, misted post-bake with cold-pressed oils—never deep-fried.',
      sort_order: 1,
    },
    {
      name: 'Baked Namkeen',
      slug: 'baked-namkeen',
      description: 'Traditional Indian crunch baked in hot-air ovens and finished in unrefined cold-pressed oils.',
      sort_order: 2,
    },
    {
      name: 'Roasted Snacks',
      slug: 'roasted-snacks',
      description: 'High-protein dry-roasted legumes and lotus seeds tumbled in whole spices.',
      sort_order: 3,
    },
  ]

  const catIds = new Map<string, string>()
  for (const c of categorySpecs) {
    const cat = await prisma.categories.upsert({
      where: { slug: c.slug },
      update: {},
      create: { id: newId('cat'), ...c, status: 'ACTIVE', updated_at: now },
    })
    catIds.set(c.slug, cat.id)
  }

  const products = [
    {
      name: 'Chatpata Desi Masala Popped Chips',
      slug: 'chatpata-desi-masala-chips',
      sku: 'CHP-MAS-60',
      categorySlug: 'air-popped-chips',
      description:
        'Air-popped potato and chickpea chips misted warm with 11% wood-pressed Saurashtra groundnut oil, amchur, cumin, and Kashmiri chilli.',
      format: 'AIR_POPPED_CHIPS' as const,
      pack_size_g: 60,
      pack_size: '60g',
      volume_cm3: 918,
      mrp_paise: 6500,
      selling_price_paise: 6500,
      cost_paise: 2315,
      oil_type: 'GROUNDNUT' as const,
      oil_spray_pct: 11,
      spice_level: 'CHATPATA' as const,
      ingredients: [
        'Dehydrated Potato & Chickpea Flour',
        'Rice Flour',
        'Cold-Pressed Groundnut Oil',
        'Roasted Whole Spice Blend',
        'Natural Mixed Tocopherols (INS 307b)',
      ],
      ingredient_percentages: [
        { pct: 58, name: 'Dehydrated Potato & Chickpea Flour' },
        { pct: 19, name: 'Rice Flour' },
        { pct: 11, name: 'Cold-Pressed Groundnut Oil' },
        { pct: 11.5, name: 'Roasted Whole Spice Blend' },
        { pct: 0.5, name: 'Natural Mixed Tocopherols (INS 307b)' },
      ],
      allergens: ['Peanuts'],
      cross_contact_note:
        'Contains Peanuts (Cold-Pressed Groundnut Oil). Prepared in a facility that handles sesame.',
      nutrition: {
        per100g: {
          fatG: 11,
          kcal: 422,
          carbsG: 67,
          fibreG: 6.4,
          sugarG: 2.1,
          proteinG: 10,
          sodiumMg: 460,
          transFatG: 0,
          saturatedFatG: 1.9,
        },
      },
      dietary_tags: ['Zero Palm Oil', 'High-Fibre', 'Gluten-Free'],
      storage_instructions:
        'Store in a cool, dry place away from direct sunlight. Consume promptly once opened.',
      images: ['/images/packs/chp-mas-60.svg'],
      batchCode: 'KCH-2611-MAS01',
      mfg: '2026-11-17',
      exp: '2027-05-16',
      press: '2026-11-13',
      qty: 420,
      supplier: 'Saurashtra Wood-Pressed Groundnut Mill · Lot GN-2611-14',
      labName: 'ITC Labs — NABL ISO/IEC 17025 (Sample Record)',
      labRef: 'NABL-TC-6842-2611-MAS01',
      testDate: '2026-11-19',
    },
    {
      name: 'Curry Leaf & Roasted Garlic Chips',
      slug: 'curry-leaf-roasted-garlic-chips',
      sku: 'CHP-CUR-60',
      categorySlug: 'air-popped-chips',
      description:
        'Ragi and chickpea popped chips tumbled in 11% cold-pressed white sesame oil, crispy curry leaves, and slow-roasted garlic.',
      format: 'AIR_POPPED_CHIPS' as const,
      pack_size_g: 60,
      pack_size: '60g',
      volume_cm3: 918,
      mrp_paise: 6500,
      selling_price_paise: 6500,
      cost_paise: 2315,
      oil_type: 'SESAME' as const,
      oil_spray_pct: 11,
      spice_level: 'MEDIUM' as const,
      ingredients: [
        'Ragi & Chickpea Flour Blend',
        'Rice Flour',
        'Cold-Pressed White Sesame Oil',
        'Curry Leaves, Roasted Garlic & Rock Salt',
        'Natural Mixed Tocopherols (INS 307b)',
      ],
      ingredient_percentages: [
        { pct: 59, name: 'Ragi & Chickpea Flour Blend' },
        { pct: 21, name: 'Rice Flour' },
        { pct: 11, name: 'Cold-Pressed White Sesame Oil' },
        { pct: 8.5, name: 'Curry Leaves, Roasted Garlic & Rock Salt' },
        { pct: 0.5, name: 'Natural Mixed Tocopherols (INS 307b)' },
      ],
      allergens: ['Sesame'],
      cross_contact_note:
        'Contains Sesame. Formulated without peanut ingredients; verify shared-facility cross-contact before public launch.',
      nutrition: {
        per100g: {
          fatG: 11,
          kcal: 418,
          carbsG: 68,
          fibreG: 6.8,
          sugarG: 1.8,
          proteinG: 9,
          sodiumMg: 450,
          transFatG: 0,
          saturatedFatG: 1.7,
        },
      },
      dietary_tags: ['Zero Palm Oil', 'Peanut-Free', 'Gluten-Free', 'High-Fibre'],
      storage_instructions: 'Store in a cool, dry place away from direct sunlight.',
      images: ['/images/packs/chp-cur-60.svg'],
      batchCode: 'KCH-2611-CUR02',
      mfg: '2026-11-19',
      exp: '2027-05-18',
      press: '2026-11-15',
      qty: 340,
      supplier: 'Salem Chekku White Sesame Mill · Lot WS-2611-16',
      labName: 'Auriga Research Lab — NABL (Sample Record)',
      labRef: 'NABL-TC-5190-2611-CUR02',
      testDate: '2026-11-21',
    },
    {
      name: 'Himalayan Pink Salt & Cracked Pepper Chips',
      slug: 'himalayan-pink-salt-pepper-chips',
      sku: 'CHP-SLTP-60',
      categorySlug: 'air-popped-chips',
      description:
        'Crisp jowar-and-potato air-popped discs finished with 11% cold-pressed groundnut oil, Tellicherry cracked pepper, and Himalayan pink salt.',
      format: 'AIR_POPPED_CHIPS' as const,
      pack_size_g: 60,
      pack_size: '60g',
      volume_cm3: 918,
      mrp_paise: 6500,
      selling_price_paise: 6500,
      cost_paise: 2315,
      oil_type: 'GROUNDNUT' as const,
      oil_spray_pct: 11,
      spice_level: 'MILD' as const,
      ingredients: [
        'Jowar (Sorghum) & Potato Flakes',
        'Rice Flour',
        'Cold-Pressed Groundnut Oil',
        'Cracked Black Pepper & Pink Salt',
        'Natural Mixed Tocopherols (INS 307b)',
      ],
      ingredient_percentages: [
        { pct: 61, name: 'Jowar (Sorghum) & Potato Flakes' },
        { pct: 21, name: 'Rice Flour' },
        { pct: 11, name: 'Cold-Pressed Groundnut Oil' },
        { pct: 6.5, name: 'Cracked Black Pepper & Pink Salt' },
        { pct: 0.5, name: 'Natural Mixed Tocopherols (INS 307b)' },
      ],
      allergens: ['Peanuts'],
      cross_contact_note: 'Contains Peanuts (Cold-Pressed Groundnut Oil). Onion & garlic free.',
      nutrition: {
        per100g: {
          fatG: 11,
          kcal: 416,
          carbsG: 69,
          fibreG: 6.1,
          sugarG: 1.5,
          proteinG: 8,
          sodiumMg: 420,
          transFatG: 0,
          saturatedFatG: 1.9,
        },
      },
      dietary_tags: ['Zero Palm Oil', 'Onion-Garlic-Free', 'Gluten-Free', 'High-Fibre'],
      storage_instructions: 'Store in a cool, dry place away from direct sunlight.',
      images: ['/images/packs/chp-sltp-60.svg'],
      batchCode: 'KCH-2611-SLTP04',
      mfg: '2026-11-18',
      exp: '2027-05-17',
      press: '2026-11-14',
      qty: 380,
      supplier: 'Saurashtra Wood-Pressed Groundnut Mill · Lot GN-2611-14',
      labName: 'ITC Labs — NABL ISO/IEC 17025 (Sample Record)',
      labRef: 'NABL-TC-6842-2611-SLTP04',
      testDate: '2026-11-20',
    },
    {
      name: 'Bikaneri Millet Bhujia',
      slug: 'bikaneri-millet-bhujia',
      sku: 'NAM-BHU-150',
      categorySlug: 'baked-namkeen',
      description:
        'Hot-air baked besan, moth bean, and jowar sev misted with 13% cold-pressed groundnut oil and aromatic clove-pepper spices in a resealable zipper pouch.',
      format: 'BAKED_NAMKEEN' as const,
      pack_size_g: 150,
      pack_size: '150g',
      volume_cm3: 704,
      mrp_paise: 12500,
      selling_price_paise: 12500,
      cost_paise: 4200,
      oil_type: 'GROUNDNUT' as const,
      oil_spray_pct: 13,
      spice_level: 'CHATPATA' as const,
      ingredients: [
        'Besan & Moth Bean Flour',
        'Jowar (Sorghum) Flour',
        'Cold-Pressed Groundnut Oil',
        'Bikaneri Spice Blend & Rock Salt',
        'Natural Mixed Tocopherols (INS 307b)',
      ],
      ingredient_percentages: [
        { pct: 56, name: 'Besan & Moth Bean Flour' },
        { pct: 23, name: 'Jowar (Sorghum) Flour' },
        { pct: 13, name: 'Cold-Pressed Groundnut Oil' },
        { pct: 7.5, name: 'Bikaneri Spice Blend & Rock Salt' },
        { pct: 0.5, name: 'Natural Mixed Tocopherols (INS 307b)' },
      ],
      allergens: ['Peanuts'],
      cross_contact_note: 'Contains Peanuts (Cold-Pressed Groundnut Oil). Onion & garlic free.',
      nutrition: {
        per100g: {
          fatG: 14,
          kcal: 438,
          carbsG: 61,
          fibreG: 7.5,
          sugarG: 2,
          proteinG: 13,
          sodiumMg: 470,
          transFatG: 0,
          saturatedFatG: 2.2,
        },
      },
      dietary_tags: ['Zero Palm Oil', 'High-Protein', 'High-Fibre', 'Onion-Garlic-Free'],
      storage_instructions: 'Reseal zipper tightly after each use. Store in a cool, dry place.',
      images: ['/images/packs/nam-bhu-150.svg'],
      batchCode: 'KCH-2611-BHU03',
      mfg: '2026-11-16',
      exp: '2027-05-15',
      press: '2026-11-12',
      qty: 510,
      supplier: 'Saurashtra Wood-Pressed Groundnut Mill · Lot GN-2611-12',
      labName: 'ITC Labs — NABL ISO/IEC 17025 (Sample Record)',
      labRef: 'NABL-TC-6842-2611-BHU03',
      testDate: '2026-11-18',
    },
    {
      name: 'Madras Crunch Millet Mixture',
      slug: 'madras-crunch-millet-mixture',
      sku: 'NAM-MAD-150',
      categorySlug: 'baked-namkeen',
      description:
        'Oven-crisped ragi flakes, poha, and roasted chana tumbled in 13% cold-pressed white sesame oil, curry leaves, hing, and mild chilli.',
      format: 'BAKED_NAMKEEN' as const,
      pack_size_g: 150,
      pack_size: '150g',
      volume_cm3: 704,
      mrp_paise: 12500,
      selling_price_paise: 12500,
      cost_paise: 4200,
      oil_type: 'SESAME' as const,
      oil_spray_pct: 13,
      spice_level: 'MEDIUM' as const,
      ingredients: [
        'Ragi Flakes & Flattened Rice (Poha)',
        'Roasted Bengal Gram (Chana Dal)',
        'Cold-Pressed White Sesame Oil',
        'Curry Leaves, Hing, Turmeric & Rock Salt',
        'Natural Mixed Tocopherols (INS 307b)',
      ],
      ingredient_percentages: [
        { pct: 54, name: 'Ragi Flakes & Flattened Rice (Poha)' },
        { pct: 25, name: 'Roasted Bengal Gram (Chana Dal)' },
        { pct: 13, name: 'Cold-Pressed White Sesame Oil' },
        { pct: 7.5, name: 'Curry Leaves, Hing, Turmeric & Rock Salt' },
        { pct: 0.5, name: 'Natural Mixed Tocopherols (INS 307b)' },
      ],
      allergens: ['Sesame'],
      cross_contact_note:
        'Contains Sesame. Formulated without peanut ingredients; verify shared-facility cross-contact before public launch.',
      nutrition: {
        per100g: {
          fatG: 13,
          kcal: 430,
          carbsG: 63,
          fibreG: 7.2,
          sugarG: 2.2,
          proteinG: 12,
          sodiumMg: 450,
          transFatG: 0,
          saturatedFatG: 2,
        },
      },
      dietary_tags: ['Zero Palm Oil', 'Peanut-Free', 'High-Protein', 'High-Fibre'],
      storage_instructions: 'Reseal zipper tightly after each use. Store in a cool, dry place.',
      images: ['/images/packs/nam-mad-150.svg'],
      batchCode: 'KCH-2611-MAD05',
      mfg: '2026-09-01',
      exp: '2027-02-28',
      press: '2026-08-28',
      qty: 460,
      supplier: 'Salem Chekku White Sesame Mill · Lot WS-2608-29',
      labName: 'Auriga Research Lab — NABL (Sample Record)',
      labRef: 'NABL-TC-5190-2609-MAD05',
      testDate: '2026-09-03',
    },
    {
      name: 'Pudina Chana & Makhana Crunch',
      slug: 'pudina-chana-makhana-crunch',
      sku: 'NAM-PUD-150',
      categorySlug: 'roasted-snacks',
      description:
        'Dry-roasted chickpeas, puffed fox nuts (makhana), and peanuts atomized with 10% cold-pressed groundnut oil and garden mint seasoning.',
      format: 'ROASTED_SNACKS' as const,
      pack_size_g: 150,
      pack_size: '150g',
      volume_cm3: 704,
      mrp_paise: 12500,
      selling_price_paise: 12500,
      cost_paise: 4200,
      oil_type: 'GROUNDNUT' as const,
      oil_spray_pct: 10,
      spice_level: 'MEDIUM' as const,
      ingredients: [
        'Dry-Roasted Chickpeas (Chana)',
        'Popped Makhana & Dry-Roasted Peanuts',
        'Cold-Pressed Groundnut Oil',
        'Dehydrated Pudina, Amchur & Black Salt',
        'Natural Mixed Tocopherols (INS 307b)',
      ],
      ingredient_percentages: [
        { pct: 52, name: 'Dry-Roasted Chickpeas (Chana)' },
        { pct: 30, name: 'Popped Makhana & Dry-Roasted Peanuts' },
        { pct: 10, name: 'Cold-Pressed Groundnut Oil' },
        { pct: 7.5, name: 'Dehydrated Pudina, Amchur & Black Salt' },
        { pct: 0.5, name: 'Natural Mixed Tocopherols (INS 307b)' },
      ],
      allergens: ['Peanuts'],
      cross_contact_note: 'Contains Peanuts (Whole Dry-Roasted Peanuts + Cold-Pressed Groundnut Oil).',
      nutrition: {
        per100g: {
          fatG: 14,
          kcal: 434,
          carbsG: 56,
          fibreG: 8.4,
          sugarG: 1.9,
          proteinG: 16,
          sodiumMg: 440,
          transFatG: 0,
          saturatedFatG: 2.1,
        },
      },
      dietary_tags: ['Zero Palm Oil', 'High-Protein', 'High-Fibre', 'Onion-Garlic-Free'],
      storage_instructions: 'Reseal zipper tightly after each use. Store in a cool, dry place.',
      images: ['/images/packs/nam-pud-150.svg'],
      batchCode: 'KCH-2611-PUD06',
      mfg: '2026-11-15',
      exp: '2027-05-14',
      press: '2026-11-11',
      qty: 390,
      supplier: 'Saurashtra Wood-Pressed Groundnut Mill · Lot GN-2611-12',
      labName: 'ITC Labs — NABL ISO/IEC 17025 (Sample Record)',
      labRef: 'NABL-TC-6842-2611-PUD06',
      testDate: '2026-11-17',
    },
  ]

  let masalaProductId = ''
  for (const p of products) {
    const categoryId = catIds.get(p.categorySlug)!
    const prod = await prisma.products.upsert({
      where: { sku: p.sku },
      update: {},
      create: {
        id: newId('prd'),
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        category_id: categoryId,
        description: p.description,
        format: p.format,
        pack_size_g: p.pack_size_g,
        pack_size: p.pack_size,
        volume_cm3: p.volume_cm3,
        mrp_paise: p.mrp_paise,
        selling_price_paise: p.selling_price_paise,
        cost_paise: p.cost_paise,
        hsn_code: '21069099',
        gst_rate: 500,
        oil_type: p.oil_type,
        oil_spray_pct: p.oil_spray_pct,
        spice_level: p.spice_level,
        ingredients: p.ingredients,
        ingredient_percentages: p.ingredient_percentages,
        ingredients_verified: false,
        allergens: p.allergens,
        cross_contact_note: p.cross_contact_note,
        nutrition: p.nutrition,
        nutrition_verified: false,
        dietary_tags: p.dietary_tags,
        storage_instructions: p.storage_instructions,
        images: p.images,
        low_stock_threshold: 50,
        is_featured: true,
        status: 'ACTIVE',
        updated_at: now,
      },
    })
    if (p.sku === 'CHP-MAS-60') masalaProductId = prod.id

    const batch = await prisma.product_batches.upsert({
      where: { batch_code: p.batchCode },
      update: {},
      create: {
        id: newId('bat'),
        product_id: prod.id,
        batch_code: p.batchCode,
        manufacturing_date: new Date(`${p.mfg}T00:00:00.000Z`),
        best_before_date: new Date(`${p.exp}T00:00:00.000Z`),
        produced_quantity: p.qty,
        available_quantity: p.qty,
        reserved_quantity: 0,
        oil_supplier: p.supplier,
        oil_lot_number: p.batchCode,
        oil_pressing_date: new Date(`${p.press}T00:00:00.000Z`),
        copacker_code: 'SAURASHTRA-01',
        status: 'VERIFIED',
        updated_at: now,
      },
    })

    const existingReport = await prisma.lab_reports.findFirst({
      where: { batch_id: batch.id, report_reference: p.labRef },
    })
    if (!existingReport) {
      await prisma.lab_reports.create({
        data: {
          id: newId('lab'),
          batch_id: batch.id,
          laboratory_name: p.labName,
          report_reference: p.labRef,
          testing_date: new Date(`${p.testDate}T00:00:00.000Z`),
          report_file_url: `/api/batches/verify/${p.batchCode}`,
          test_results: {
            moisturePct: 2.1,
            palmOilResult: '0.00% — NOT DETECTED (GC-FID)',
            aflatoxinB1Ppb: '<1.0 ppb',
            freeFattyAcidsPct: 0.22,
            peroxideValueMeqKg: 2.4,
          },
          is_sample_report: true,
          verification_status: 'APPROVED',
          approved_by: adminId || null,
        },
      })
    }
  }

  // Seed quarantined older lot sample for FEFO/Admin verification
  if (masalaProductId) {
    const quarantinedBatch = await prisma.product_batches.upsert({
      where: { batch_code: 'KCH-2607-MAS00' },
      update: {},
      create: {
        id: newId('bat'),
        product_id: masalaProductId,
        batch_code: 'KCH-2607-MAS00',
        manufacturing_date: new Date('2026-07-17T00:00:00.000Z'),
        best_before_date: new Date('2027-01-13T00:00:00.000Z'),
        produced_quantity: 64,
        available_quantity: 64,
        reserved_quantity: 0,
        oil_supplier: 'Saurashtra Wood-Pressed Groundnut Mill · Lot GN-2607-11',
        oil_lot_number: 'KCH-2607-MAS00',
        oil_pressing_date: new Date('2026-07-13T00:00:00.000Z'),
        copacker_code: 'SAURASHTRA-01',
        status: 'QUARANTINED',
        updated_at: now,
      },
    })

    const qReport = await prisma.lab_reports.findFirst({
      where: { batch_id: quarantinedBatch.id, report_reference: 'NABL-TC-6842-2607-MAS00' },
    })
    if (!qReport) {
      await prisma.lab_reports.create({
        data: {
          id: newId('lab'),
          batch_id: quarantinedBatch.id,
          laboratory_name: 'ITC Labs — NABL ISO/IEC 17025 (Sample Record)',
          report_reference: 'NABL-TC-6842-2607-MAS00',
          testing_date: new Date('2026-07-19T00:00:00.000Z'),
          report_file_url: '/api/batches/verify/KCH-2607-MAS00',
          test_results: {
            moisturePct: 2.1,
            palmOilResult: '0.00% — NOT DETECTED (GC-FID)',
            aflatoxinB1Ppb: '<1.0 ppb',
            freeFattyAcidsPct: 0.22,
            peroxideValueMeqKg: 2.4,
          },
          is_sample_report: true,
          verification_status: 'APPROVED',
          approved_by: adminId || null,
        },
      })
    }
  }
}

async function seedCoupons(): Promise<void> {
  const coupons = [
    {
      code: 'QR100',
      discount_type: 'FIXED_PAISE' as const,
      discount_value: 10000,
      minimum_order_paise: 69900,
      maximum_discount_paise: 10000,
      usage_limit: 5000,
      per_user_limit: 1,
      first_order_only: true,
      stackable: false,
      start_date: new Date('2026-11-26T00:00:00.000Z'),
      expiry_date: new Date('2027-11-27T00:00:00.000Z'),
    },
    {
      code: 'QR100-VERIFIED',
      discount_type: 'FIXED_PAISE' as const,
      discount_value: 10000,
      minimum_order_paise: 69900,
      maximum_discount_paise: 10000,
      usage_limit: 5000,
      per_user_limit: 1,
      first_order_only: true,
      stackable: false,
      start_date: new Date('2026-11-26T00:00:00.000Z'),
      expiry_date: new Date('2027-11-27T00:00:00.000Z'),
    },
  ]

  for (const c of coupons) {
    await prisma.coupons.upsert({
      where: { code: c.code },
      update: {},
      create: {
        id: newId('cpn'),
        ...c,
        status: 'ACTIVE',
      },
    })
  }
}

async function main() {
  const adminId = await seedUsers()
  await seedPlatformSettings(adminId)
  await seedCartonsAndBoxTiers()
  await seedCatalogAndBatches(adminId)
  await seedCoupons()
  await ensureSequencesReady()
  console.log('MORO database seed complete (idempotent).')
}

main()
  .catch((err) => {
    console.error('MORO seed failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

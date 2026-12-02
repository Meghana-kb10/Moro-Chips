import { Router, type Router as ExpressRouter } from 'express'
import { prisma } from '../db/prisma.js'
import { getOrSetCached } from '../services/cacheService.js'

export const contentRouter: ExpressRouter = Router()

const OIL_AND_INGREDIENTS_GUIDE = [
  {
    id: 'cp-groundnut',
    title: 'Cold-Pressed Groundnut (Chekku) Oil',
    extractionMethod: 'Wooden ghani / expeller cold-pressed below 45°C',
    smokePointC: 227,
    zeroPalmGuarantee: '0.00% palmolein or RBD solvent extract (GC-FID verified)',
    usedIn: ['Plantain Chips (Desi Masala)', 'Plantain Chips (Salty Pepper)', 'Millet Bhujia', 'Madras Mixture'],
  },
  {
    id: 'cp-white-sesame',
    title: 'Cold-Pressed White Sesame (Nallennai) Oil',
    extractionMethod: 'First-press hulled white sesame seed cold-pressed in Tamil Nadu',
    smokePointC: 215,
    zeroPalmGuarantee: '100% peanut-free cooking line for sesame-oil SKUs',
    usedIn: ['Curry Leaf & Garlic Chips', 'Roasted Makhana / Pudina Crunch'],
  },
]

const PAIRINGS_AND_RECIPES = [
  {
    id: 'chaat-masala-plantain',
    title: '2-Min Monsoon Masala Chaat Bowl',
    prepMinutes: 2,
    featuredSku: 'CHP-MAS-60',
    steps: [
      'Crush 1 pouch of Air-Popped Plantain Chips into a bowl.',
      'Toss with finely diced onion, tomato, coriander, and a squeeze of lime.',
      'Top with yogurt drizzle and serve immediately for clean crunch.',
    ],
  },
  {
    id: 'south-indian-chai-platter',
    title: '4 PM Filter Coffee & Curry-Leaf Crunch',
    prepMinutes: 2,
    featuredSku: 'CHP-CUR-60',
    steps: [
      'Pair 1 peanut-free Curry Leaf & Garlic Chips pouch with hot filter kaapi.',
      'Drizzle 1 tsp pomegranate seeds + grated fresh coconut on top.',
    ],
  },
  {
    id: 'millet-bhel-desk-jar',
    title: 'Desk-Safe Probiotic Millet Bhel',
    prepMinutes: 2,
    featuredSku: 'NAM-BHU-150',
    steps: [
      'Combine 45g Jowar-Bajra Millet Bhujia with roasted makhana.',
      'Add dry ginger, cumin pinch, and lemon juice.',
    ],
  },
]

contentRouter.get('/ingredients', async (_req, res, next) => {
  try {
    const data = await getOrSetCached('moro:cache:content:ingredients', 300, async () => {
      const products = await prisma.products.findMany({
        where: { status: 'ACTIVE' },
        select: { sku: true, name: true, oil_type: true, oil_spray_pct: true, ingredients: true, ingredient_percentages: true },
        orderBy: { name: 'asc' },
      })
      return {
        oils: OIL_AND_INGREDIENTS_GUIDE,
        skuBreakdowns: products,
      }
    })
    res.json({ ok: true, data })
  } catch (err) {
    next(err)
  }
})

contentRouter.get('/recipes', (_req, res) => {
  res.json({ ok: true, data: PAIRINGS_AND_RECIPES })
})

import { OilType, Prisma, SnackFormat, SpiceLevel } from '@prisma/client'
import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'
import { getCatalogCacheVersion, getOrSetCached, hashCacheInput } from './cacheService.js'

export interface ProductFilterQuery {
  category?: string
  format?: string
  oilType?: string
  spiceLevel?: string
  peanutFree?: boolean
  sesameFree?: boolean
  glutenFree?: boolean
  onionGarlicFree?: boolean
  highProtein?: boolean
  highFibre?: boolean
  craving?: string
  minPricePaise?: number
  maxPricePaise?: number
  inStockOnly?: boolean
  search?: string
  sort?: 'featured' | 'price-asc' | 'price-desc' | 'protein-desc' | 'sodium-asc'
  page?: number
  limit?: number
}

function daysUntil(date: Date): number {
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
}

function getNumericMacro(nutrition: unknown, key: string): number {
  if (!nutrition || typeof nutrition !== 'object') return 0
  const val = (nutrition as Record<string, unknown>)[key]
  if (typeof val === 'number') return val
  if (typeof val === 'string') {
    const parsed = parseFloat(val)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function stringList(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String)
  return []
}

function matchesCraving(product: {
  format: SnackFormat
  oil_type: OilType
  spice_level: SpiceLevel
  allergens: unknown
  dietary_tags: unknown
  nutrition: unknown
}, craving?: string): boolean {
  if (!craving) return true
  const tags = stringList(product.dietary_tags).map((t) => t.toLowerCase())
  const allergens = stringList(product.allergens).map((a) => a.toLowerCase())
  const protein = getNumericMacro(product.nutrition, 'proteinG') || getNumericMacro(product.nutrition, 'protein')

  switch (craving) {
    case '4pm-chai':
      return product.format === 'AIR_POPPED_CHIPS' || product.spice_level === 'CHATPATA'
    case 'office-desk':
      return true
    case 'kids-tiffin':
      return product.spice_level === 'MILD' || !allergens.some((a) => a.includes('peanut'))
    case 'peanut-free':
      return !allergens.some((a) => a.includes('peanut')) && product.oil_type === 'SESAME'
    case 'high-protein':
      return protein >= 10 || tags.some((t) => t.includes('high-protein'))
    default:
      return true
  }
}

export async function listProducts(filters: ProductFilterQuery) {
  const ver = await getCatalogCacheVersion()
  const cacheKey = `moro:cache:products:v${ver}:${hashCacheInput(filters)}`
  return getOrSetCached(cacheKey, 15, () => loadProductsFromDb(filters))
}

async function loadProductsFromDb(filters: ProductFilterQuery) {
  const where: Prisma.productsWhereInput = { status: 'ACTIVE' }

  if (filters.category) {
    where.categories = { slug: filters.category }
  }
  if (filters.format) {
    if (filters.format === 'Air-Popped Chips' || filters.format === 'AIR_POPPED_CHIPS') {
      where.format = 'AIR_POPPED_CHIPS'
    } else if (filters.format === 'Baked Namkeen' || filters.format === 'BAKED_NAMKEEN') {
      where.format = 'BAKED_NAMKEEN'
    } else if (filters.format === 'ROASTED_SNACKS') {
      where.format = 'ROASTED_SNACKS'
    }
  }
  if (filters.oilType) {
    if (filters.oilType === 'CP Groundnut' || filters.oilType === 'GROUNDNUT') {
      where.oil_type = 'GROUNDNUT'
    } else if (filters.oilType === 'CP White Sesame' || filters.oilType === 'SESAME') {
      where.oil_type = 'SESAME'
    }
  }
  if (filters.spiceLevel) {
    const up = filters.spiceLevel.toUpperCase()
    if (up === 'MILD' || up === 'MEDIUM' || up === 'CHATPATA') {
      where.spice_level = up as SpiceLevel
    }
  }
  if (typeof filters.minPricePaise === 'number' || typeof filters.maxPricePaise === 'number') {
    where.selling_price_paise = {
      gte: filters.minPricePaise,
      lte: filters.maxPricePaise,
    }
  }
  if (filters.search) {
    const q = filters.search.trim()
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { sku: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ]
  }

  const thresholdRow = await prisma.platform_settings.findUnique({ where: { key: 'fefo.thresholds' } })
  const d2cMinDays = Number((thresholdRow?.value as Record<string, unknown> | undefined)?.d2cMinRemainingDays ?? 60)

  const rows = await prisma.products.findMany({
    where,
    include: {
      categories: { select: { id: true, name: true, slug: true } },
      product_batches: {
        where: { status: 'VERIFIED' },
        orderBy: { best_before_date: 'asc' },
        include: {
          lab_reports: {
            where: { verification_status: 'APPROVED' },
            orderBy: { created_at: 'desc' },
            take: 1,
          },
        },
      },
    },
    orderBy: [{ is_featured: 'desc' }, { pack_size_g: 'asc' }, { name: 'asc' }],
  })

  const filtered = rows
    .map((p) => {
      const eligibleBatches = p.product_batches.filter(
        (b) => b.available_quantity > 0 && daysUntil(b.best_before_date) >= d2cMinDays,
      )
      const availableStock = eligibleBatches.reduce((sum, b) => sum + b.available_quantity, 0)
      const allergens = stringList(p.allergens).map((a) => a.toLowerCase())
      const tags = stringList(p.dietary_tags).map((t) => t.toLowerCase())
      const proteinG = getNumericMacro(p.nutrition, 'proteinG') || getNumericMacro(p.nutrition, 'protein')
      const fibreG = getNumericMacro(p.nutrition, 'fiberG') || getNumericMacro(p.nutrition, 'fibre')
      const sodiumMg = getNumericMacro(p.nutrition, 'sodiumMg') || getNumericMacro(p.nutrition, 'sodium')
      const latestBatch = eligibleBatches[0] || p.product_batches[0] || null
      const latestReport = latestBatch?.lab_reports[0] || null

      return {
        row: p,
        availableStock,
        peanutFree: !allergens.some((a) => a.includes('peanut')) && p.oil_type === 'SESAME',
        sesameFree: !allergens.some((a) => a.includes('sesame')) && p.oil_type === 'GROUNDNUT',
        glutenFree: tags.some((t) => t.includes('gluten-free')),
        onionGarlicFree: tags.some((t) => t.includes('onion-garlic-free')),
        proteinG,
        fibreG,
        sodiumMg,
        latestBatch,
        latestReport,
      }
    })
    .filter((item) => {
      if (filters.peanutFree && !item.peanutFree) return false
      if (filters.sesameFree && !item.sesameFree) return false
      if (filters.glutenFree && !item.glutenFree) return false
      if (filters.onionGarlicFree && !item.onionGarlicFree) return false
      if (filters.highProtein && item.proteinG < 10) return false
      if (filters.highFibre && item.fibreG < 6) return false
      if (filters.inStockOnly && item.availableStock <= 0) return false
      if (!matchesCraving(item.row, filters.craving)) return false
      return true
    })

  if (filters.sort === 'price-asc') {
    filtered.sort((a, b) => a.row.selling_price_paise - b.row.selling_price_paise)
  } else if (filters.sort === 'price-desc') {
    filtered.sort((a, b) => b.row.selling_price_paise - a.row.selling_price_paise)
  } else if (filters.sort === 'protein-desc') {
    filtered.sort((a, b) => b.proteinG - a.proteinG)
  } else if (filters.sort === 'sodium-asc') {
    filtered.sort((a, b) => a.sodiumMg - b.sodiumMg)
  }

  const page = Math.max(1, filters.page ?? 1)
  const limit = Math.min(50, Math.max(1, filters.limit ?? 20))
  const total = filtered.length
  const paged = filtered.slice((page - 1) * limit, page * limit)

  return {
    items: paged.map(({ row: p, availableStock, peanutFree, glutenFree, onionGarlicFree, latestBatch, latestReport }) => ({
      id: p.id,
      sku: p.sku,
      slug: p.slug,
      name: p.name,
      category: p.categories,
      description: p.description,
      format: p.format,
      oilType: p.oil_type,
      oilSprayPct: p.oil_spray_pct,
      spiceLevel: p.spice_level,
      packSizeG: p.pack_size_g,
      packSize: p.pack_size,
      volumeCm3: p.volume_cm3,
      mrpPaise: p.mrp_paise,
      sellingPricePaise: p.selling_price_paise,
      sellingPriceRs: p.selling_price_paise / 100,
      hsnCode: p.hsn_code,
      gstRateBps: p.gst_rate,
      ingredients: p.ingredients,
      ingredientPercentages: p.ingredient_percentages,
      ingredientsVerified: p.ingredients_verified,
      allergens: p.allergens,
      crossContactNote: p.cross_contact_note,
      nutrition: p.nutrition,
      nutritionVerified: p.nutrition_verified,
      dietaryTags: p.dietary_tags,
      peanutFree,
      glutenFree,
      onionGarlicFree,
      storageInstructions: p.storage_instructions,
      availableStock,
      inStock: availableStock > 0,
      isFeatured: p.is_featured,
      latestBatch: latestBatch
        ? {
            id: latestBatch.id,
            batchCode: latestBatch.batch_code,
            bestBeforeDate: latestBatch.best_before_date.toISOString().slice(0, 10),
            daysRemaining: daysUntil(latestBatch.best_before_date),
            status: latestBatch.status,
            isSampleReport: latestReport ? latestReport.is_sample_report : true,
          }
        : null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function getProductBySlug(slug: string) {
  const ver = await getCatalogCacheVersion()
  return getOrSetCached(`moro:cache:product:v${ver}:${slug}`, 15, () => loadProductBySlugFromDb(slug))
}

async function loadProductBySlugFromDb(slug: string) {
  const product = await prisma.products.findUnique({
    where: { slug },
    include: {
      categories: true,
      product_batches: {
        where: { status: 'VERIFIED' },
        orderBy: { best_before_date: 'asc' },
        include: {
          lab_reports: {
            where: { verification_status: 'APPROVED' },
            orderBy: { created_at: 'desc' },
            take: 1,
          },
        },
      },
    },
  })

  if (!product) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', `Product "${slug}" not found`)
  }

  const thresholdRow = await prisma.platform_settings.findUnique({ where: { key: 'fefo.thresholds' } })
  const d2cMinDays = Number((thresholdRow?.value as Record<string, unknown> | undefined)?.d2cMinRemainingDays ?? 60)

  const eligibleBatches = product.product_batches.filter(
    (b) => b.available_quantity > 0 && daysUntil(b.best_before_date) >= d2cMinDays,
  )
  const availableStock = eligibleBatches.reduce((sum, b) => sum + b.available_quantity, 0)
  const activeBatch = eligibleBatches[0] || product.product_batches[0] || null
  const labReport = activeBatch?.lab_reports[0] || null

  const related = await prisma.products.findMany({
    where: { status: 'ACTIVE', id: { not: product.id } },
    select: { id: true, sku: true, slug: true, name: true, pack_size: true, selling_price_paise: true, format: true },
    take: 3,
  })

  return {
    id: product.id,
    sku: product.sku,
    slug: product.slug,
    name: product.name,
    category: product.categories,
    description: product.description,
    format: product.format,
    oilType: product.oil_type,
    oilSprayPct: product.oil_spray_pct,
    spiceLevel: product.spice_level,
    packSizeG: product.pack_size_g,
    packSize: product.pack_size,
    volumeCm3: product.volume_cm3,
    mrpPaise: product.mrp_paise,
    sellingPricePaise: product.selling_price_paise,
    hsnCode: product.hsn_code,
    gstRateBps: product.gst_rate,
    ingredients: product.ingredients,
    ingredientPercentages: product.ingredient_percentages,
    ingredientsVerified: product.ingredients_verified,
    allergens: product.allergens,
    crossContactNote: product.cross_contact_note,
    nutrition: product.nutrition,
    nutritionVerified: product.nutrition_verified,
    dietaryTags: product.dietary_tags,
    storageInstructions: product.storage_instructions,
    availableStock,
    activeBatch: activeBatch
      ? {
          id: activeBatch.id,
          batchCode: activeBatch.batch_code,
          manufacturingDate: activeBatch.manufacturing_date.toISOString().slice(0, 10),
          bestBeforeDate: activeBatch.best_before_date.toISOString().slice(0, 10),
          daysRemaining: daysUntil(activeBatch.best_before_date),
          oilSupplier: activeBatch.oil_supplier,
          oilLotNumber: activeBatch.oil_lot_number,
          status: activeBatch.status,
        }
      : null,
    labReport: labReport
      ? {
          id: labReport.id,
          laboratoryName: labReport.laboratory_name,
          reportReference: labReport.report_reference,
          testingDate: labReport.testing_date.toISOString().slice(0, 10),
          testResults: labReport.test_results,
          verificationStatus: labReport.verification_status,
          isSampleReport: labReport.is_sample_report,
        }
      : null,
    isSampleReport: labReport ? labReport.is_sample_report : true,
    relatedProducts: related,
  }
}

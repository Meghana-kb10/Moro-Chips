import { Router, type Router as ExpressRouter } from 'express'
import { getProductBySlug, listProducts } from '../services/catalogService.js'

export const productsRouter: ExpressRouter = Router()

productsRouter.get('/', async (req, res, next) => {
  try {
    const q = req.query
    const data = await listProducts({
      category: typeof q.category === 'string' ? q.category : undefined,
      format: typeof q.format === 'string' ? q.format : undefined,
      oilType: typeof q.oilType === 'string' ? q.oilType : undefined,
      spiceLevel: typeof q.spiceLevel === 'string' ? q.spiceLevel : undefined,
      peanutFree: q.peanutFree === 'true',
      sesameFree: q.sesameFree === 'true',
      glutenFree: q.glutenFree === 'true',
      onionGarlicFree: q.onionGarlicFree === 'true',
      highProtein: q.highProtein === 'true',
      highFibre: q.highFibre === 'true',
      craving: typeof q.craving === 'string' ? q.craving : undefined,
      minPricePaise: q.minPricePaise ? Number(q.minPricePaise) : undefined,
      maxPricePaise: q.maxPricePaise ? Number(q.maxPricePaise) : undefined,
      inStockOnly: q.inStockOnly === 'true',
      search: typeof q.search === 'string' ? q.search : undefined,
      sort: (typeof q.sort === 'string' ? q.sort : undefined) as
        | 'featured'
        | 'price-asc'
        | 'price-desc'
        | 'protein-desc'
        | 'sodium-asc'
        | undefined,
      page: q.page ? Number(q.page) : 1,
      limit: q.limit ? Number(q.limit) : 20,
    })
    res.json({ ok: true, data })
  } catch (err) {
    next(err)
  }
})

productsRouter.get('/:slug', async (req, res, next) => {
  try {
    const product = await getProductBySlug(req.params.slug)
    res.json({ ok: true, data: product })
  } catch (err) {
    next(err)
  }
})

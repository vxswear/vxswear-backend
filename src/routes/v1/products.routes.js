import { Router } from 'express'
import { data } from '../../data/index.js'
import { asyncHandler, HttpError } from '../../middleware/error.js'

const router = Router()

function parseQuery(q) {
  const out = {}
  if (q.vibe) out.vibe = q.vibe
  if (q.collectionLine) out.collectionLine = q.collectionLine
  if (q.category) out.category = q.category
  if (q.size) out.size = q.size
  if (q.search) out.search = q.search
  if (q.sort) out.sort = q.sort
  if (q.minPrice !== undefined) out.minPrice = Number(q.minPrice)
  if (q.maxPrice !== undefined) out.maxPrice = Number(q.maxPrice)
  if (q.limit !== undefined) out.limit = Number(q.limit)
  if (q.featured !== undefined) {
    out.featured = q.featured === 'true' || q.featured === '1' || q.featured === true
  }
  return out
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const products = await data.listProducts(parseQuery(req.query))
    // Storefront must reflect admin edits immediately — never serve a stale list.
    res.set('Cache-Control', 'no-store')
    res.ok(products)
  }),
)

router.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const product = await data.getProductBySlug(req.params.slug)
    if (!product) throw new HttpError(404, 'Product not found')
    res.set('Cache-Control', 'no-store')
    res.ok(product)
  }),
)

export default router

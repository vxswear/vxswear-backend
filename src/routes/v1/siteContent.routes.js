import { Router } from 'express'
import { data } from '../../data/index.js'
import { asyncHandler } from '../../middleware/error.js'

const router = Router()

/** Public storefront copy — always fresh, never cached. */
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const content = await data.getSiteContent()
    res.set('Cache-Control', 'no-store')
    res.ok(content)
  }),
)

export default router

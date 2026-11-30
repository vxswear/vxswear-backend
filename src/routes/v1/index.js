import { Router } from 'express'
import { data } from '../../data/index.js'
import { isProduction } from '../../config/env.js'
import { asyncHandler } from '../../middleware/error.js'
import productsRoutes from './products.routes.js'
import couponsRoutes from './coupons.routes.js'
import ordersRoutes from './orders.routes.js'
import authRoutes from './auth.routes.js'
import siteContentRoutes from './siteContent.routes.js'
import mediaRoutes from './media.routes.js'
import adminRoutes from './admin.routes.js'

const router = Router()

router.get('/health', (req, res) => {
  res.ok({
    status: 'ok',
    db: data.mode,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  })
})

router.use('/products', productsRoutes)
router.use('/coupons', couponsRoutes)
router.use('/orders', ordersRoutes)
router.use('/auth', authRoutes)
router.use('/site-content', siteContentRoutes)
router.use('/media', mediaRoutes)
router.use('/admin', adminRoutes)

// Dev-only reseed — never registered in production.
if (!isProduction) {
  router.post(
    '/seed',
    asyncHandler(async (req, res) => {
      const counts = await data.reset()
      res.ok({ seeded: true, db: data.mode, ...counts })
    }),
  )
}

export default router

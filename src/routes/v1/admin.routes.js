import { Router } from 'express'
import multer from 'multer'
import { data } from '../../data/index.js'
import { catalogCoupons } from '../../data/catalog.js'
import { asyncHandler, HttpError } from '../../middleware/error.js'
import { requireAuth, requireAdmin } from '../../middleware/auth.js'
import { validate, schemas } from '../../middleware/validate.js'
import { saveMedia } from '../../models/Media.js'

const router = Router()

// Every admin route requires a valid admin session.
router.use(requireAuth, requireAdmin)

/* --------------------------------- uploads ------------------------------- */
// Audit 5.3 — accept only raster images (`image/jpeg|png|webp`) and cap size.
// Bytes are stored in MongoDB via `Media`, then served from `/api/v1/media/:id`
// so the API needs neither Cloudinary nor a writable disk.
const MAX_UPLOAD_BYTES = Math.round(3.5 * 1024 * 1024)
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// Files are held in memory so the buffer can go straight into Mongo.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 6 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(new HttpError(400, 'Only JPEG, PNG or WebP images are allowed.'))
    }
    return cb(null, true)
  },
})

// Turn multer's generic errors into clean 400s instead of opaque 500s.
const uploadImages = (req, res, next) =>
  upload.array('images', 6)(req, res, (err) => {
    if (!err) return next()
    if (err instanceof HttpError) return next(err)
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Each image must be 3.5 MB or smaller.'
        : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Upload at most 6 images.'
          : 'Upload failed.'
    return next(new HttpError(400, message))
  })

router.post(
  '/upload',
  uploadImages,
  asyncHandler(async (req, res) => {
    const files = req.files ?? []
    if (!files.length) throw new HttpError(400, 'No images uploaded.')

    // On Vercel the app sits behind a proxy, so `req.protocol` can read as http;
    // prefer the forwarded proto so media URLs are always https.
    const proto = req.headers['x-forwarded-proto']?.split(',')[0]?.trim() || req.protocol
    const base = `${proto}://${req.get('host')}`
    const urls = []
    for (const file of files) {
      const id = await saveMedia(file.mimetype, file.buffer)
      urls.push(`${base}/api/v1/media/${id}`)
    }
    return res.ok({ urls }, 201)
  }),
)

const ORDER_STATUSES = ['pending', 'confirmed', 'dispatched', 'delivered', 'returned']

/** Mirrors `computeStats` on the storefront. Revenue/units exclude returns. */
function computeStats(orders, clubMembers) {
  const valid = orders.filter((o) => o.status !== 'returned')
  const revenue = valid.reduce((s, o) => s + (o.total || 0), 0)
  const codOrders = orders.filter((o) => o.paymentMethod === 'cod').length
  const onlineOrders = orders.filter((o) => o.paymentMethod === 'online').length
  const unitsSold = valid.reduce(
    (s, o) => s + (o.items || []).reduce((n, i) => n + (i.qty || 0), 0),
    0,
  )

  const statusBreakdown = {}
  const collectionBreakdown = {}
  const productMap = new Map()
  const dayMap = new Map()

  valid.forEach((o) => {
    statusBreakdown[o.status] = (statusBreakdown[o.status] || 0) + 1
    const mix = o.collectionMix || o.vibeMix || {}
    Object.entries(mix).forEach(([line, qty]) => {
      collectionBreakdown[line] = (collectionBreakdown[line] || 0) + qty
    })
    ;(o.items || []).forEach((item) => {
      const entry = productMap.get(item.slug) || { name: item.name, units: 0, revenue: 0 }
      entry.units += item.qty || 0
      entry.revenue += (item.qty || 0) * (item.price || 0)
      productMap.set(item.slug, entry)
    })
    const day = new Date(o.createdAt).toISOString().slice(0, 10)
    const dayEntry = dayMap.get(day) || { revenue: 0, orders: 0 }
    dayEntry.revenue += o.total || 0
    dayEntry.orders += 1
    dayMap.set(day, dayEntry)
  })

  return {
    revenue,
    orders: orders.length,
    codOrders,
    onlineOrders,
    codShare: orders.length ? Math.round((codOrders / orders.length) * 100) : 0,
    avgOrderValue: valid.length ? Math.round(revenue / valid.length) : 0,
    unitsSold,
    clubMembers: clubMembers ?? 0,
    statusBreakdown,
    collectionBreakdown,
    topProducts: [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    daily: [...dayMap.entries()]
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14),
  }
}

/* --------------------------------- orders -------------------------------- */

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const status = req.query.status
    if (status && !ORDER_STATUSES.includes(status)) {
      throw new HttpError(400, `status must be one of: ${ORDER_STATUSES.join(', ')}`)
    }
    const orders = await data.listOrders(status ? { status } : {})
    res.ok(orders)
  }),
)

router.patch(
  '/orders/:id/status',
  validate(schemas.orderStatus),
  asyncHandler(async (req, res) => {
    const { status, trackingId } = req.validated.body
    const order = await data.updateOrderStatus(req.validated.params.id, status, trackingId)
    if (!order) throw new HttpError(404, 'Order not found')
    res.ok(order)
  }),
)

/* -------------------------------- products ------------------------------- */

/** URL-safe slug — never let a product save with an empty one. */
function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 120)
}

/**
 * Guarantees a clean, unique slug: derived from `slug` when present, else from
 * the product name, suffixed with `-2`, `-3`, … when already taken.
 */
async function resolveSlug(body, currentId) {
  const base = slugify(body.slug) || slugify(body.name) || 'piece'
  const products = await data.listProducts({})
  const taken = new Set(
    products.filter((p) => String(p._id) !== String(currentId)).map((p) => p.slug),
  )
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const products = await data.listProducts({})
    res.ok(products)
  }),
)

router.post(
  '/products',
  validate(schemas.product),
  asyncHandler(async (req, res) => {
    const body = req.validated.body
    // Keep the legacy `vibe` alias in sync with collectionLine.
    const doc = {
      ...body,
      slug: await resolveSlug(body),
      vibe: body.collectionLine === 'heritage' ? 'old-money' : 'gen-z',
      price: body.regularPrice,
    }
    const product = await data.createProduct(doc)
    res.ok(product, 201)
  }),
)

router.put(
  '/products/:id',
  validate(schemas.product),
  asyncHandler(async (req, res) => {
    const body = req.validated.body
    const doc = {
      ...body,
      slug: await resolveSlug(body, req.params.id),
      vibe: body.collectionLine === 'heritage' ? 'old-money' : 'gen-z',
      price: body.regularPrice,
    }
    const product = await data.updateProduct(req.params.id, doc)
    if (!product) throw new HttpError(404, 'Product not found')
    res.ok(product)
  }),
)

router.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const removed = await data.deleteProduct(req.params.id)
    if (!removed) throw new HttpError(404, 'Product not found')
    res.ok({ _id: String(req.params.id), deleted: true })
  }),
)

/* ------------------------------ site content ----------------------------- */

router.get(
  '/site-content',
  asyncHandler(async (_req, res) => {
    const content = await data.getSiteContent()
    res.set('Cache-Control', 'no-store')
    res.ok(content)
  }),
)

router.put(
  '/site-content',
  validate(schemas.siteContent),
  asyncHandler(async (req, res) => {
    const content = await data.setSiteContent(req.validated.body)
    res.set('Cache-Control', 'no-store')
    res.ok(content)
  }),
)

/* --------------------------------- coupons ------------------------------- */

router.get(
  '/coupons',
  asyncHandler(async (_req, res) => {
    const coupons = await data.listCoupons?.()
    // Fall back to the catalogue coupon set when the data layer does not
    // expose a list method (memory backend).
    const list = Array.isArray(coupons) && coupons.length ? coupons : catalogCoupons()
    res.ok(list)
  }),
)

/* --------------------------------- stats --------------------------------- */

router.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const [orders, clubMembers] = await Promise.all([
      data.listOrders({}),
      data.countMembers().catch(() => 0),
    ])
    res.ok(computeStats(orders, clubMembers))
  }),
)

/* ------------------------------- customers ------------------------------- */

/** Last 10 digits of a phone number, for order↔account matching. */
function phoneKey(value) {
  return String(value || '').replace(/\D/g, '').slice(-10)
}

router.get(
  '/customers',
  asyncHandler(async (_req, res) => {
    const [users, orders] = await Promise.all([data.listUsers(), data.listOrders({})])

    const customers = users
      .filter((user) => user.role !== 'admin')
      .map((user) => {
        const key = phoneKey(user.phone)
        const mine = orders.filter(
          (order) =>
            (order.userId && String(order.userId) === String(user._id)) ||
            (key && phoneKey(order.customer?.phone) === key),
        )
        const totalSpent = mine
          .filter((order) => order.status !== 'returned')
          .reduce((sum, order) => sum + (order.total || 0), 0)

        return {
          _id: String(user._id),
          name: user.name,
          email: user.email,
          phone: user.phone,
          isMember: Boolean(user.isMember),
          createdAt: user.createdAt,
          lastLoginAt: user.lastLoginAt || null,
          ordersCount: mine.length,
          totalSpent,
          recentOrders: mine.slice(0, 5).map((order) => ({
            orderNumber: order.orderNumber,
            status: order.status,
            total: order.total || 0,
            items: (order.items || []).reduce((n, item) => n + (item.qty || 0), 0),
            createdAt: order.createdAt,
          })),
        }
      })

    res.ok(customers)
  }),
)

export default router

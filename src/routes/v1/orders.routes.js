import { Router } from 'express'
import { data } from '../../data/index.js'
import { asyncHandler, HttpError } from '../../middleware/error.js'
import { loadUser } from '../../middleware/auth.js'
import { validate, schemas } from '../../middleware/validate.js'
import {
  computeTotals,
  couponDiscount,
  MEMBERSHIP_FEE,
  priceFor,
  shippingFor,
} from '../../utils/totals.js'
import { generateOrderNumber, isValidPakistaniPhone } from '../../utils/orderNumber.js'

const router = Router()
const PAYMENT_METHODS = ['cod', 'online']

// Populate req.user from cookie/bearer when present (guests still allowed).
router.use(loadUser)

router.post(
  '/',
  validate(schemas.createOrder),
  asyncHandler(async (req, res) => {
    const { customer, items, paymentMethod, couponCode, addMembershipToOrder } = req.validated.body

    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      throw new HttpError(400, 'Choose a valid payment method')
    }

    // Membership privilege: logged-in member OR 1-click membership add-on.
    const isMember = Boolean(req.user?.isMember) || Boolean(addMembershipToOrder)

    // Rebuild every line from the catalogue — never trust client prices.
    const rebuilt = []
    const collectionMix = {}
    let subtotal = 0

    for (const item of items) {
      const product =
        (item.productId ? await data.getProductById(item.productId) : null) ||
        (item.slug ? await data.getProductBySlug(item.slug) : null)

      if (!product) {
        throw new HttpError(400, `Product not found: ${item.slug || item.productId || 'unknown'}`)
      }

      // Verify stock per size.
      const sizeRow = product.sizes.find((s) => s.size === item.size)
      if (!sizeRow || sizeRow.stock < item.qty) {
        throw new HttpError(
          400,
          `${product.name} in size ${item.size} is out of stock for the requested quantity.`,
        )
      }

      const qty = Math.max(1, Math.floor(Number(item.qty) || 1))
      const unitPrice = priceFor(product, isMember)
      const linePrice = unitPrice * qty
      subtotal += linePrice

      rebuilt.push({
        productId: String(product._id),
        slug: product.slug,
        name: product.name,
        size: item.size,
        qty,
        price: unitPrice,
        regularPrice: product.regularPrice,
        memberPrice: product.memberPrice,
        image: (product.images && product.images[0]) || item.image || '',
      })
      const line = product.collectionLine || product.vibe || 'contemporary'
      collectionMix[line] = (collectionMix[line] || 0) + qty
    }

    // Coupon — silently ignored when unknown/ineligible.
    let appliedCoupon = null
    if (couponCode) {
      const coupon = await data.getCoupon(couponCode)
      if (coupon && coupon.active !== false && subtotal >= coupon.minSubtotal) {
        appliedCoupon = coupon
      }
    }

    const couponDiscountAmount = couponDiscount(appliedCoupon, subtotal)
    const shipping = shippingFor(subtotal)
    const onlineDiscount = paymentMethod === 'online' && subtotal > 0 ? 150 : 0
    const membershipFee = addMembershipToOrder && !req.user?.isMember ? MEMBERSHIP_FEE : 0
    const discount = couponDiscountAmount
    const total = Math.max(0, subtotal + shipping + membershipFee - discount - onlineDiscount)

    let orderNumber = generateOrderNumber()
    let guard = 0
    while ((await data.orderNumberExists(orderNumber)) && guard < 10) {
      orderNumber = generateOrderNumber()
      guard += 1
    }

    const now = new Date().toISOString()
    const created = await data.createOrder({
      orderNumber,
      customer: {
        fullName: String(customer.fullName).trim(),
        phone: String(customer.phone).trim(),
        city: String(customer.city).trim(),
        address: String(customer.address).trim(),
        notes: customer.notes ? String(customer.notes).trim() : undefined,
      },
      userId: req.user?.sub,
      items: rebuilt,
      collectionMix,
      vibeMix: collectionMix,
      paymentMethod,
      couponCode: appliedCoupon ? appliedCoupon.code : undefined,
      subtotal,
      membershipFee,
      shipping,
      discount,
      onlineDiscount,
      total,
      usedMemberPricing: isMember,
      status: 'pending',
      trackingId: undefined,
      timeline: [{ status: 'pending', at: now, note: 'Order placed' }],
      createdAt: now,
    })

    // Atomic stock decrement.
    await data.decrementStock(
      rebuilt.map((l) => ({ productId: l.productId, size: l.size, qty: l.qty })),
    )

    // Activate membership on the user account when they paid for it.
    if (addMembershipToOrder && req.user?.sub) {
      await data.setUserMembership(req.user.sub, true)
    }

    res.ok(created, 201)
  }),
)

router.get(
  '/track',
  validate(schemas.trackOrder),
  asyncHandler(async (req, res) => {
    const { orderNumber, phone } = req.validated.query
    const order = await data.findOrder(String(orderNumber), String(phone))
    if (!order) {
      throw new HttpError(
        404,
        "We couldn't find an order with those details. Double-check your order number and phone.",
      )
    }
    res.ok(order)
  }),
)

export default router

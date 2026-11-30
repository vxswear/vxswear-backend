/**
 * Order math — a single source of truth mirrored from the storefront so the
 * server and client always agree on shipping, discounts and totals.
 */

export const SHIPPING = {
  freeAbove: 5000,
  flat: 250,
  onlinePrepaidDiscount: 150,
}

/** VXSWEAR Club lifetime membership — flat Rs. 300, unlocks member pricing. */
export const MEMBERSHIP_FEE = 300

export function shippingFor(subtotal) {
  if (subtotal <= 0) return 0
  return subtotal >= SHIPPING.freeAbove ? 0 : SHIPPING.flat
}

export function couponDiscount(coupon, subtotal) {
  if (!coupon) return 0
  if (coupon.type === 'percent') return Math.round((subtotal * coupon.value) / 100)
  return Math.min(coupon.value, subtotal)
}

/**
 * Price charged for a single product depending on membership.
 * `isMember` includes the `addMembershipToOrder` flag (same privilege).
 */
export function priceFor(product, isMember) {
  if (!product) return 0
  const member = Boolean(isMember) && typeof product.memberPrice === 'number'
  return member ? product.memberPrice : product.regularPrice ?? product.price ?? 0
}

export function computeTotals({ subtotal, coupon, paymentMethod = 'cod' }) {
  const shipping = shippingFor(subtotal)
  const discount = couponDiscount(coupon, subtotal)
  const onlineDiscount =
    paymentMethod === 'online' && subtotal > 0 ? SHIPPING.onlinePrepaidDiscount : 0
  const total = Math.max(0, subtotal + shipping - discount - onlineDiscount)
  return { subtotal, shipping, discount, onlineDiscount, total }
}

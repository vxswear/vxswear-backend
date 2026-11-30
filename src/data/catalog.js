import { computeTotals } from '../utils/totals.js'

/**
 * Canonical VXSWEAR catalog — copied 1:1 from `client/lib/catalog.ts`
 * so the API, the seed and the storefront offline fallback never diverge.
 */
export const CATALOG_UPDATED = '2026-11-22'

export function unsplash(id, w = 1400) {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`
}

/**
 * Seeded products are intentionally empty — the store starts with 0 products
 * and the catalogue is uploaded from /admin.
 */
export const VXS_PRODUCTS = []

export const VXS_COUPONS = [
  {
    code: 'VXS10',
    type: 'percent',
    value: 10,
    minSubtotal: 0,
    label: '10% off your first order',
    active: true,
  },
  {
    code: 'WELCOME500',
    type: 'flat',
    value: 500,
    minSubtotal: 6000,
    label: 'Rs. 500 off orders above Rs. 6,000',
    active: true,
  },
  {
    code: 'FREESHIP',
    type: 'flat',
    value: 250,
    minSubtotal: 0,
    label: 'Free delivery on any order',
    active: true,
  },
]

/** Deep copy of the catalog so callers can mutate freely. */
export function catalogProducts() {
  return JSON.parse(JSON.stringify(VXS_PRODUCTS))
}

export function catalogCoupons() {
  return JSON.parse(JSON.stringify(VXS_COUPONS))
}

/* --------------------------- storefront copy --------------------------- */

/**
 * Every non-product string on the storefront. `/admin` → Site Content can
 * override any field; anything left untouched keeps the value here so the
 * storefront never renders blank.
 */
export const DEFAULT_SITE_CONTENT = {
  header: {
    announcement: '',
    wordmark: 'VXSWEAR',
    subtitle: '',
  },
  hero: {
    eyebrow: 'VXSWEAR — Quiet Luxury, Est. Karachi',
    headline: 'Timeless Form,\nModern Craft.',
    subtitle:
      'Two curated lines, one house — Heritage tailoring and Contemporary streetwear, bound by fabric weight and honest finishing.',
    ctaLabel: 'Explore the Collection',
    ctaHref: '/shop',
    image: '',
  },
  philosophy: {
    eyebrow: 'The House',
    heading: 'We make fewer things, better.',
    body:
      'VXSWEAR began with a simple refusal: that a wardrobe built for a 38° afternoon in Karachi should not have to choose between comfort and considered design. Every piece starts with the cloth — European flax, fine-gauge merino, loopback fleece — and is weighed before it is sketched.\n\nWe cut on the shoulder, finish by hand and keep the palette quiet. No logo shouting across the room, no trend that expires in a season. Just two lines, Heritage and Contemporary, held to the same standard and built to be worn for years.',
  },
  collections: {
    heritage: {
      title: 'Tailoring,\nSlowed Down',
      description:
        'Cut on the shoulder, finished by hand, and built for a city that runs at 38 degrees. Our Heritage line keeps the discipline of a tailored wardrobe and removes the ceremony: linen that breathes, knitwear that holds shape, trousers that actually drape.',
      image: '',
    },
    contemporary: {
      title: 'Streetwear,\nHeavyweight',
      description:
        'Everything starts at 240 GSM and goes up. Boxy shoulders, garment washes, puff prints that you can feel through a jacket. Made for people who photograph well in motion and refuse a fit that fades after one season.',
      image: '',
    },
  },
  lookbook: {
    eyebrow: 'The Lines — 2026',
    heading: 'Two wardrobes.\nOne label.',
    subtext: '',
    image: '',
  },
  club: {
    eyebrow: 'The VXSWEAR Club',
    heading: 'Membership, for life.',
    description:
      'A single payment of Rs. 300 unlocks member pricing on everything we make, for life. No renewal, no tiers, no fine print.',
    ctaLabel: 'Join the Club',
  },
  footer: {
    bio: 'VXSWEAR is a Pakistani luxury-streetwear house working in two lines — Heritage tailoring and Contemporary streetwear — cut from European flax, fine-gauge merino and heavyweight loopback fleece.',
    newsletterHeading: 'The collection, first.',
    newsletterText:
      'New arrivals, restock notices and private Club access. One letter per release — nothing else.',
    email: 'vxswear@gmail.com',
    whatsapp: '+92 308 2768726',
    // Online-only brand — this operations/address line stays editable in /admin.
    location: 'Online-Only Store — House No L39, Sector No 42, Korangi No 3, Karachi (Nationwide Delivery)',
    copyright: '© 2026 VXSWEAR. All rights reserved.',
  },
  // Admin-editable taxonomy — product dropdowns and /shop filters read these.
  // A product stores the slugified label (e.g. `Knit Polos` → `knit-polos`).
  collectionLines: ['Heritage', 'Contemporary'],
  categories: ['Shirts', 'Polos', 'Trousers', 'Tees', 'Hoodies', 'Cargos'],
}

/** Deep copy of the default storefront copy. */
export function defaultSiteContent() {
  return JSON.parse(JSON.stringify(DEFAULT_SITE_CONTENT))
}

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/**
 * Recursively overlay plain objects left-to-right. `undefined` keeps the
 * previous value, so an admin can never accidentally blank a section by
 * omitting a key; an explicit `''` still clears a single field.
 */
export function mergeSiteContent(...sources) {
  const out = {}
  for (const source of sources) {
    if (!isPlainObject(source)) continue
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined) continue
      if (isPlainObject(value)) {
        out[key] = mergeSiteContent(isPlainObject(out[key]) ? out[key] : {}, value)
      } else {
        out[key] = value
      }
    }
  }
  return out
}

/**
 * Four demo orders dated across the last 4 days, priced from the catalogue.
 * `_id` is intentionally omitted — each backend assigns its own.
 */
export function buildDemoOrders(products) {
  if (!Array.isArray(products) || products.length === 0) return []

  const pick = (slug) => products.find((p) => p.slug === slug)
  const mk = (i, slug, size, qty, status, paymentMethod, hoursAgo, trackingId) => {
    const product = pick(slug)
    const linePrice = product.regularPrice
    const subtotal = linePrice * qty
    const coupon = i === 1 ? VXS_COUPONS.find((c) => c.code === 'VXS10') : null
    const totals = computeTotals({ subtotal, coupon, paymentMethod })
    const at = new Date(Date.now() - hoursAgo * 3600_000).toISOString()
    return {
      orderNumber: `VXS-${48210 + i}`,
      customer: {
        fullName: ['Ayesha Khan', 'Bilal Ahmed', 'Zainab Raza', 'Hamza Sheikh'][i % 4],
        phone: `0300-1234${String(560 + i).slice(-3)}`,
        city: ['Karachi', 'Lahore', 'Islamabad', 'Multan'][i % 4],
        address: 'House 12-B, Street 4, Block C, DHA Phase 5',
      },
      items: [
        {
          productId: product._id,
          slug: product.slug,
          name: product.name,
          size,
          qty,
          price: linePrice,
          regularPrice: product.regularPrice,
          memberPrice: product.memberPrice,
          image: product.images[0],
        },
      ],
      vibeMix: { [product.vibe]: qty },
      collectionMix: { [product.collectionLine]: qty },
      paymentMethod,
      couponCode: coupon ? coupon.code : undefined,
      subtotal: totals.subtotal,
      membershipFee: 0,
      shipping: totals.shipping,
      discount: totals.discount + totals.prepaidDiscount,
      onlineDiscount: totals.prepaidDiscount,
      total: totals.total,
      usedMemberPricing: false,
      status,
      trackingId,
      timeline: [{ status, at, note: 'Order placed' }],
      createdAt: at,
    }
  }

  return [
    mk(1, 'heirloom-heavyweight-tee', 'M', 2, 'delivered', 'online', 96),
    mk(2, 'off-grid-puff-print-hoodie', 'L', 1, 'dispatched', 'cod', 52, 'TCS-8842193'),
    mk(3, 'riviera-linen-shirt', 'M', 1, 'confirmed', 'cod', 21),
    mk(4, 'storm-baggy-cargo', 'L', 1, 'pending', 'online', 3),
  ]
}

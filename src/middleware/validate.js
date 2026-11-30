import { z } from 'zod'
import { HttpError } from '../middleware/error.js'

/** Pakistani mobile: 03XX-XXXXXXX (dash optional), 11 digits starting 03. */
const pakPhone = z
  .string()
  .trim()
  .regex(/^03\d{2}-?\d{7}$/, 'Enter a valid Pakistani phone number (03XX-XXXXXXX)')

const sizeStock = z.object({
  size: z.enum(['S', 'M', 'L', 'XL']),
  stock: z.number().int().min(0),
})

/**
 * Curried zod validator. Pass a schema keyed by request location, returns
 * middleware that attaches the parsed result to `req.validated`.
 */
export function validate(schema) {
  return (req, _res, next) => {
    const input = {}
    if (schema.body) input.body = req.body
    if (schema.params) input.params = req.params
    if (schema.query) input.query = req.query

    const result = z.object(schema).safeParse(input)
    if (!result.success) {
      const first = result.error.issues[0]
      return next(new HttpError(400, first ? first.message : 'Invalid request'))
    }
    req.validated = result.data
    return next()
  }
}

export const schemas = {
  register: {
    body: z.object({
      name: z.string().trim().min(2, 'Name is required').max(80),
      email: z.string().trim().email('Enter a valid email'),
      phone: pakPhone.optional(),
      password: z.string().min(6, 'Password must be at least 6 characters').max(128),
    }),
  },
  login: {
    body: z.object({
      email: z.string().trim().email('Enter a valid email'),
      password: z.string().min(1, 'Password is required'),
    }),
  },
  createOrder: {
    body: z.object({
      customer: z.object({
        fullName: z.string().trim().min(2).max(120),
        phone: pakPhone,
        city: z.string().trim().min(2).max(80),
        address: z.string().trim().min(5).max(500),
        notes: z.string().max(300).optional(),
      }),
      items: z
        .array(
          z.object({
            productId: z.string().optional(),
            slug: z.string().min(1),
            size: z.enum(['S', 'M', 'L', 'XL']),
            qty: z.number().int().min(1).max(10),
          }),
        )
        .min(1, 'Your bag is empty'),
      paymentMethod: z.enum(['cod', 'online']),
      couponCode: z.string().trim().max(40).optional().or(z.null()),
      addMembershipToOrder: z.boolean().optional(),
    }),
  },
  trackOrder: {
    query: z.object({
      orderNumber: z.string().min(3),
      phone: pakPhone,
    }),
  },
  couponValidate: {
    body: z.object({
      code: z.string().trim().min(2).max(40),
      subtotal: z.number().min(0),
    }),
  },
  product: {
    body: z
      .object({
        name: z.string().trim().min(2).max(120),
        // Optional — the server auto-generates a unique slug when empty.
        slug: z.string().trim().max(120).optional(),
        tagline: z.string().trim().max(200).optional(),
        description: z.string().trim().max(4000).optional(),
        // Admin-editable — any custom line/category is accepted.
        collectionLine: z.string().trim().min(1).max(60),
        category: z.string().trim().min(1).max(60),
        regularPrice: z.number().positive(),
        memberPrice: z.number().min(0),
        fit: z.string().optional(),
        fitType: z.string().optional(),
        // Buyer-trust copy, e.g. `Model is 5'11" wearing Size L`.
        modelInfo: z.string().trim().max(200).optional(),
        fabric: z.string().optional(),
        fabricGsm: z.number().int().min(0).optional(),
        colorName: z.string().optional(),
        colorHex: z.string().optional(),
        sizes: z.array(sizeStock).min(1),
        images: z.array(z.string()).optional(),
        lifestyleImage: z.string().optional(),
        badges: z.array(z.string()).optional(),
        // Product SEO — slogan/tags persisted for <title>/<meta>/JSON-LD.
        tags: z.array(z.string()).optional(),
        seoKeywords: z.array(z.string()).optional(),
        featured: z.boolean().optional(),
      })
      .refine((d) => d.memberPrice <= d.regularPrice, {
        message: 'Club price cannot be higher than the regular price',
        path: ['memberPrice'],
      }),
  },
  siteContent: {
    body: z.object({
      header: z
        .object({
          announcement: z.string().max(200).optional(),
          wordmark: z.string().max(40).optional(),
          subtitle: z.string().max(120).optional(),
        })
        .optional(),
      hero: z
        .object({
          eyebrow: z.string().max(160).optional(),
          headline: z.string().max(240).optional(),
          subtitle: z.string().max(600).optional(),
          ctaLabel: z.string().max(60).optional(),
          ctaHref: z.string().max(200).optional(),
          image: z.string().max(600).optional(),
        })
        .optional(),
      philosophy: z
        .object({
          eyebrow: z.string().max(120).optional(),
          heading: z.string().max(200).optional(),
          body: z.string().max(2000).optional(),
        })
        .optional(),
      collections: z
        .object({
          heritage: z
            .object({
              title: z.string().max(120).optional(),
              description: z.string().max(600).optional(),
              image: z.string().max(600).optional(),
            })
            .optional(),
          contemporary: z
            .object({
              title: z.string().max(120).optional(),
              description: z.string().max(600).optional(),
              image: z.string().max(600).optional(),
            })
            .optional(),
        })
        .optional(),
      lookbook: z
        .object({
          eyebrow: z.string().max(120).optional(),
          heading: z.string().max(160).optional(),
          subtext: z.string().max(600).optional(),
          image: z.string().max(600).optional(),
        })
        .optional(),
      club: z
        .object({
          eyebrow: z.string().max(120).optional(),
          heading: z.string().max(160).optional(),
          description: z.string().max(800).optional(),
          ctaLabel: z.string().max(60).optional(),
        })
        .optional(),
      footer: z
        .object({
          bio: z.string().max(1200).optional(),
          newsletterHeading: z.string().max(160).optional(),
          newsletterText: z.string().max(600).optional(),
          email: z.string().max(160).optional(),
          whatsapp: z.string().max(40).optional(),
          // Editable operations/address line (online-only brand).
          location: z.string().max(240).optional(),
          copyright: z.string().max(200).optional(),
        })
        .optional(),
      // Admin-editable taxonomy — the option labels shown in /admin and /shop.
      collectionLines: z.array(z.string().trim().min(1).max(60)).max(60).optional(),
      categories: z.array(z.string().trim().min(1).max(60)).max(60).optional(),
    }),
  },
  orderStatus: {
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum(['pending', 'confirmed', 'dispatched', 'delivered', 'returned']),
      trackingId: z.string().trim().max(120).optional(),
    }),
  },
}

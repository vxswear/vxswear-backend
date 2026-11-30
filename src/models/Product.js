import mongoose from 'mongoose'

const transform = (_doc, ret) => {
  ret._id = String(ret._id)
  delete ret.__v
  return ret
}

const sizeSchema = new mongoose.Schema(
  {
    size: { type: String, enum: ['S', 'M', 'L', 'XL'], required: true },
    stock: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
)

const productSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    tagline: String,
    description: String,
    // Curated collection line — admin-editable, so this stays a free string
    // (the available options live in Site Content).
    collectionLine: {
      type: String,
      required: true,
      index: true,
    },
    // Legacy alias kept for older queries/components; mirrors collectionLine.
    vibe: { type: String, enum: ['old-money', 'gen-z'], index: true },
    // Admin-editable category — free string, options live in Site Content.
    category: {
      type: String,
      required: true,
    },
    // Dual pricing — memberPrice must always be <= regularPrice.
    regularPrice: { type: Number, required: true, min: 0 },
    memberPrice: { type: Number, required: true, min: 0 },
    compareAtPrice: Number,
    currency: { type: String, default: 'PKR' },
    images: [String],
    lifestyleImage: String,
    fit: String,
    fitType: String,
    // Buyer-trust sizing note, e.g. `Model is 5'11" wearing Size L`.
    modelInfo: String,
    fabric: String,
    fabricGsm: Number,
    colorName: String,
    colorHex: String,
    sizes: [sizeSchema],
    badges: [String],
    // Product SEO — `tags` drives storefront search facets, `seoKeywords`
    // feeds <meta name="keywords"> and JSON-LD on /product/[slug].
    tags: [String],
    seoKeywords: [String],
    featured: { type: Boolean, default: false },
    rating: { type: Number, default: 0 },
    reviewsCount: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: { transform, virtuals: true },
    toObject: { transform, virtuals: true },
  },
)

// Backward-compatible `price` getter — returns regularPrice so existing
// storefront code that reads `p.price` keeps working.
productSchema.virtual('price').get(function () {
  return this.regularPrice
})

export default mongoose.models.Product || mongoose.model('Product', productSchema)

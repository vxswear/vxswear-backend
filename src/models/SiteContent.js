import mongoose from 'mongoose'

const transform = (_doc, ret) => {
  ret._id = String(ret._id)
  delete ret.__v
  return ret
}

/**
 * A single editable document holding every non-product string on the
 * storefront. The shape is validated by Zod (`schemas.siteContent`) and merged
 * over `DEFAULT_SITE_CONTENT`, so the stored `content` blob can be partial.
 */
const siteContentSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'site', unique: true, index: true },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  {
    timestamps: true,
    toJSON: { transform, virtuals: true },
    toObject: { transform, virtuals: true },
  },
)

export default mongoose.models.SiteContent || mongoose.model('SiteContent', siteContentSchema)

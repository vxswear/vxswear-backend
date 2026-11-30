import mongoose from 'mongoose'

const transform = (_doc, ret) => {
  ret._id = String(ret._id)
  delete ret.__v
  return ret
}

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, index: true },
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true },
    minSubtotal: { type: Number, default: 0 },
    label: String,
    active: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: { transform },
    toObject: { transform },
  },
)

export default mongoose.models.Coupon || mongoose.model('Coupon', couponSchema)

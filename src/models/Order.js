import mongoose from 'mongoose'

const transform = (_doc, ret) => {
  ret._id = String(ret._id)
  delete ret.__v
  return ret
}

const STATUSES = ['pending', 'confirmed', 'dispatched', 'delivered', 'returned']

const orderItemSchema = new mongoose.Schema(
  {
    productId: String,
    slug: String,
    name: String,
    size: { type: String, enum: ['S', 'M', 'L', 'XL'] },
    qty: { type: Number, default: 1 },
    // Price actually charged for this line (member or regular, decided server-side).
    price: Number,
    regularPrice: Number,
    memberPrice: Number,
    image: String,
  },
  { _id: false },
)

const customerSchema = new mongoose.Schema(
  {
    fullName: String,
    phone: { type: String, index: true },
    city: String,
    address: String,
    notes: String,
  },
  { _id: false },
)

const timelineSchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES },
    at: Date,
    note: String,
  },
  { _id: false },
)

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    customer: customerSchema,
    userId: { type: String },
    items: [orderItemSchema],
    collectionMix: { type: mongoose.Schema.Types.Mixed, default: {} },
    paymentMethod: { type: String, enum: ['cod', 'online'], required: true },
    couponCode: String,
    subtotal: Number,
    membershipFee: { type: Number, default: 0 },
    shipping: Number,
    discount: Number,
    onlineDiscount: { type: Number, default: 0 },
    total: Number,
    usedMemberPricing: { type: Boolean, default: false },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    trackingId: String,
    timeline: [timelineSchema],
  },
  {
    timestamps: true,
    toJSON: { transform },
    toObject: { transform },
  },
)

export { STATUSES }

export default mongoose.models.Order || mongoose.model('Order', orderSchema)

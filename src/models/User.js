import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const transform = (_doc, ret) => {
  ret._id = String(ret._id)
  delete ret.__v
  delete ret.passwordHash
  return ret
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'VXSWEAR Customer' },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    phone: { type: String },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'customer'], default: 'customer' },
    // VXSWEAR Club membership — lifetime once purchased.
    isMember: { type: Boolean, default: false },
    membershipPurchasedAt: { type: Date },
    // Updated on every successful sign-in so /admin can show customer activity.
    lastLoginAt: { type: Date },
    address: {
      fullName: String,
      phone: String,
      city: String,
      address: String,
    },
  },
  {
    timestamps: true,
    toJSON: { transform },
    toObject: { transform },
  },
)

userSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(String(password), this.passwordHash)
}

export default mongoose.models.User || mongoose.model('User', userSchema)

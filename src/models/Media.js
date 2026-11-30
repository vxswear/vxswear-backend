import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { env } from '../config/env.js'

/**
 * Product imagery stored as binary in MongoDB and streamed back by
 * `GET /api/v1/media/:id`. This keeps the API portable — no Cloudinary account
 * and no writable disk are required on Render/Railway/Vercel.
 */
const mediaSchema = new mongoose.Schema(
  {
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
    size: { type: Number, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
)

const MediaModel = mongoose.models.Media || mongoose.model('Media', mediaSchema)

// Zero-setup fallback: with no Mongo URI (or before the connection is live) the
// API still accepts uploads and serves them for the life of the process.
const memory = new Map()

function useMemory() {
  return !env.MONGODB_URI || mongoose.connection.readyState !== 1
}

/** Persist a buffer and return its public id. */
export async function saveMedia(contentType, data) {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data)
  if (useMemory()) {
    const id = crypto.randomBytes(12).toString('hex')
    memory.set(id, { contentType, data: buffer, size: buffer.length, createdAt: new Date() })
    return id
  }
  const doc = await MediaModel.create({ contentType, data: buffer, size: buffer.length })
  return String(doc._id)
}

/** Read a stored image by id, or `null` when it does not exist. */
export async function getMedia(id) {
  const key = String(id || '')
  if (!key) return null
  if (useMemory()) {
    const found = memory.get(key)
    return found ? { ...found } : null
  }
  if (!mongoose.Types.ObjectId.isValid(key)) return null
  return MediaModel.findById(key).lean()
}

export default MediaModel

import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { env } from './env.js'
import User from '../models/User.js'

/**
 * Active persistence backend. `memory` until a Mongo connection is proven,
 * then `mongodb`. The rest of the app never talks to mongoose directly — it
 * goes through `src/data/index.js`, which delegates to the matching backend.
 */
let backend = 'memory'

export function getBackend() {
  return backend
}

export function isMemory() {
  return backend === 'memory'
}

/**
 * Idempotently ensure the admin account exists. A brand-new Atlas database is
 * empty, so without this the first `POST /auth/login` would 401. Runs once per
 * (memoised) connection and never overwrites an existing admin.
 */
async function ensureAdminUser() {
  const email = env.ADMIN_EMAIL
  const existing = await User.findOne({ email }).select('_id').lean()
  if (existing) return
  await User.create({
    name: 'VXSWEAR Admin',
    email,
    role: 'admin',
    passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 10),
  })
  console.log(`[db] seeded admin user ${email}`)
}

/**
 * Try to connect to MongoDB. Never throws: any failure (no URI, refused
 * connection, slow/unreachable host) simply falls back to the in-memory store.
 */
export async function connectDB() {
  if (!env.MONGODB_URI) {
    backend = 'memory'
    console.log('[db] MongoDB unavailable — serving in-memory seed data')
    return backend
  }

  try {
    mongoose.set('strictQuery', true)
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 2000,
      connectTimeoutMS: 2000,
      socketTimeoutMS: 20000,
    })
    backend = 'mongodb'
    console.log('[db] connected to mongodb')
    // Seed the admin on a fresh DB; a failure here must never block the API.
    await ensureAdminUser().catch((err) => console.log(`[db] admin seed skipped: ${err.message}`))
    return backend
  } catch (err) {
    backend = 'memory'
    console.log('[db] MongoDB unavailable — serving in-memory seed data')
    try {
      await mongoose.disconnect()
    } catch {
      /* ignore */
    }
    return backend
  }
}

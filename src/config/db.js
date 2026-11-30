import mongoose from 'mongoose'
import { env } from './env.js'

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

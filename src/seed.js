import { connectDB } from './config/db.js'
import { data } from './data/index.js'

/**
 * Reseed the active store. Works whether or not MongoDB is reachable — in
 * memory mode it simply resets the in-memory dataset.
 */
async function main() {
  const backend = await connectDB()
  const counts = await data.reset()

  const label = backend === 'mongodb' ? 'MongoDB' : 'in-memory'
  console.log(`[seed] ${label} store reseeded`, counts)
  if (backend !== 'mongodb') {
    console.log('[seed] MongoDB unavailable — the in-memory demo dataset was rebuilt instead.')
  }
  process.exit(0)
}

main().catch((err) => {
  console.error('[seed] failed:', err?.message || err)
  process.exit(1)
})

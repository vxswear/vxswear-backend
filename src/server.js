import express from 'express'
import compression from 'compression'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import mongoSanitize from 'express-mongo-sanitize'
import rateLimit from 'express-rate-limit'
import { env } from './config/env.js'
import { connectDB } from './config/db.js'
import v1Router from './routes/v1/index.js'
import { notFound, errorHandler } from './middleware/error.js'

// Serverless cold starts have no `listen()` to await first, so the (memoised)
// connection is what every request is gated on instead.
let dbPromise = null
function ensureDB() {
  if (!dbPromise) dbPromise = connectDB()
  return dbPromise
}

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  // Behind Vercel's proxy: trust the first hop so `req.protocol` reflects the
  // client-facing `https` (from x-forwarded-proto) instead of the internal http.
  app.set('trust proxy', 1)
  // Gzip/deflate every JSON payload above the default 1 kB threshold.
  app.use(compression())
  // Allow the storefront origin to embed media served by this API.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use(
    cors({
      // Allow the live storefront domains (and localhost in dev). Requests with
      // no Origin header (server-to-server, curl) are always permitted.
      origin(origin, callback) {
        if (!origin || env.CORS_ORIGINS.includes(origin)) return callback(null, true)
        return callback(null, false)
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())
  app.use(mongoSanitize())
  app.use(morgan('dev'))

  // Strict rate limit on the brute-forceable auth endpoints (10 req / 15 min).
  // GET /auth/me is a session read, not a credential check — limiting it made
  // every page load fail with 429, so it is exempt.
  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.method === 'GET',
    }),
  )

  // General API limit.
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  )

  // Uniform success envelope helper: `res.ok(payload)`.
  app.use((req, res, next) => {
    res.ok = (payload, status = 200) => res.status(status).json({ success: true, data: payload })
    next()
  })

  // Make sure the data layer is ready before any route reads/writes it.
  app.use((_req, _res, next) => {
    ensureDB().then(
      () => next(),
      () => next(),
    )
  })

  // Root liveness probe — the bare host should return 200, not 404.
  app.get('/', (_req, res) => {
    res.status(200).json({ success: true, service: 'VXSWEAR API', status: 'ok' })
  })

  app.use('/api/v1', v1Router)

  app.use(notFound)
  app.use(errorHandler)

  return app
}

const app = createApp()

// Vercel imports this module as a serverless handler — only bind a port when
// running as a long-lived process.
if (!process.env.VERCEL) {
  ensureDB().then(() => {
    app.listen(env.PORT, () => {
      console.log(`[api] VXSWEAR API listening on http://localhost:${env.PORT}/api/v1`)
    })
  })
}

export default app

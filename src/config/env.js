import dotenv from 'dotenv'

dotenv.config()

const NODE_ENV = process.env.NODE_ENV || 'development'

// Live storefront origins. Production trusts only these; local dev additionally
// allows the localhost storefront so `npm run dev` keeps working offline.
const LIVE_ORIGINS = ['https://vxswear.com', 'https://www.vxswear.com']
const DEFAULT_CORS_ORIGINS =
  NODE_ENV === 'production'
    ? LIVE_ORIGINS
    : ['http://localhost:3000', 'http://127.0.0.1:3000', ...LIVE_ORIGINS]

// An explicit comma-separated CORS_ORIGIN always wins over the defaults.
const CONFIGURED_CORS_ORIGINS = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

/**
 * Centralised, validated configuration. Everything has a safe default so the
 * API boots with zero environment setup.
 */
export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV,
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  JWT_SECRET: process.env.JWT_SECRET || 'vxswear-dev-secret-change-me',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || 'admin@vxswear.pk').trim().toLowerCase(),
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'vxs10981098',
  CORS_ORIGIN: process.env.CORS_ORIGIN || DEFAULT_CORS_ORIGINS[0],
  CORS_ORIGINS: CONFIGURED_CORS_ORIGINS.length ? CONFIGURED_CORS_ORIGINS : DEFAULT_CORS_ORIGINS,
}

export const isProduction = env.NODE_ENV === 'production'

// Never boot production on insecure defaults. Missing secrets fail fast rather
// than silently falling back to a well-known dev value.
if (isProduction) {
  const missing = ['JWT_SECRET', 'ADMIN_PASSWORD'].filter(
    (key) => !String(process.env[key] || '').trim(),
  )
  if (missing.length) {
    throw new Error(
      `Refusing to start in production without: ${missing.join(', ')}. Set these in the environment.`,
    )
  }
}

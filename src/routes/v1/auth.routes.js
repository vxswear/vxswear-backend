import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { data } from '../../data/index.js'
import { env } from '../../config/env.js'
import { isProduction } from '../../config/env.js'
import { asyncHandler, HttpError } from '../../middleware/error.js'
import { requireAuth } from '../../middleware/auth.js'
import { validate, schemas } from '../../middleware/validate.js'

const router = Router()

const COOKIE_NAME = 'vxs_session'

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  }
}

function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), email: user.email, role: user.role, name: user.name },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN },
  )
}

/**
 * Login — deliberately returns the same generic message for unknown email,
 * wrong password and missing fields, so the endpoint cannot be enumerated.
 */
router.post(
  '/login',
  validate(schemas.login),
  asyncHandler(async (req, res) => {
    const { email, password } = req.validated.body
    const user = await data.getUserByEmail(email)

    const valid = user ? await user.comparePassword(password) : false
    if (!valid) {
      throw new HttpError(401, 'Invalid email or password.')
    }

    const token = signToken(user)
    res.cookie(COOKIE_NAME, token, cookieOptions())

    // Activity tracking is best-effort — never block a valid sign-in on it.
    try {
      await data.markLogin(user._id)
    } catch {
      /* ignore */
    }

    return res.ok({
      token,
      user: {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isMember: Boolean(user.isMember),
        phone: user.phone,
      },
    })
  }),
)

/**
 * Register — generic failure on duplicate email to avoid leaking which
 * addresses already have accounts.
 */
router.post(
  '/register',
  validate(schemas.register),
  asyncHandler(async (req, res) => {
    const { name, email, phone, password } = req.validated.body

    const passwordHash = await bcrypt.hash(password, 12)
    const user = await data.createUser({ name, email, phone, passwordHash, role: 'customer' })

    if (!user) {
      throw new HttpError(400, 'Unable to complete registration. Please check your details.')
    }

    const token = signToken(user)
    res.cookie(COOKIE_NAME, token, cookieOptions())

    return res.ok({
      token,
      user: {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isMember: Boolean(user.isMember),
        phone: user.phone,
      },
    })
  }),
)

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' })
  return res.ok({ loggedOut: true })
})

/** Current session user — 401 when not authenticated. */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await data.getUserById(req.user.sub)
    if (!user) throw new HttpError(401, 'Session not found')
    return res.ok({
      _id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      isMember: Boolean(user.isMember),
      phone: user.phone,
      address: user.address,
    })
  }),
)

export default router

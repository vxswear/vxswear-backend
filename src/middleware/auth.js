import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

/**
 * Authentication gate. Accepts the session token from either:
 *  - the `Authorization: Bearer <token>` header (admin / mobile), or
 *  - the httpOnly `vxs_session` cookie (browser clients).
 * Attaches the decoded payload as `req.user`.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const [scheme, token] = header.split(' ')
  const bearer = scheme === 'Bearer' && token ? token : null
  const cookie = req.cookies?.vxs_session || null
  const tokenValue = bearer || cookie

  if (!tokenValue) {
    return res.status(401).json({ success: false, message: 'Authentication required' })
  }
  try {
    req.user = jwt.verify(tokenValue, env.JWT_SECRET)
    return next()
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired session' })
  }
}

/**
 * Optional authentication — sets `req.user` when a valid token is present
 * (cookie or bearer), but never blocks the request. Used by guest-checkout
 * endpoints that still want to honour member pricing for logged-in users.
 */
export function loadUser(req, _res, next) {
  const header = req.headers.authorization || ''
  const [scheme, token] = header.split(' ')
  const bearer = scheme === 'Bearer' && token ? token : null
  const cookie = req.cookies?.vxs_session || null
  const tokenValue = bearer || cookie

  if (tokenValue) {
    try {
      req.user = jwt.verify(tokenValue, env.JWT_SECRET)
    } catch {
      /* invalid/expired — treat as guest */
    }
  }
  return next()
}

/** Must run after `requireAuth`. */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required' })
  }
  return next()
}

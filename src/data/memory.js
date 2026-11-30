import bcrypt from 'bcryptjs'
import { env } from '../config/env.js'
import {
  catalogProducts,
  catalogCoupons,
  buildDemoOrders,
  defaultSiteContent,
  mergeSiteContent,
} from './catalog.js'
import { phoneTail } from '../utils/orderNumber.js'

/**
 * In-memory persistence. Same function surface as `./mongo.js` so the API
 * behaves identically whether or not MongoDB is reachable.
 */

let products = []
let coupons = []
let orders = []
let users = []
let siteContent = null

const clone = (value) => JSON.parse(JSON.stringify(value))

function ensureAdmin() {
  const email = env.ADMIN_EMAIL
  if (!users.some((u) => u.email === email)) {
    users.push({
      _id: 'admin',
      name: 'VXSWEAR Admin',
      email,
      role: 'admin',
      passwordHash: bcrypt.hashSync(env.ADMIN_PASSWORD, 10),
    })
  }
}

/** Reset everything back to the canonical seed data. */
export function reset() {
  products = catalogProducts()
  coupons = catalogCoupons()
  orders = buildDemoOrders(products).map((o, i) => ({ _id: `demo-${i + 1}`, ...o }))
  users = []
  ensureAdmin()
  return {
    products: products.length,
    coupons: coupons.length,
    orders: orders.length,
    users: users.length,
  }
}

/* ------------------------------ products ------------------------------ */

export async function listProducts(q = {}) {
  let out = clone(products)
  if (q.vibe && q.vibe !== 'all') out = out.filter((p) => p.vibe === q.vibe)
  if (q.collectionLine && q.collectionLine !== 'all')
    out = out.filter((p) => p.collectionLine === q.collectionLine)
  if (q.category && q.category !== 'all') out = out.filter((p) => p.category === q.category)
  if (q.size && q.size !== 'all') {
    out = out.filter((p) => p.sizes.some((s) => s.size === q.size && s.stock > 0))
  }
  if (typeof q.minPrice === 'number' && !Number.isNaN(q.minPrice)) {
    out = out.filter((p) => p.price >= q.minPrice)
  }
  if (typeof q.maxPrice === 'number' && !Number.isNaN(q.maxPrice)) {
    out = out.filter((p) => p.price <= q.maxPrice)
  }
  if (q.search) {
    const t = String(q.search).toLowerCase()
    out = out.filter(
      (p) =>
        p.name.toLowerCase().includes(t) ||
        (p.tagline || '').toLowerCase().includes(t) ||
        p.category.includes(t),
    )
  }
  if (q.featured) out = out.filter((p) => p.featured)
  switch (q.sort) {
    case 'price-asc':
      out.sort((a, b) => a.price - b.price)
      break
    case 'price-desc':
      out.sort((a, b) => b.price - a.price)
      break
    case 'rating':
      out.sort((a, b) => b.rating - a.rating)
      break
    default:
      out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  }
  if (q.limit && q.limit > 0) out = out.slice(0, q.limit)
  return out
}

export async function getProductBySlug(slug) {
  const found = products.find((p) => p.slug === slug)
  return found ? clone(found) : null
}

export async function getProductById(id) {
  const found = products.find((p) => String(p._id) === String(id))
  return found ? clone(found) : null
}

export async function createProduct(doc) {
  const clean = clone(doc)
  delete clean.__v
  if (!Array.isArray(clean.images)) clean.images = []
  if (!clean._id || String(clean._id).startsWith('new-')) {
    clean._id = clean.slug || `p-${Date.now()}`
  }
  const idx = products.findIndex((p) => String(p._id) === String(clean._id))
  if (idx >= 0) products[idx] = clean
  else products.unshift(clean)
  return clone(clean)
}

export async function updateProduct(id, doc) {
  const idx = products.findIndex((p) => String(p._id) === String(id))
  if (idx === -1) return null
  const clean = clone(doc)
  delete clean.__v
  clean._id = products[idx]._id
  products[idx] = { ...products[idx], ...clean }
  return clone(products[idx])
}

export async function deleteProduct(id) {
  const idx = products.findIndex((p) => String(p._id) === String(id))
  if (idx === -1) return null
  const [removed] = products.splice(idx, 1)
  return removed
}

export async function decrementStock(items) {
  for (const it of items || []) {
    const product = products.find((p) => String(p._id) === String(it.productId))
    if (!product) continue
    const size = product.sizes.find((s) => s.size === it.size)
    if (!size) continue
    size.stock = Math.max(0, size.stock - Math.abs(Number(it.qty) || 0))
  }
}

/* ------------------------------ coupons ------------------------------- */

export async function getCoupon(code) {
  const target = String(code || '').trim().toUpperCase()
  const found = coupons.find((c) => c.code.toUpperCase() === target)
  return found ? clone(found) : null
}

/* ------------------------------- orders ------------------------------- */

export async function listOrders(filter = {}) {
  let out = clone(orders)
  if (filter.status) out = out.filter((o) => o.status === filter.status)
  out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  return out
}

export async function getOrderById(id) {
  const found = orders.find((o) => String(o._id) === String(id))
  return found ? clone(found) : null
}

export async function orderNumberExists(orderNumber) {
  return orders.some((o) => o.orderNumber === orderNumber)
}

export async function createOrder(doc) {
  const clean = clone(doc)
  if (!clean._id) clean._id = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  orders.unshift(clean)
  return clone(clean)
}

export async function updateOrderStatus(id, status, trackingId) {
  const order = orders.find((o) => String(o._id) === String(id))
  if (!order) return null
  order.status = status
  if (trackingId) order.trackingId = trackingId
  order.timeline = order.timeline || []
  order.timeline.push({ status, at: new Date().toISOString(), note: 'Status updated' })
  return clone(order)
}

export async function findOrder(orderNumber, phone) {
  const target = String(orderNumber || '').trim().toLowerCase()
  const tail = phoneTail(phone, 10)
  const found = orders.find(
    (o) =>
      o.orderNumber.toLowerCase() === target && phoneTail(o.customer.phone, 10) === tail,
  )
  return found ? clone(found) : null
}

/* -------------------------------- users ------------------------------- */

export async function getUserByEmail(email) {
  ensureAdmin()
  const found = users.find((u) => u.email === String(email || '').trim().toLowerCase())
  if (!found) return null
  const user = clone(found)
  // Mirror the mongoose `comparePassword` instance method.
  user.comparePassword = (password) => bcrypt.compare(String(password), found.passwordHash)
  return user
}

export async function getUserById(id) {
  ensureAdmin()
  const found = users.find((u) => String(u._id) === String(id))
  if (!found) return null
  return clone(found)
}

export async function createUser({ name, email, phone, passwordHash, role = 'customer' }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  if (users.some((u) => u.email === cleanEmail)) return null
  const now = new Date().toISOString()
  const user = {
    _id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: String(name || 'VXSWEAR Customer').trim(),
    email: cleanEmail,
    phone: phone ? String(phone).trim() : undefined,
    passwordHash,
    role,
    isMember: false,
    createdAt: now,
    lastLoginAt: now,
  }
  users.push(user)
  return clone(user)
}

/** Records the latest successful sign-in for the admin Customers view. */
export async function markLogin(id) {
  const found = users.find((u) => String(u._id) === String(id))
  if (!found) return null
  found.lastLoginAt = new Date().toISOString()
  return clone(found)
}

export async function setUserMembership(id, isMember) {
  const found = users.find((u) => String(u._id) === String(id))
  if (!found) return null
  found.isMember = Boolean(isMember)
  if (isMember) found.membershipPurchasedAt = new Date().toISOString()
  return clone(found)
}

export async function countMembers() {
  return users.filter((u) => u.isMember).length
}

export async function listUsers() {
  return clone(users)
}

/* ---------------------------- site content ---------------------------- */

/** Editable storefront copy — merged over the canonical defaults. */
export async function getSiteContent() {
  return mergeSiteContent(defaultSiteContent(), siteContent)
}

/** Persist a partial overlay; untouched fields keep their current value. */
export async function setSiteContent(content) {
  siteContent = mergeSiteContent(siteContent, content)
  return getSiteContent()
}

/* Seed on first import so the API serves data the moment it boots. */
reset()

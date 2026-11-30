import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { env } from '../config/env.js'
import Product from '../models/Product.js'
import Order from '../models/Order.js'
import Coupon from '../models/Coupon.js'
import User from '../models/User.js'
import SiteContent from '../models/SiteContent.js'
import {
  catalogProducts,
  catalogCoupons,
  buildDemoOrders,
  defaultSiteContent,
  mergeSiteContent,
} from './catalog.js'
import { phoneTail } from '../utils/orderNumber.js'

/**
 * MongoDB-backed persistence. Same function surface as `./memory.js`.
 */

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function asDate(value) {
  const d = value ? new Date(value) : new Date()
  return Number.isNaN(d.getTime()) ? new Date() : d
}

function withDates(doc) {
  const out = { ...doc }
  delete out.__v
  delete out._id
  out.createdAt = asDate(doc.createdAt)
  out.updatedAt = asDate(doc.updatedAt || doc.createdAt)
  return out
}

/** Wipe every collection and re-insert the canonical seed data. */
export async function reset() {
  const products = catalogProducts()
  const coupons = catalogCoupons()
  const orders = buildDemoOrders(products)
  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10)

  await Promise.all([
    Product.deleteMany({}),
    Order.deleteMany({}),
    Coupon.deleteMany({}),
    User.deleteMany({}),
  ])

  // Raw inserts so the curated createdAt values survive untouched.
  await Product.collection.insertMany(products.map(withDates))
  await Coupon.collection.insertMany(coupons.map(withDates))
  await Order.collection.insertMany(
    orders.map((o) => {
      const doc = withDates(o)
      doc.timeline = (o.timeline || []).map((t) => ({ ...t, at: asDate(t.at) }))
      return doc
    }),
  )
  await User.collection.insertMany([
    {
      name: 'VXSWEAR Admin',
      email: env.ADMIN_EMAIL,
      role: 'admin',
      passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ])

  return {
    products: products.length,
    coupons: coupons.length,
    orders: orders.length,
    users: 1,
  }
}

/* ------------------------------ products ------------------------------ */

export async function listProducts(q = {}) {
  const filter = {}
  if (q.vibe && q.vibe !== 'all') filter.vibe = q.vibe
  if (q.collectionLine && q.collectionLine !== 'all') filter.collectionLine = q.collectionLine
  if (q.category && q.category !== 'all') filter.category = q.category
  if (q.size && q.size !== 'all') filter.sizes = { $elemMatch: { size: q.size, stock: { $gt: 0 } } }
  if ((q.minPrice != null && !Number.isNaN(q.minPrice)) || (q.maxPrice != null && !Number.isNaN(q.maxPrice))) {
    filter.price = {}
    if (q.minPrice != null && !Number.isNaN(q.minPrice)) filter.price.$gte = q.minPrice
    if (q.maxPrice != null && !Number.isNaN(q.maxPrice)) filter.price.$lte = q.maxPrice
  }
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i')
    filter.$or = [{ name: rx }, { tagline: rx }, { category: rx }]
  }
  if (q.featured) filter.featured = true

  let sort = { createdAt: -1 }
  if (q.sort === 'price-asc') sort = { price: 1 }
  else if (q.sort === 'price-desc') sort = { price: -1 }
  else if (q.sort === 'rating') sort = { rating: -1 }

  let query = Product.find(filter).sort(sort)
  if (q.limit && q.limit > 0) query = query.limit(q.limit)
  return query.exec()
}

export async function getProductBySlug(slug) {
  return Product.findOne({ slug })
}

export async function getProductById(id) {
  if (!id) return null
  return Product.findById(String(id))
}

export async function createProduct(doc) {
  const clean = { ...doc }
  delete clean.__v
  if (!Array.isArray(clean.images)) clean.images = []
  if (!clean._id || String(clean._id).startsWith('new-')) {
    clean._id = clean.slug || `p-${Date.now()}`
  }
  return Product.create(clean)
}

export async function updateProduct(id, doc) {
  const clean = { ...doc }
  delete clean._id
  delete clean.__v
  return Product.findByIdAndUpdate(String(id), clean, { new: true })
}

export async function deleteProduct(id) {
  return Product.findByIdAndDelete(String(id))
}

export async function decrementStock(items) {
  for (const it of items || []) {
    const qty = Math.abs(Number(it.qty) || 0)
    if (!qty) continue
    await Product.updateOne(
      { _id: String(it.productId), 'sizes.size': it.size },
      { $inc: { 'sizes.$.stock': -qty } },
    )
  }
}

/* ------------------------------ coupons ------------------------------- */

export async function getCoupon(code) {
  return Coupon.findOne({ code: String(code || '').trim().toUpperCase() })
}

/* ------------------------------- orders ------------------------------- */

export async function listOrders(filter = {}) {
  const query = filter.status ? { status: filter.status } : {}
  return Order.find(query).sort({ createdAt: -1 })
}

export async function getOrderById(id) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    return id ? Order.findOne({ _id: String(id) }).catch(() => null) : null
  }
  return Order.findById(String(id))
}

export async function orderNumberExists(orderNumber) {
  const found = await Order.exists({ orderNumber })
  return Boolean(found)
}

export async function createOrder(doc) {
  return Order.create({ ...doc })
}

export async function updateOrderStatus(id, status, trackingId) {
  const order = await getOrderById(id)
  if (!order) return null
  order.status = status
  if (trackingId) order.trackingId = trackingId
  order.timeline.push({ status, at: new Date(), note: 'Status updated' })
  await order.save()
  return order
}

export async function findOrder(orderNumber, phone) {
  const rx = new RegExp(`^${escapeRegex(String(orderNumber || '').trim())}$`, 'i')
  const order = await Order.findOne({ orderNumber: rx })
  if (!order) return null
  return phoneTail(order.customer?.phone, 10) === phoneTail(phone, 10) ? order : null
}

/* -------------------------------- users ------------------------------- */

export async function getUserByEmail(email) {
  // `passwordHash` is `select: false` on the schema — opt it back in so
  // `comparePassword()` works during login.
  return User.findOne({ email: String(email || '').trim().toLowerCase() }).select('+passwordHash')
}

export async function getUserById(id) {
  if (!id) return null
  return User.findById(String(id))
}

export async function createUser({ name, email, phone, passwordHash, role = 'customer' }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const exists = await User.exists({ email: cleanEmail })
  if (exists) return null
  return User.create({
    name,
    email: cleanEmail,
    phone,
    passwordHash,
    role,
    lastLoginAt: new Date(),
  })
}

/** Records the latest successful sign-in for the admin Customers view. */
export async function markLogin(id) {
  if (!id) return null
  return User.findByIdAndUpdate(String(id), { lastLoginAt: new Date() }, { new: true })
}

export async function setUserMembership(id, isMember) {
  return User.findByIdAndUpdate(
    String(id),
    { isMember: Boolean(isMember), membershipPurchasedAt: isMember ? new Date() : undefined },
    { new: true },
  )
}

export async function countMembers() {
  return User.countDocuments({ isMember: true })
}

export async function listUsers() {
  return User.find({})
}

/* ---------------------------- site content ---------------------------- */

/** Editable storefront copy — merged over the canonical defaults. */
export async function getSiteContent() {
  const doc = await SiteContent.findOne({ key: 'site' }).lean()
  return mergeSiteContent(defaultSiteContent(), doc?.content)
}

/** Persist a partial overlay; untouched fields keep their current value. */
export async function setSiteContent(content) {
  const current = await SiteContent.findOne({ key: 'site' }).lean()
  const next = mergeSiteContent(defaultSiteContent(), current?.content, content)
  await SiteContent.findOneAndUpdate(
    { key: 'site' },
    { $set: { content: next } },
    { upsert: true, new: true },
  )
  return next
}

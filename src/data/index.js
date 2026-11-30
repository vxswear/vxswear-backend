import * as memory from './memory.js'
import * as mongo from './mongo.js'
import { getBackend, isMemory } from '../config/db.js'

/**
 * Unified data layer. Both backends (`memory`, `mongo`) expose the exact same
 * functions; callers pick one transparently based on the active driver.
 */
const active = () => (isMemory() ? memory : mongo)

export const data = {
  get mode() {
    return getBackend()
  },

  reset: (...args) => active().reset(...args),

  listProducts: (...args) => active().listProducts(...args),
  getProductBySlug: (...args) => active().getProductBySlug(...args),
  getProductById: (...args) => active().getProductById(...args),
  createProduct: (...args) => active().createProduct(...args),
  updateProduct: (...args) => active().updateProduct(...args),
  deleteProduct: (...args) => active().deleteProduct(...args),
  decrementStock: (...args) => active().decrementStock(...args),

  getCoupon: (...args) => active().getCoupon(...args),

  listOrders: (...args) => active().listOrders(...args),
  getOrderById: (...args) => active().getOrderById(...args),
  createOrder: (...args) => active().createOrder(...args),
  updateOrderStatus: (...args) => active().updateOrderStatus(...args),
  findOrder: (...args) => active().findOrder(...args),
  orderNumberExists: (...args) => active().orderNumberExists(...args),

  getUserByEmail: (...args) => active().getUserByEmail(...args),
  getUserById: (...args) => active().getUserById(...args),
  createUser: (...args) => active().createUser(...args),
  markLogin: (...args) => active().markLogin(...args),
  setUserMembership: (...args) => active().setUserMembership(...args),
  countMembers: (...args) => active().countMembers(...args),
  listUsers: (...args) => active().listUsers(...args),

  getSiteContent: (...args) => active().getSiteContent(...args),
  setSiteContent: (...args) => active().setSiteContent(...args),
}

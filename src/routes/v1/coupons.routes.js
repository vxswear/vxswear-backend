import { Router } from 'express'
import { data } from '../../data/index.js'
import { asyncHandler, HttpError } from '../../middleware/error.js'
import { validate, schemas } from '../../middleware/validate.js'
import { couponDiscount } from '../../utils/totals.js'

const router = Router()

router.post(
  '/validate',
  validate(schemas.couponValidate),
  asyncHandler(async (req, res) => {
    const { code, subtotal } = req.validated.body
    const sub = Number(subtotal) || 0
    const coupon = await data.getCoupon(code)

    if (!coupon || coupon.active === false) {
      throw new HttpError(404, 'That code is not valid.')
    }

    if (sub < coupon.minSubtotal) {
      const gap = coupon.minSubtotal - sub
      return res.ok({
        coupon: null,
        discount: 0,
        message: `Add Rs. ${gap.toLocaleString('en-PK')} more to use ${coupon.code}`,
      })
    }

    const discount = couponDiscount(coupon, sub)
    return res.ok({
      coupon,
      discount,
      message: `${coupon.code} applied — ${coupon.label}.`,
    })
  }),
)

export default router

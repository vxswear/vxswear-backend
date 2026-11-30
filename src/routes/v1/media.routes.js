import { Router } from 'express'
import { asyncHandler, HttpError } from '../../middleware/error.js'
import { getMedia } from '../../models/Media.js'

const router = Router()

/**
 * Public, immutable image delivery. Helmet defaults CORP to `same-origin`,
 * which would block the storefront origin from embedding these bytes, so the
 * header is relaxed for this route only.
 */
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const media = await getMedia(req.params.id)
    if (!media) throw new HttpError(404, 'Image not found')

    // `.lean()` can hand back a BSON `Binary` instead of a Node Buffer; unwrap
    // it so `res.send` streams raw image bytes rather than JSON.
    const data = Buffer.isBuffer(media.data)
      ? media.data
      : Buffer.from(media.data?.buffer ?? media.data)

    res.set('Content-Type', media.contentType)
    res.set('Cross-Origin-Resource-Policy', 'cross-origin')
    res.set('Cache-Control', 'public, max-age=31536000, immutable')
    res.set('Content-Length', String(media.size ?? data.length))
    return res.send(data)
  }),
)

export default router

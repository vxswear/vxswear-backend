/** Error carrying an HTTP status code, caught by the central error handler. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Wrap async route handlers so rejected promises reach the error handler. */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next)

export function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  })
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status =
    Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500

  if (status >= 500) {
    console.error('[error]', err?.stack || err)
  }

  // Never leak stack traces or internal details to the client.
  res.status(status).json({
    success: false,
    message: status >= 500 ? 'Internal server error' : err?.message || 'Request failed',
  })
}

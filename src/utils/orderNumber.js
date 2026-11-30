/** Human-readable order reference, e.g. `VXS-48213`. */
export function generateOrderNumber() {
  const n = Math.floor(10000 + Math.random() * 90000)
  return `VXS-${n}`
}

/** Pakistani mobile: 03XXXXXXXXX (11 digits) or +923XXXXXXXXX (12 with 92). */
export function isValidPakistaniPhone(input) {
  const digits = String(input || '').replace(/\D/g, '')
  if (digits.startsWith('92') && digits.length === 12) return /^923\d{9}$/.test(digits)
  return /^03\d{9}$/.test(digits)
}

export function phoneTail(phone, len = 10) {
  return String(phone || '').replace(/\D/g, '').slice(-len)
}

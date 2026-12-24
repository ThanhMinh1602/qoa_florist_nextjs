// Nhãn QR kho: `qoa:p:<productId>:<colorId>` (colorId rỗng = SP không màu).
export const LABEL_PREFIX = 'qoa:p:'

export const encodeLabel = (productId, colorId = '') => `${LABEL_PREFIX}${productId}:${colorId || ''}`

/** → { productId, colorId } hoặc null nếu không phải nhãn QOA. */
export function parseLabel(text) {
  const raw = String(text || '').trim()
  if (!raw.toLowerCase().startsWith(LABEL_PREFIX)) return null
  const rest = raw.slice(LABEL_PREFIX.length)
  const i = rest.indexOf(':')
  const productId = (i < 0 ? rest : rest.slice(0, i)).trim()
  if (!productId) return null
  return { productId, colorId: i < 0 ? '' : rest.slice(i + 1).trim() }
}

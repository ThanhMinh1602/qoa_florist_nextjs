// Giá vốn đơn vị: giá vốn riêng của màu (>0) thắng giá vốn SP.
const norm = (v) => String(v || '').trim().toLowerCase()

export function unitCostFor(product, colorName = '') {
  if (!product) return 0
  const color = colorName ? (product.colors || []).find((c) => norm(c.name) === norm(colorName)) : null
  const own = Number(color?.costPrice)
  if (own > 0) return own
  return Math.max(0, Number(product.costPrice) || 0)
}

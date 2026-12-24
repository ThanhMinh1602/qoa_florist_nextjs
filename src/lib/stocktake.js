// Toán kiểm kho (thuần, không DB).
export const itemKey = (productId, colorId = '') => `${productId}||${colorId || ''}`

/** Cộng `n` vào dòng (productId, colorId); trả mảng mới. */
export function addCount(items = [], productId, colorId = '', n = 1) {
  const key = itemKey(productId, colorId)
  const next = items.map((item) => ({ ...item }))
  const row = next.find((item) => itemKey(item.productId, item.colorId) === key)
  if (row) row.counted = Math.max(0, (Number(row.counted) || 0) + n)
  else if (n > 0) next.push({ productId, colorId: colorId || '', counted: n })
  return next
}

/** Tồn hệ thống của (SP, màu) từ product lean. null nếu SP/màu không tồn tại. */
export function systemStock(product, colorId = '') {
  if (!product) return null
  if (!colorId) return (product.colors || []).length ? null : Number(product.stock) || 0
  const color = (product.colors || []).find((c) => String(c.id) === String(colorId))
  return color ? Number(color.stock) || 0 : null
}

/** Dòng đối chiếu: system / counted / diff (= counted - system). Dòng không tìm thấy SP có missing=true. */
export function stocktakeDiff(items = [], products = []) {
  const byId = new Map(products.map((p) => [p.id, p]))
  return items.map((item) => {
    const product = byId.get(item.productId)
    const system = systemStock(product, item.colorId)
    const counted = Math.max(0, Math.trunc(Number(item.counted) || 0))
    const color = product && item.colorId ? (product.colors || []).find((c) => String(c.id) === String(item.colorId)) : null
    return {
      productId: item.productId,
      colorId: item.colorId || '',
      productName: product?.name || '',
      colorName: color?.name || '',
      system,
      counted,
      diff: system == null ? 0 : counted - system,
      missing: system == null,
    }
  })
}

/** Gom dòng lệch theo SP → { productId, inc, arrayFilters } cho $inc nguyên tử (stock tổng = tổng các màu). */
export function buildApplyOps(diffRows = []) {
  const grouped = new Map()
  for (const row of diffRows) {
    if (row.missing || !row.diff) continue
    const list = grouped.get(row.productId) || []
    list.push(row)
    grouped.set(row.productId, list)
  }
  return [...grouped].map(([productId, rows]) => {
    const inc = {}
    const arrayFilters = []
    let total = 0
    rows.forEach((row, n) => {
      total += row.diff
      if (row.colorId) {
        inc[`colors.$[c${n}].stock`] = row.diff
        arrayFilters.push({ [`c${n}.id`]: row.colorId })
      }
    })
    inc.stock = total
    return { productId, inc, arrayFilters, rows }
  })
}

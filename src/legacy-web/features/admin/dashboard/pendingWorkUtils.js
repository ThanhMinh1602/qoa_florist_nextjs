/** Gom theo tên + màu (bỏ ghi chú) để hiện tóm tắt; hộp lên trước, rồi theo số lượng. */
export function summarizeProductsByTypeColor(products = []) {
  const map = new Map()
  for (const product of products) {
    const name = String(product.productName || 'Sản phẩm').trim() || 'Sản phẩm'
    const color = String(product.color || '').trim()
    const key = `${name}||${color}`
    const prev = map.get(key) || { productName: name, color, quantity: 0, isBox: false }
    prev.quantity += Math.max(0, Number(product.quantity) || 0)
    prev.isBox = prev.isBox || Boolean(product.isBox)
    map.set(key, prev)
  }
  return [...map.values()].sort(
    (left, right) => Number(right.isBox) - Number(left.isBox)
      || right.quantity - left.quantity
      || left.productName.localeCompare(right.productName, 'vi')
      || left.color.localeCompare(right.color, 'vi'),
  )
}

export function flattenPendingProducts(byDate = []) {
  return byDate.flatMap((day) => day.products || [])
}

import { nameKey } from './name-key.js'

export function addOnQuantity(item) {
  return Math.max(1, Math.trunc(Number(item?.quantity) || 1))
}

export function addOnLineTotal(item) {
  return Math.max(0, Number(item?.amount) || 0) * addOnQuantity(item)
}

export function normalizeAddOnItems(value) {
  if (!Array.isArray(value)) throw new Error('Danh sách yêu cầu thêm không hợp lệ.')
  const normalized = value.map((item) => {
    const name = String(item?.name || '').trim()
    const amount = Number(item?.amount)
    if (!name || !Number.isFinite(amount) || amount < 0) {
      throw new Error('Mỗi yêu cầu thêm cần tên và số tiền hợp lệ.')
    }
    const accessoryId = String(item?.accessoryId || '').trim()
    return {
      name,
      amount: Math.round(amount),
      quantity: addOnQuantity(item),
      ...(accessoryId ? { accessoryId } : {}),
    }
  })
  normalized.forEach((item, index) => {
    if (item.accessoryId) return
    if (normalized.some((other, otherIndex) => otherIndex !== index && nameKey(other.name) === nameKey(item.name))) {
      throw new Error(`Phụ kiện riêng “${item.name}” đã có trong đơn.`)
    }
  })
  return normalized
}

export function sumAddOnItems(items = []) {
  return (Array.isArray(items) ? items : []).reduce(
    (sum, item) => sum + addOnLineTotal(item),
    0,
  )
}

export function editableAddOnItems(order) {
  if (Array.isArray(order?.addOnItems) && order.addOnItems.length) {
    return order.addOnItems.map((item) => ({
      name: item.name || '',
      amount: item.amount || 0,
      quantity: addOnQuantity(item),
      ...(item.accessoryId ? { accessoryId: item.accessoryId } : {}),
    }))
  }
  const oldAmount = Number(order?.addOnAmount) || 0
  return oldAmount > 0 ? [{ name: 'Yêu cầu khác', amount: oldAmount, quantity: 1 }] : []
}

export function normalizeAddOnItems(value) {
  if (!Array.isArray(value)) throw new Error('Danh sách yêu cầu thêm không hợp lệ.')
  return value.map((item) => {
    const name = String(item?.name || '').trim()
    const amount = Number(item?.amount)
    if (!name || !Number.isFinite(amount) || amount < 0) {
      throw new Error('Mỗi yêu cầu thêm cần tên và số tiền hợp lệ.')
    }
    const accessoryId = String(item?.accessoryId || '').trim()
    return { name, amount: Math.round(amount), ...(accessoryId ? { accessoryId } : {}) }
  })
}

export function sumAddOnItems(items = []) {
  return (Array.isArray(items) ? items : []).reduce(
    (sum, item) => sum + Math.max(0, Number(item?.amount) || 0),
    0,
  )
}

export function editableAddOnItems(order) {
  if (Array.isArray(order?.addOnItems) && order.addOnItems.length) {
    return order.addOnItems.map((item) => ({
      name: item.name || '',
      amount: item.amount || 0,
      ...(item.accessoryId ? { accessoryId: item.accessoryId } : {}),
    }))
  }
  const oldAmount = Number(order?.addOnAmount) || 0
  return oldAmount > 0 ? [{ name: 'Yêu cầu khác', amount: oldAmount }] : []
}

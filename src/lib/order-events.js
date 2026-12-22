// Diff đơn trước/sau khi sửa → danh sách sự kiện nhật ký. Thuần, không DB.

const MONEY_FIELDS = [
  ['subtotal', 'Tổng đơn'],
  ['addOnAmount', 'Phụ kiện thêm'],
  ['deposit', 'Cọc + CK'],
  ['paidAmount', 'Đã thu'],
  ['shippingFee', 'Ship báo khách'],
  ['actualShippingFee', 'Ship thực tế'],
  ['incidentalAmount', 'Phát sinh'],
  ['codAmount', 'COD'],
]

const num = (value) => Number(value) || 0
const text = (value) => String(value ?? '').trim()

/** Chữ ký ngắn của danh sách SP để so sánh / hiển thị. */
export function summarizeItems(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const color = text(item.color)
      return `${text(item.productName) || 'SP'}${color ? ` (${color})` : ''} ×${Math.max(1, num(item.quantity) || 1)} @${num(item.unitPrice)}`
    })
    .join('; ')
}

/** @returns {{type: string, from: string, to: string, note: string}[]} */
export function diffOrderEvents(before = {}, after = {}) {
  const events = []
  const push = (type, from, to, note = '') => events.push({ type, from: String(from ?? ''), to: String(to ?? ''), note })

  if (text(before.status) !== text(after.status)) push('status', before.status, after.status)
  if (text(before.shippingStatus) !== text(after.shippingStatus)) push('shipping', before.shippingStatus, after.shippingStatus)
  if (text(before.shippingTrackingCode) !== text(after.shippingTrackingCode)) {
    push('shipping', before.shippingTrackingCode, after.shippingTrackingCode, 'Mã vận đơn')
  }
  if (text(before.paymentStatus) !== text(after.paymentStatus)) push('payment', before.paymentStatus, after.paymentStatus)
  for (const [field, label] of MONEY_FIELDS) {
    if (num(before[field]) !== num(after[field])) push('money', num(before[field]), num(after[field]), label)
  }
  const itemsBefore = summarizeItems(before.items)
  const itemsAfter = summarizeItems(after.items)
  if (itemsBefore !== itemsAfter) push('items', itemsBefore, itemsAfter)
  return events
}

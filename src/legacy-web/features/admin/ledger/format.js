import { vnParts } from '../../../../legacy-api/utils/vnDate.js'

export const LEDGER_HEADERS = [
  'STT', 'Ngày đặt', 'Ngày cần', 'Thời gian ship', 'Tên KH', 'SĐT', 'Địa chỉ', 'Sản phẩm', 'SL', 'Màu',
  'Tổng giá SP', 'Thêm theo y/c', 'Tổng đơn', 'Note', 'Cọc + CK (Ny nhận)', 'Ship báo khách', 'Ship thực tế',
  'Chênh ship', 'Phát sinh/đền bù (Ny chuyển)', 'Cọc ròng (Ny nhận)', 'COD', 'Thu về app (Hiếu nhận)',
  'Mã vận đơn', 'Trạng thái giao', 'Check cuối tháng',
]

const pad = (n) => String(n).padStart(2, '0')

/** dd/MM (hoặc dd/MM/yyyy). Chuỗi tự do ("Đầu t11") giữ nguyên. Date/ISO-có-giờ tính theo lịch VN. */
export function fmtDay(value, withYear = false) {
  if (!value) return ''
  let y, m, d
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    ;[y, m, d] = value.split('-').map(Number)
  } else if (typeof value !== 'string' || /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return String(value)
    ;({ y, m, d } = vnParts(date))
  } else {
    return value
  }
  return withYear ? `${pad(d)}/${pad(m)}/${y}` : `${pad(d)}/${pad(m)}`
}

/** Cột "Thời gian ship": ngày ship + ghi chú giờ/người ship (free text). */
export function shipTimeText(order, withYear = false) {
  // Slot cũ có thể là ngày ISO trùng ngày ship (bản import trước) → bỏ để không lặp.
  const slot = /^\d{4}-\d{2}-\d{2}/.test(String(order.deliveryTimeSlot || '')) ? '' : order.deliveryTimeSlot
  return [fmtDay(order.shipDate, withYear), slot].filter(Boolean).join(' · ')
}

/** Dòng sản phẩm của đơn (luôn >= 1 dòng). */
export function orderItems(order) {
  const items = (order.items || []).map((item) => ({
    name: item.productName || item.name || '—',
    qty: Math.max(1, Number(item.quantity) || 1),
    color: item.color || '',
  }))
  return items.length ? items : [{ name: '—', qty: 1, color: '' }]
}

const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')

export function matchesSearch(order, query) {
  const q = strip(query).trim()
  if (!q) return true
  return strip([order.customerName, order.customerPhone, order.shippingTrackingCode, order.invoiceCode].join(' ')).includes(q)
}

/** Message lỗi PATCH, kèm đơn trùng khi 409 trùng mã vận đơn. */
export function patchErrorMessage(error) {
  const dups = Array.isArray(error?.duplicates) ? error.duplicates : []
  const who = dups.map((d) => d.invoiceCode || d.customerName).filter(Boolean).join(', ')
  return `${error?.message || 'Lưu thất bại.'}${who ? ` (trùng với: ${who})` : ''}`
}

import { calcOrderMoney } from '../../../../utils/orderMoney'
import { getOrderDatePresetRange } from '../../../../utils/orderDatePresets'
import { formatViDate } from '../../../../utils/dateFormat'
import { toDateInputValue } from '../../../../utils/money'
import { SHIPPING_STATUS_LABELS } from '../../../../constants/customRequestDefaults'

/** Cột Kanban = nhóm trạng thái giao. `target` = giá trị gửi khi thả thẻ vào cột (null = hỏi chọn). */
export const KANBAN_COLUMNS = [
  { id: 'pending', label: 'Chưa giao', icon: 'inventory_2', statuses: ['pending'], target: 'pending' },
  { id: 'booking', label: 'Đang lên đơn', icon: 'edit_note', statuses: ['booking'], target: 'booking' },
  { id: 'booked', label: 'Đã lên đơn', icon: 'local_shipping', statuses: ['booked'], target: 'booked' },
  { id: 'shipping', label: 'Đang giao', icon: 'delivery_dining', statuses: ['shipping'], target: 'shipping' },
  { id: 'delivered', label: 'Đã giao', icon: 'task_alt', statuses: ['delivered'], target: 'delivered' },
  {
    id: 'issue',
    label: 'Lỗi / Hoàn',
    icon: 'report',
    statuses: ['delivery_failed', 'returned', 'redelivery', 'cancelled'],
    target: null,
  },
]

export const ISSUE_STATUS_CHOICES = KANBAN_COLUMNS.find((column) => column.id === 'issue').statuses.map((value) => ({
  value,
  label: SHIPPING_STATUS_LABELS[value],
}))

export function kanbanColumnOf(shippingStatus) {
  return KANBAN_COLUMNS.find((column) => column.statuses.includes(shippingStatus || 'pending')) || KANBAN_COLUMNS[0]
}

export function formatShipDate(value) {
  return formatViDate(value) || (value ? String(value) : '—')
}

const DONE_SHIPPING = ['delivered', 'cancelled', 'returned', 'delivery_failed']

/** Lọc phía trình duyệt (server chưa lọc được). Chạy trên các đơn đã tải. */
export const QUICK_FILTERS = {
  noTracking: {
    label: 'Thiếu mã vận đơn',
    test: (item) => !item.trackingCode && !DONE_SHIPPING.includes(item.shippingStatus) && item.status !== 'cancelled',
  },
  unchecked: {
    label: 'Chưa check cuối tháng',
    test: (item) => !item.monthEndChecked && item.shippingStatus === 'delivered',
  },
  codMismatch: {
    label: 'Lệch COD',
    test: (item) => isCodMismatch(item),
  },
}

/** COD khác số tự tính (đã sửa tay) hoặc đã thanh toán đủ mà COD còn thu. */
export function isCodMismatch(item) {
  if (item.status === 'cancelled') return false
  const auto = calcOrderMoney({
    productsTotal: item.productsTotal,
    addOnAmount: item.addOnAmount,
    deposit: item.deposit,
    shippingFee: item.shippingFee,
    incidentalAmount: item.raw?.incidentalAmount,
  }).autoCod
  if (Math.round(auto) !== Math.round(Number(item.codAmount) || 0)) return true
  return item.paymentStatus === 'paid' && Number(item.codAmount) > 0
}

/** View mặc định. `filters` được dựng lúc áp dụng để ngày luôn là hôm nay/ngày mai. */
export const BUILTIN_VIEWS = [
  { id: 'ship-today', label: 'Cần ship hôm nay', icon: 'today', build: (now) => ({ filters: { ...getOrderDatePresetRange('today', now), dateField: 'shipDate', shippingStatus: 'needs_delivery' } }) },
  { id: 'ship-tomorrow', label: 'Ship mai', icon: 'event', build: (now) => ({ filters: { ...getOrderDatePresetRange('tomorrow', now), dateField: 'shipDate', shippingStatus: 'needs_delivery' } }) },
  { id: 'no-tracking', label: 'Thiếu mã vận đơn', icon: 'qr_code_2', build: () => ({ filters: { shippingStatus: 'needs_delivery' }, qf: 'noTracking' }) },
  { id: 'unchecked', label: 'Chưa check', icon: 'fact_check', build: () => ({ filters: { shippingStatus: 'delivered' }, qf: 'unchecked' }) },
  { id: 'cod-mismatch', label: 'Lệch COD', icon: 'balance', build: () => ({ qf: 'codMismatch' }) },
  { id: 'possible-dup', label: 'Có thể trùng', icon: 'content_copy', build: () => ({ filters: { duplicates: true } }) },
]

// ── ngày (lịch VN, UTC-midnight để cộng trừ ngày không lệch múi giờ) ──
export function isoAddDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function currentWeekStart(now = new Date()) {
  return getOrderDatePresetRange('week', now).from
}

export function todayIso(now = new Date()) {
  return getOrderDatePresetRange('today', now).from
}

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
export function weekdayLabel(iso) {
  return WEEKDAY[new Date(`${iso}T00:00:00Z`).getUTCDay()]
}

export function dayMonth(iso) {
  const [, month, day] = String(iso).split('-')
  return `${day}/${month}`
}

/** Ngày ship của đơn dạng YYYY-MM-DD ('' nếu chưa có). */
export function shipIsoOf(item) {
  return toDateInputValue(item.raw?.shipDate || item.shipDate) || ''
}

export function dueTone(item) {
  if (['delivered', 'cancelled', 'returned'].includes(item.shippingStatus)) return 'neutral'
  const iso = toDateInputValue(item.raw?.shipDate || item.shipDate)
  if (!iso) return 'neutral'
  const today = todayIso()
  if (iso < today) return 'danger'
  if (iso === today) return 'warning'
  return 'neutral'
}

// ── saved views trong localStorage ──
const VIEWS_KEY = 'qoa.orders.savedViews'

export function readSavedViews() {
  try {
    const parsed = JSON.parse(localStorage.getItem(VIEWS_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.id && item.label) : []
  } catch {
    return []
  }
}

export function writeSavedViews(views) {
  try {
    localStorage.setItem(VIEWS_KEY, JSON.stringify(views))
  } catch {
    // Không lưu được thì chỉ mất bộ lọc đã lưu, không ảnh hưởng thao tác.
  }
}

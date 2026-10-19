import { formatViDate, toIsoDateInput } from './dateFormat.js'

const DAY_MS = 24 * 60 * 60 * 1000

function vietnamTodayIso(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type) => parts.find((entry) => entry.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

function utcDay(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/** Trạng thái kết thúc/sự cố được ưu tiên trước màu theo ngày giao. */
export function getOrderDeliveryTone(order, now = new Date()) {
  if (order.shippingStatus === 'delivered') return 'delivered'
  if (order.shippingStatus === 'returned') return 'returned'
  if (order.shippingStatus === 'cancelled' || order.status === 'cancelled') return 'cancelled'
  if (order.shippingStatus === 'delivery_failed') return 'failed'

  const dueDate = order.neededDate || order.shipDate
  const dueIso = toIsoDateInput(dueDate) || toIsoDateInput(formatViDate(dueDate))
  if (!dueIso) return 'default'

  const daysUntilDelivery = Math.round((utcDay(dueIso) - utcDay(vietnamTodayIso(now))) / DAY_MS)
  if (daysUntilDelivery < 0) return 'late'
  if (daysUntilDelivery <= 4) return 'soon'
  return 'default'
}

export const ORDER_DELIVERY_ROW_CLASS = {
  default: 'hover:bg-emerald-50/60',
  delivered: 'bg-emerald-50/80 hover:bg-emerald-100/80',
  returned: 'bg-slate-100/80 hover:bg-slate-200/80',
  cancelled: 'bg-zinc-100/80 hover:bg-zinc-200/80',
  failed: 'bg-rose-50/90 hover:bg-rose-100/90',
  late: 'bg-rose-50/90 hover:bg-rose-100/90',
  soon: 'bg-amber-50/90 hover:bg-amber-100/90',
}

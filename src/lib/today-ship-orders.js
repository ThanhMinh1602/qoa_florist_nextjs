import { suggestOrderShipDate, vietnamDateOnly } from './order-ship-date.js'

/** Đã giao / kết thúc — không còn trong «Đơn cần giao». */
const FINISHED_SHIPPING = new Set(['delivered', 'returned', 'delivery_failed', 'cancelled'])

function addDaysIso(iso, days) {
  if (!iso) return ''
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function resolveOrderShipDate(order) {
  return order.shipDate
    ? vietnamDateOnly(order.shipDate)
    : suggestOrderShipDate(order.orderDate || order.createdAt, order.deliveryDate)
}

function isStillNeedShip(order) {
  if (!order) return false
  if (order.status === 'cancelled') return false
  if (FINISHED_SHIPPING.has(order.shippingStatus)) return false
  return true
}

function sortByCreatedDesc(left, right) {
  return new Date(right.createdAt || 0) - new Date(left.createdAt || 0)
}

export function selectTodayShipOrders(orders, now = new Date()) {
  return buildShipQueue(orders, now).today
}

/**
 * Hàng đơn cần giao theo ngày ship.
 * Bỏ đơn đã giao / trả / hủy — không tính trễ (và không hiện hôm nay / mai).
 */
export function buildShipQueue(orders = [], now = new Date()) {
  const today = vietnamDateOnly(now)
  const tomorrow = addDaysIso(today, 1)
  const buckets = { today: [], tomorrow: [], late: [] }

  for (const order of orders) {
    if (!isStillNeedShip(order)) continue
    const shipDate = resolveOrderShipDate(order)
    if (!shipDate) continue
    if (shipDate === today) buckets.today.push(order)
    else if (shipDate === tomorrow) buckets.tomorrow.push(order)
    else if (shipDate < today) buckets.late.push(order)
  }

  buckets.today.sort(sortByCreatedDesc)
  buckets.tomorrow.sort(sortByCreatedDesc)
  buckets.late.sort((left, right) => {
    const leftDate = resolveOrderShipDate(left)
    const rightDate = resolveOrderShipDate(right)
    if (leftDate !== rightDate) return leftDate.localeCompare(rightDate)
    return sortByCreatedDesc(left, right)
  })

  return {
    today: buckets.today,
    tomorrow: buckets.tomorrow,
    late: buckets.late,
    counts: {
      today: buckets.today.length,
      tomorrow: buckets.tomorrow.length,
      late: buckets.late.length,
    },
    todayShipDate: today,
    tomorrowShipDate: tomorrow,
  }
}

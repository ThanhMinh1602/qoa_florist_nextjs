import { suggestOrderShipDate, vietnamDateOnly } from './order-ship-date.js'

const FINISHED_SHIPPING = new Set(['delivered', 'returned', 'delivery_failed', 'cancelled'])

export function selectTodayShipOrders(orders, now = new Date()) {
  const today = vietnamDateOnly(now)
  return orders
    .filter((order) => order.status !== 'cancelled' && !FINISHED_SHIPPING.has(order.shippingStatus))
    .filter((order) => (
      order.shipDate
        ? vietnamDateOnly(order.shipDate)
        : suggestOrderShipDate(order.orderDate || order.createdAt, order.deliveryDate)
    ) === today)
    .sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0))
}

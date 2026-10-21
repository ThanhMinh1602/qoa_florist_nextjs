import test from 'node:test'
import assert from 'node:assert/strict'
import { selectTodayShipOrders } from '../src/lib/today-ship-orders.js'

test('Dashboard lấy mọi đơn chưa giao trong hôm nay theo giờ Việt Nam', () => {
  const now = new Date('2026-10-20T18:00:00.000Z') // 21/10 tại Việt Nam
  const orders = [
    { id: 'ship-today', shipDate: new Date('2026-10-20T17:00:00.000Z'), shippingStatus: 'pending' },
    { id: 'ship-yesterday', shipDate: new Date('2026-10-19T17:00:00.000Z'), shippingStatus: 'pending' },
    { id: 'delivered', shipDate: new Date('2026-10-20T17:00:00.000Z'), shippingStatus: 'delivered' },
    { id: 'no-deadline', orderDate: '2026-10-19', shippingStatus: 'booked' },
    { id: 'deadline', deliveryDate: '26/10/2026', shippingStatus: 'shipping' },
    { id: 'cancelled', shipDate: new Date('2026-10-20T17:00:00.000Z'), status: 'cancelled' },
  ]
  assert.deepEqual(selectTodayShipOrders(orders, now).map((order) => order.id), [
    'ship-today', 'no-deadline', 'deadline',
  ])
})

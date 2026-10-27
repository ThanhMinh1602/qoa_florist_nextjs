import test from 'node:test'
import assert from 'node:assert/strict'
import { buildShipQueue, selectTodayShipOrders } from '../src/lib/today-ship-orders.js'

test('Đơn cần giao theo ngày ship, bỏ đã giao / hủy', () => {
  const now = new Date('2026-10-20T18:00:00.000Z') // 21/10 tại Việt Nam
  const orders = [
    { id: 'ship-today', shipDate: new Date('2026-10-20T17:00:00.000Z'), shippingStatus: 'pending' },
    { id: 'ship-yesterday', shipDate: new Date('2026-10-19T17:00:00.000Z'), shippingStatus: 'pending' },
    { id: 'delivered-today', shipDate: new Date('2026-10-20T17:00:00.000Z'), shippingStatus: 'delivered' },
    { id: 'cancelled-today', shipDate: new Date('2026-10-20T17:00:00.000Z'), status: 'cancelled' },
    { id: 'no-deadline', orderDate: '2026-10-19', shippingStatus: 'booked' },
    { id: 'deadline', deliveryDate: '26/10/2026', shippingStatus: 'shipping' },
  ]
  assert.deepEqual(selectTodayShipOrders(orders, now).map((order) => order.id), [
    'ship-today', 'no-deadline', 'deadline',
  ])
})

test('Hôm nay / ngày mai / trễ theo ngày ship — đã giao không tính trễ', () => {
  const now = new Date('2026-10-20T18:00:00.000Z') // 21/10 VN
  const queue = buildShipQueue([
    { id: 'today', shipDate: '2026-10-21', shippingStatus: 'pending', createdAt: '2026-10-21T01:00:00.000Z' },
    { id: 'tomorrow', shipDate: '2026-10-22', shippingStatus: 'booked', createdAt: '2026-10-21T02:00:00.000Z' },
    { id: 'late', shipDate: '2026-10-19', shippingStatus: 'pending', createdAt: '2026-10-18T01:00:00.000Z' },
    { id: 'late-delivered', shipDate: '2026-10-18', shippingStatus: 'delivered', createdAt: '2026-10-17T01:00:00.000Z' },
    { id: 'late-cancelled', shipDate: '2026-10-17', status: 'cancelled', shippingStatus: 'pending' },
    { id: 'future', shipDate: '2026-10-28', shippingStatus: 'pending' },
  ], now)

  assert.deepEqual(queue.counts, { today: 1, tomorrow: 1, late: 1 })
  assert.equal(queue.today[0].id, 'today')
  assert.equal(queue.tomorrow[0].id, 'tomorrow')
  assert.equal(queue.late[0].id, 'late')
})

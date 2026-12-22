import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAlerts, isLowStock, shouldAlertLowStock } from '../src/lib/alert-rules.js'
import { CustomerRequest } from '../src/legacy-api/models/CustomerRequest.js'
import { Notification } from '../src/legacy-api/models/Notification.js'
import { Product } from '../src/legacy-api/models/Product.js'
import { createSweepThrottle, runAlertSweep } from '../src/legacy-api/services/alertSweep.js'
import { vnDate } from '../src/legacy-api/utils/vnDate.js'

// 22/12/2026 10:00 VN
const now = new Date('2026-12-22T03:00:00Z')
const day = (d) => vnDate(2026, 12, d)
const order = (o) => ({ id: o.id, invoiceCode: `QOA${o.id}`, customerName: 'An', status: 'pending', shippingStatus: 'pending', shippingTrackingCode: '', ...o })

test('trễ ship: shipDate < hôm nay, pending/booking, trong 14 ngày', () => {
  const alerts = buildAlerts({
    now,
    orders: [
      order({ id: 'a', shipDate: day(21) }),
      order({ id: 'b', shipDate: day(21), shippingStatus: 'booking' }),
      order({ id: 'c', shipDate: day(21), shippingStatus: 'booked' }),
      order({ id: 'd', shipDate: day(21), status: 'cancelled' }),
      order({ id: 'e', shipDate: day(1) }), // quá 14 ngày
      order({ id: 'f', shipDate: null }),
    ],
  })
  assert.deepEqual(alerts.map((a) => [a.type, a.referenceId]), [['ship_late', 'a'], ['ship_late', 'b']])
})

test('chưa lên đơn hôm nay: shipDate hôm nay + chưa có mã vận đơn', () => {
  const alerts = buildAlerts({
    now,
    orders: [
      order({ id: 'a', shipDate: day(22) }),
      order({ id: 'b', shipDate: day(22), shippingTrackingCode: 'VT1' }),
      order({ id: 'c', shipDate: day(23) }),
    ],
  })
  assert.deepEqual(alerts.map((a) => [a.type, a.referenceId]), [['ship_no_tracking', 'a']])
})

test('tồn thấp: ≤ minStock hoặc âm; hết hàng không đặt ngưỡng thì không báo', () => {
  assert.equal(isLowStock({ stock: 2, minStock: 3 }), true)
  assert.equal(isLowStock({ stock: 5, minStock: 3 }), false)
  assert.equal(isLowStock({ stock: 0, minStock: 0 }), true)
  assert.equal(shouldAlertLowStock({ stock: 0, minStock: 0 }), false)
  assert.equal(shouldAlertLowStock({ stock: -1, minStock: 0 }), true)
  assert.equal(isLowStock({ stock: 99, minStock: 3, colors: [{ stock: 1 }, { stock: 1 }] }), true) // tổng màu
  const alerts = buildAlerts({
    now,
    products: [
      { id: 'p1', name: 'Hoa', stock: 2, minStock: 3, active: true },
      { id: 'p2', name: 'Nến', stock: -2, minStock: 0, active: true },
      { id: 'p3', name: 'Ẩn', stock: 0, minStock: 3, active: false },
    ],
  })
  // nhiều SP → 1 thông báo gộp
  assert.deepEqual(alerts.map((a) => [a.type, a.referenceId]), [['low_stock', 'summary']])
  assert.match(alerts[0].title, /2 sản phẩm cần nhập hàng/)
  assert.match(alerts[0].body, /1 âm kho, 1 sắp hết/)
})

test('runAlertSweep idempotent trong ngày: khóa (type, ref, ngày) chỉ tạo một lần', async () => {
  const seen = new Set()
  const filters = []
  const q = (rows) => () => ({ select: () => ({ lean: async () => rows }) })
  CustomerRequest.find = (filter) => { filters.push(filter); return q([order({ id: 'a', shipDate: day(21) })])() }
  Product.find = q([{ id: 'p1', name: 'Hoa', stock: 1, minStock: 3, active: true }])
  Notification.updateOne = async (filter) => {
    const fresh = !seen.has(filter.dedupeKey)
    seen.add(filter.dedupeKey)
    return { upsertedCount: fresh ? 1 : 0 }
  }
  assert.deepEqual(await runAlertSweep(now), { checked: 2, created: 2 })
  assert.deepEqual(await runAlertSweep(now), { checked: 2, created: 0 })
  assert.deepEqual([...seen].sort(), ['low_stock:p1:2026-12-22', 'ship_late:a:2026-12-22'])
  assert.deepEqual(await runAlertSweep(new Date('2026-12-23T03:00:00Z')), { checked: 2, created: 2 }) // ngày mới
  assert.equal(filters[0].deletedAt, null)
})

test('throttle: 1 lần / khoảng; lỗi không ném; không chạy chồng', async () => {
  let t = 1000
  let calls = 0
  const run = createSweepThrottle(async () => { calls += 1; if (calls === 2) throw new Error('boom'); return calls }, 600_000, () => t)
  assert.equal(await run(), 1)
  assert.equal(await run(), null)
  t += 599_999
  assert.equal(await run(), null)
  t += 2
  assert.equal(await run(), null) // lần 2 ném lỗi → bị nuốt
  assert.equal(calls, 2)
  t += 600_000
  assert.equal(await run(), 3)
})

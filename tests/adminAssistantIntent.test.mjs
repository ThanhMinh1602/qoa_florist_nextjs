import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyQuestion, parsePeriod } from '../src/legacy-api/utils/adminAssistantIntent.js'
import { buildDateRangeFilter } from '../src/legacy-api/utils/orderDateRange.js'
import { cashHref, orderHref } from '../src/legacy-api/utils/adminAssistantLinks.js'

const now = new Date('2026-10-19T03:00:00.000Z')

test('Vietnamese delivery question resolves to the ship-date list filter', () => {
  assert.deepEqual(classifyQuestion('Hôm nay có bao nhiêu đơn hàng cần giao?', now), {
    kind: 'orders',
    period: { from: '2026-10-19', to: '2026-10-19', label: 'hôm nay' },
    status: 'needs_delivery', productionStatus: '', payment: '', metric: 'count', dateField: 'shipDate',
  })
})

test('cashbook, stock and cancelled orders map to their own data scopes', () => {
  assert.equal(classifyQuestion('Sổ quỹ thu chi tháng này', now).kind, 'cashbook')
  assert.equal(classifyQuestion('Có bao nhiêu sản phẩm sắp hết hàng?', now).lowStock, true)
  assert.equal(classifyQuestion('Đơn bị hủy ngày mai', now).status, 'cancelled')
  assert.equal(classifyQuestion('Sản phẩm nào bán chạy?', now).topSelling, true)
  assert.equal(classifyQuestion('Đơn đang cắm hôm nay', now).productionStatus, 'arranging')
  assert.equal(classifyQuestion('Có thông báo chưa đọc không?', now).unreadOnly, true)
  assert.equal(classifyQuestion('Trong hệ thống có bao nhiêu đơn giao thất bại?', now).status, 'delivery_failed')
})

test('Vietnamese calendar ranges reject invalid dates and use Vietnam midnight', () => {
  assert.equal(parsePeriod('ngay 32/10', now), null)
  assert.deepEqual(parsePeriod('ngay 25/10', now), {
    from: '2026-10-25', to: '2026-10-25', label: '25/10/2026',
  })
  const filter = buildDateRangeFilter('shipDate', '2026-10-19', '2026-10-19')
  assert.equal(filter.$or[0].shipDate.$gte.toISOString(), '2026-10-18T17:00:00.000Z')
  assert.equal(filter.$or[1].$and[1].deliveryDate.$lte, '2026-10-19')
})

test('detail links preserve exactly the period and status used for the answer', () => {
  const delivery = classifyQuestion('Hôm nay có bao nhiêu đơn hàng cần giao?', now)
  const orderUrl = new URL(orderHref(delivery), 'https://qoa.example')
  assert.equal(orderUrl.pathname, '/admin/manage')
  assert.equal(orderUrl.searchParams.get('shippingStatus'), 'needs_delivery')
  assert.equal(orderUrl.searchParams.get('from'), '2026-10-19')
  assert.equal(orderUrl.searchParams.get('to'), '2026-10-19')
  assert.equal(orderUrl.searchParams.get('dateField'), null)

  const cash = classifyQuestion('Thu chi tháng này', now)
  const cashUrl = new URL(cashHref(cash, cash.period), 'https://qoa.example')
  assert.equal(cashUrl.pathname, '/admin/cashbook')
  assert.equal(cashUrl.searchParams.get('month'), '10')
  assert.equal(cashUrl.searchParams.get('year'), '2026')
})

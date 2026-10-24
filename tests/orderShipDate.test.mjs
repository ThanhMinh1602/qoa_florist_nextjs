import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestOrderShipDate } from '../src/lib/order-ship-date.js'
import { parseQuickOrderFill } from '../src/legacy-web/utils/quickOrderFill.js'
import { toDateInputValue } from '../src/legacy-web/utils/money.js'
import { deliveryTimeSlotOnSave } from '../src/legacy-web/utils/dateFormat.js'

test('không có ngày cần: ngày ship sau ngày đặt 2 ngày, kể cả qua tháng', () => {
  assert.equal(suggestOrderShipDate('2026-10-31', ''), '2026-11-02')
  assert.equal(suggestOrderShipDate(new Date('2026-10-20T17:00:00.000Z'), ''), '2026-10-23')
})

test('có ngày cần: ngày ship trước ngày cần 5 ngày, kể cả năm nhuận', () => {
  assert.equal(suggestOrderShipDate('2024-02-20', '2024-03-02'), '2024-02-26')
})

test('điền nhanh giữ ngày ship đã nhập rõ', () => {
  const result = parseQuickOrderFill('Tên: Minh\nNgày đặt: 20/10/2026\nNgày cần: 30/10/2026\nNgày ship: 28/10/2026', [], [], 2026)
  assert.deepEqual(result.errors, [])
  assert.equal(result.delivery.shipDate, '2026-10-28')
})

test('điền nhanh tính ngày ship nếu thiếu', () => {
  const result = parseQuickOrderFill('Tên: Minh\nNgày đặt: 20/10/2026\nNgày cần: 30/10/2026', [], [], 2026)
  assert.equal(result.delivery.shipDate, '2026-10-25')
})

test('ngày ship từ API giữ đúng ngày Việt Nam khi mở form sửa', () => {
  assert.equal(toDateInputValue('2026-10-24T17:00:00.000Z'), '2026-10-25')
  assert.equal(toDateInputValue('2026-10-25'), '2026-10-25')
})

test('lưu đơn giữ nguyên khung giờ ship nhập tay', () => {
  assert.equal(deliveryTimeSlotOnSave('14h–16h', '2026-10-25'), '14h–16h')
  assert.equal(deliveryTimeSlotOnSave('2026-10-24', '2026-10-25'), '2026-10-25')
})

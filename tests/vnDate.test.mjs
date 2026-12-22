import test from 'node:test'
import assert from 'node:assert/strict'
import { parseFlexibleDate } from '../src/legacy-api/utils/normalizeOrder.js'
import { buildDateRangeFilter } from '../src/legacy-api/utils/orderDateRange.js'
import { vnStartOfDay, vnStartOfMonth, vnIsoDate } from '../src/legacy-api/utils/vnDate.js'
import { getOrderDatePresetRange } from '../src/legacy-web/utils/orderDatePresets.js'

test('parseFlexibleDate: dd/mm/yyyy, d/m, ISO là ngày lịch VN', () => {
  assert.equal(parseFlexibleDate('25/12/2026').toISOString(), '2026-12-24T17:00:00.000Z')
  assert.equal(parseFlexibleDate('10/05/2026').toISOString(), '2026-05-09T17:00:00.000Z')
  assert.equal(parseFlexibleDate('2026-05-10').toISOString(), '2026-05-09T17:00:00.000Z')
  assert.equal(parseFlexibleDate('2026-05-10T09:00').toISOString(), '2026-05-09T17:00:00.000Z')
  assert.equal(parseFlexibleDate('2026-05-10T20:00:00Z').toISOString(), '2026-05-10T20:00:00.000Z')
  assert.equal(parseFlexibleDate('31/02/2026'), null)
  const y = vnIsoDate().slice(0, 4)
  assert.equal(vnIsoDate(parseFlexibleDate('3/7')), `${y}-07-03`)
})

test('mốc ngày/tháng VN', () => {
  const t = new Date('2026-12-31T20:00:00Z') // 01/01/2027 03:00 VN
  assert.equal(vnStartOfDay(t).toISOString(), '2026-12-31T17:00:00.000Z')
  assert.equal(vnStartOfMonth(t).toISOString(), '2026-12-31T17:00:00.000Z')
})

test('buildDateRangeFilter hỗ trợ cashbook field date', () => {
  const f = buildDateRangeFilter('date', '2026-05-01', '2026-05-31')
  assert.deepEqual(Object.keys(f), ['date'])
})

test('preset lọc đơn theo lịch VN', () => {
  const now = new Date('2026-12-31T20:00:00Z') // 01/01/2027 VN, Thứ Sáu
  assert.deepEqual(getOrderDatePresetRange('today', now), { from: '2027-01-01', to: '2027-01-01' })
  assert.deepEqual(getOrderDatePresetRange('week', now), { from: '2026-12-28', to: '2027-01-03' })
  assert.deepEqual(getOrderDatePresetRange('month', now), { from: '2027-01-01', to: '2027-01-31' })
})

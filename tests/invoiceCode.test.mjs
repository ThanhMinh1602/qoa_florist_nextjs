import assert from 'node:assert/strict'
import test from 'node:test'
import { invoiceCodePrefix } from '../src/legacy-api/utils/invoiceCode.js'

test('mã đơn dùng ngày đặt theo giờ Việt Nam và đủ bốn chữ số năm', () => {
  assert.equal(invoiceCodePrefix(new Date('2026-10-20T17:00:00.000Z')), '21102026-')
  assert.equal(invoiceCodePrefix(new Date('2026-02-01T03:00:00.000Z')), '01022026-')
  assert.equal(invoiceCodePrefix(new Date('2026-10-20T16:59:59.000Z')), '20102026-')
})

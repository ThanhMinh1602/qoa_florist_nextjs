import assert from 'node:assert/strict'
import test from 'node:test'
import { diffOrderEvents, summarizeItems } from '../src/lib/order-events.js'

const base = {
  status: 'pending', shippingStatus: 'pending', paymentStatus: 'unpaid', shippingTrackingCode: '',
  subtotal: 100000, deposit: 0, codAmount: 100000, items: [{ productName: 'Hoa', quantity: 1, unitPrice: 100000 }],
}

test('không đổi gì → không có sự kiện', () => {
  assert.deepEqual(diffOrderEvents(base, { ...base }), [])
})

test('đổi status / shipping / payment / mã vận đơn', () => {
  const events = diffOrderEvents(base, { ...base, status: 'done', shippingStatus: 'booked', paymentStatus: 'paid', shippingTrackingCode: 'VT1' })
  assert.deepEqual(events.map((e) => [e.type, e.from, e.to, e.note]), [
    ['status', 'pending', 'done', ''],
    ['shipping', 'pending', 'booked', ''],
    ['shipping', '', 'VT1', 'Mã vận đơn'],
    ['payment', 'unpaid', 'paid', ''],
  ])
})

test('đổi tiền → một sự kiện money cho mỗi trường, kèm nhãn', () => {
  const events = diffOrderEvents(base, { ...base, deposit: 50000, codAmount: 50000 })
  assert.deepEqual(events.map((e) => [e.type, e.from, e.to, e.note]), [
    ['money', '0', '50000', 'Cọc + CK'],
    ['money', '100000', '50000', 'COD'],
  ])
})

test('đổi dòng SP → sự kiện items; số dạng chuỗi coi như bằng nhau', () => {
  const items = [{ productName: 'Hoa', quantity: 2, unitPrice: 100000, color: 'đỏ' }]
  const events = diffOrderEvents(base, { ...base, items, subtotal: '100000' })
  assert.equal(events.length, 1)
  assert.equal(events[0].type, 'items')
  assert.equal(events[0].to, summarizeItems(items))
  assert.match(events[0].to, /Hoa \(đỏ\) ×2 @100000/)
})

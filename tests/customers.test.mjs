import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildCustomerPipeline, customerTags, distinctAddresses, finalizeCustomer, normalizePhone, summarizeCustomerOrders,
} from '../src/lib/customers.js'

test('normalizePhone: chỉ giữ chữ số, +84 → 0', () => {
  assert.equal(normalizePhone('0912 345.678'), '0912345678')
  assert.equal(normalizePhone('+84 912-345-678'), '0912345678')
  assert.equal(normalizePhone('84912345678'), '0912345678')
  assert.equal(normalizePhone('abc'), '')
  assert.equal(normalizePhone(null), '')
})

test('pipeline: group theo phone, sort + facet phân trang', () => {
  const pipeline = buildCustomerPipeline({ base: { deletedAt: null }, sort: 'spend', page: 3, limit: 10 })
  assert.deepEqual(pipeline[0], { $match: { deletedAt: null } })
  const group = pipeline.find((stage) => stage.$group).$group
  assert.equal(group._id, '$phone')
  assert.deepEqual(Object.keys(group).sort(), ['_id', 'addresses', 'firstOrderAt', 'lastOrderAt', 'name', 'orderCount', 'totalSpend'])
  const facet = pipeline.at(-1).$facet
  assert.deepEqual(facet.rows[0], { $sort: { totalSpend: -1, _id: 1 } })
  assert.deepEqual(facet.rows[1], { $skip: 20 })
  assert.deepEqual(facet.rows[2], { $limit: 10 })
})

test('pipeline: sort lạ → recent; q có chữ số thì lọc cả SĐT', () => {
  const recent = buildCustomerPipeline({ sort: 'zzz' }).at(-1).$facet.rows[0]
  assert.deepEqual(recent, { $sort: { lastOrderAt: -1, _id: 1 } })
  const withQ = buildCustomerPipeline({ q: 'Lan 091' })
  const match = withQ.find((stage) => stage.$match?.$or).$match.$or
  assert.equal(match.length, 2)
  assert.equal(buildCustomerPipeline({ q: 'Lan' }).find((stage) => stage.$match?.$or).$match.$or.length, 1)
  assert.equal(buildCustomerPipeline({}).some((stage) => stage.$match?.$or), false)
})

test('distinctAddresses: bỏ trùng (không phân biệt hoa thường), tối đa 3, giữ thứ tự', () => {
  assert.deepEqual(distinctAddresses(['A', 'a', '', 'B', 'C', 'D']), ['A', 'B', 'C'])
})

test('tags', () => {
  const now = new Date('2026-12-22')
  assert.deepEqual(customerTags({ orderCount: 1, totalSpend: 1, lastOrderAt: now }, now), ['Khách mới'])
  assert.deepEqual(customerTags({ orderCount: 3, totalSpend: 1, lastOrderAt: now }, now), ['Khách quen'])
  assert.deepEqual(customerTags({ orderCount: 3, totalSpend: 12_000_000, lastOrderAt: now }, now), ['VIP', 'Khách quen'])
  assert.deepEqual(customerTags({ orderCount: 2, totalSpend: 1, lastOrderAt: new Date('2026-06-01') }, now), ['Lâu chưa quay lại'])
})

test('summarizeCustomerOrders / finalizeCustomer', () => {
  const orders = [
    { customerName: 'Lan cũ', orderDate: '2026-01-01T00:00:00Z', subtotal: 100, deliveryAddress: 'X' },
    { customerName: 'Lan', orderDate: '2026-12-20T00:00:00Z', subtotal: 250, deliveryAddress: 'Y' },
    { customerName: 'Lan', createdAt: '2026-11-01T00:00:00Z', subtotal: 50, deliveryAddress: 'x' },
  ]
  const c = summarizeCustomerOrders('0912345678', orders, new Date('2026-12-22'))
  assert.equal(c.name, 'Lan')
  assert.equal(c.orderCount, 3)
  assert.equal(c.totalSpend, 400)
  assert.equal(c.lastOrderAt, '2026-12-20T00:00:00.000Z')
  assert.equal(c.firstOrderAt, '2026-01-01T00:00:00.000Z')
  assert.deepEqual(c.addresses, ['Y', 'x'])
  assert.deepEqual(c.tags, ['Khách quen'])
  assert.equal(finalizeCustomer({ _id: '09', orderCount: 0 }).lastOrderAt, null)
})

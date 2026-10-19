import test from 'node:test'
import assert from 'node:assert/strict'
import { answerFromResults, normalizePlanQuery, validateQuery } from '../src/legacy-api/services/adminAssistantAi.js'

test('AI plans can only read supported sources and fields', () => {
  assert.throws(() => validateQuery({ source: 'users', operation: 'list' }))
  assert.throws(() => validateQuery({ source: 'orders', operation: 'list', fields: ['password'] }))
  assert.throws(() => validateQuery({ source: 'orders', operation: 'list', sortField: '$where' }))
  assert.throws(() => validateQuery({ source: 'orders', operation: 'count', periodField: 'shipDate', from: '2026-02-31', to: '2026-02-31' }))
  assert.throws(() => validateQuery({ source: 'products', operation: 'count', filters: [{ field: 'stock', op: 'contains', value: '3' }] }))
})

test('AI plan result lists are bounded and report truncation', () => {
  assert.equal(validateQuery({ source: 'orders', operation: 'list', limit: 1000 }).limit, 20)
  const message = answerFromResults([{ source: 'orders', operation: 'list', valueField: '', groupBy: '', period: null, rows: [{ id: 'A1', customerName: 'Minh', subtotal: 350000 }], truncated: true }])
  assert.match(message, /khách hàng: Minh/)
  assert.match(message, /350\.000 đ/)
  assert.match(message, /Chỉ hiển thị các mục đầu tiên/)
})

test('zero count remains an explicit answer', () => {
  const message = answerFromResults([{ source: 'orders', operation: 'count', valueField: '', groupBy: '', period: { from: '2026-10-19', to: '2026-10-19' }, rows: [], truncated: false }])
  assert.match(message, /Có 0 đơn hàng/)
})

test('stock extremes and newest orders have a verified sort order', () => {
  const stock = normalizePlanQuery('Sản phẩm nào tồn kho ít nhất?', { source: 'products', operation: 'list', sortField: 'createdAt', sortDirection: 'desc' })
  assert.equal(stock.sortField, 'stock')
  assert.equal(stock.sortDirection, 'asc')
  assert.equal(stock.extremeField, 'stock')
  const newest = normalizePlanQuery('Khách nào có đơn gần nhất?', { source: 'orders', operation: 'list' })
  assert.equal(newest.sortField, 'orderDate')
  assert.equal(newest.sortDirection, 'desc')
  assert.equal(newest.limit, 1)
  const sold = normalizePlanQuery('Sản phẩm nào bán nhiều nhất trong các đơn hàng?', { source: 'orderItems', operation: 'list' })
  assert.equal(sold.operation, 'group')
  assert.equal(sold.groupBy, 'items.productName')
  assert.equal(sold.valueField, 'items.quantity')
  assert.equal(sold.extremeField, 'value')
})

test('delivery and cashbook questions receive the exact business filters', () => {
  const delivery = normalizePlanQuery('Hôm nay có bao nhiêu đơn cần giao?', { source: 'orders', operation: 'count', filters: [] })
  assert.equal(delivery.periodField, 'shipDate')
  assert.deepEqual(delivery.filters.find((item) => item.field === 'shippingStatus'), { field: 'shippingStatus', op: 'notin', value: 'delivered,delivery_failed,returned,cancelled' })
  const expenses = normalizePlanQuery('Tháng này chi bao nhiêu tiền?', { source: 'cashbook', operation: 'sum', valueField: 'amount', filters: [] })
  assert.deepEqual(expenses.filters, [{ field: 'type', op: 'eq', value: 'expense' }])
  assert.equal(expenses.periodField, 'date')
  const cashFlow = normalizePlanQuery('Thu chi tháng này thế nào?', { source: 'cashbook', operation: 'sum', valueField: 'amount' })
  assert.equal(cashFlow.operation, 'group')
  assert.equal(cashFlow.groupBy, 'type')
  const largestExpense = normalizePlanQuery('Khoản chi nào lớn nhất tháng này?', { source: 'cashbook', operation: 'sum' })
  assert.equal(largestExpense.operation, 'list')
  assert.equal(largestExpense.sortField, 'amount')
  assert.equal(largestExpense.sortDirection, 'desc')
  const expenseCount = normalizePlanQuery('Tháng này có bao nhiêu khoản chi?', { source: 'cashbook', operation: 'sum' })
  assert.equal(expenseCount.operation, 'count')
})

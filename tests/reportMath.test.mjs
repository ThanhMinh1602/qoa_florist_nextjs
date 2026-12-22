import assert from 'node:assert/strict'
import test from 'node:test'
import { buildReport, listMonths, monthKey } from '../src/lib/report-math.js'

const o = (x) => ({ status: 'done', shippingStatus: 'delivered', customerName: 'An', customerPhone: '0911111111', items: [], ...x })

test('listMonths: bao gồm 2 đầu, qua năm, từ chối khoảng sai', () => {
  assert.deepEqual(listMonths('2026-11', '2027-01'), ['2026-11', '2026-12', '2027-01'])
  assert.equal(listMonths('2026-03', '2026-01'), null)
  assert.equal(listMonths('2026-13', '2026-12'), null)
  assert.equal(listMonths('2020-01', '2026-12'), null) // > 36 tháng
})

test('monthKey theo lịch VN (23h UTC ngày 31 đã là tháng sau)', () => {
  assert.equal(monthKey('2026-01-31T17:30:00Z'), '2026-02')
  assert.equal(monthKey('2026-01-31T16:30:00Z'), '2026-01')
})

test('buildReport: doanh thu, giá vốn, lãi gộp, ship, đơn hủy bị loại', () => {
  const report = buildReport({
    from: '2026-11', to: '2026-12',
    orders: [
      o({ orderDate: '2026-11-05T03:00:00Z', productsTotal: 300000, addOnAmount: 20000, shippingFee: 30000, actualShippingFee: 25000,
        items: [{ productId: 'p1', productName: 'Hoa', quantity: 2, unitPrice: 150000, unitCost: 50000 }] }),
      o({ orderDate: '2026-12-02T03:00:00Z', productsTotal: 100000, shippingFee: 20000, actualShippingFee: 0,
        items: [{ productId: 'p1', productName: 'Hoa', quantity: 1, unitPrice: 100000, unitCost: 40000 }] }),
      o({ orderDate: '2026-12-03T03:00:00Z', status: 'cancelled', productsTotal: 999999, items: [] }),
      o({ createdAt: '2026-12-04T03:00:00Z', customerPhone: '+84 922 222 222', customerName: 'Bình', productsTotal: 50000,
        items: [{ productName: 'Nến', quantity: 1, unitPrice: 50000, unitCost: 10000 }] }),
    ],
    cashEntries: [
      { type: 'income', date: '2026-11-05T03:00:00Z', amount: 100000, category: 'Tiền hàng' },
      { type: 'expense', date: '2026-11-06T03:00:00Z', amount: 30000, category: 'Ship' },
      { type: 'expense', date: '2026-11-07T03:00:00Z', amount: 5000 },
      { type: 'income', date: '2027-01-01T03:00:00Z', amount: 1 }, // ngoài khoảng
    ],
  })
  const [nov, dec] = report.months
  assert.equal(nov.orderCount, 1)
  assert.equal(nov.revenue, 320000)
  assert.equal(nov.cost, 100000)
  assert.equal(nov.grossProfit, 220000)
  assert.equal(nov.shippingCollected, 30000)
  assert.equal(nov.shippingActual, 25000)
  assert.equal(nov.shippingDiff, 5000)
  assert.deepEqual([nov.cash.income, nov.cash.expense, nov.cash.net], [100000, 35000, 65000])
  assert.deepEqual(nov.cash.byCategory.map((c) => c.category), ['Tiền hàng', 'Ship', 'Khác'])
  assert.equal(dec.orderCount, 2)
  assert.equal(dec.revenue, 150000)
  assert.equal(report.totals.revenue, 470000)
  assert.equal(report.totals.grossProfit, 470000 - 150000)
  assert.deepEqual(report.topProducts.map((p) => [p.productName, p.quantity, p.revenue]), [['Hoa', 3, 400000], ['Nến', 1, 50000]])
  assert.deepEqual(report.topCustomers.map((c) => [c.phone, c.orderCount, c.revenue]), [['0911111111', 2, 470000 - 50000], ['0922222222', 1, 50000]])
})

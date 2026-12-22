import assert from 'node:assert/strict'
import test from 'node:test'
import { buildReport } from '../src/lib/report-math.js'
import { buildReportCsv, sumCashByCategory } from '../src/lib/report-csv.js'

const report = buildReport({
  from: '2026-11',
  to: '2026-12',
  orders: [{ status: 'done', shippingStatus: 'delivered', orderDate: '2026-12-05T03:00:00Z', customerName: 'An "Bông"', customerPhone: '0911111111', items: [{ productName: 'Hoa, nhỏ', quantity: 2, unitPrice: 50000, unitCost: 20000 }], productsTotal: 100000 }],
  cashEntries: [
    { type: 'income', date: '2026-11-02T03:00:00Z', amount: 300000, category: 'Tiền hàng' },
    { type: 'expense', date: '2026-12-02T03:00:00Z', amount: 70000, category: 'Tiền hàng' },
  ],
})

test('sumCashByCategory gộp nhiều tháng', () => {
  assert.deepEqual(sumCashByCategory(report.months), [{ category: 'Tiền hàng', income: 300000, expense: 70000 }])
})

test('buildReportCsv: BOM, escape dấu phẩy/ngoặc kép, có đủ khối', () => {
  const csv = buildReportCsv(report)
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes('"Hoa, nhỏ",2,100000'))
  assert.ok(csv.includes('"An ""Bông""",0911111111,1,100000'))
  assert.ok(csv.includes('2026-12,1,100000,40000,60000'))
  assert.ok(csv.includes('Tiền hàng,300000,70000,230000'))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { computeLedgerTotals, ledgerMoney, monthRange, parseMonth } from '../src/lib/ledger.js'

const order = (o) => ({ items: [], monthEndChecked: false, shippingTrackingCode: '', ...o })

test('parseMonth / monthRange theo lịch VN', () => {
  assert.equal(parseMonth('2026-13'), null)
  assert.equal(parseMonth('abc'), null)
  const r = monthRange('2026-12')
  assert.equal(r.start.toISOString(), '2026-11-30T17:00:00.000Z')
  assert.equal(r.end.toISOString(), '2026-12-31T17:00:00.000Z')
})

test('ledgerMoney: công thức sổ, COD âm', () => {
  const m = ledgerMoney(order({ productsTotal: 500000, addOnAmount: 50000, deposit: 700000, shippingFee: 30000, actualShippingFee: 25000, incidentalAmount: 10000, codAmount: undefined }))
  assert.equal(m.orderTotal, 550000)
  assert.equal(m.netDeposit, 690000)
  assert.equal(m.shipDiff, 5000)
  assert.equal(m.codAmount, 550000 + 30000 - 690000) // -110000 hoàn khách
  assert.equal(m.appReceive, -110000 - 25000)
})

test('ledgerMoney: productsTotal rỗng thì cộng từ items', () => {
  const m = ledgerMoney(order({ items: [{ unitPrice: 100000, quantity: 2 }, { unitPrice: 50000, quantity: 1 }] }))
  assert.equal(m.productsTotal, 250000)
})

test('computeLedgerTotals: cộng, tách COD âm, bỏ đơn huỷ, đếm chưa check/thiếu mã', () => {
  const t = computeLedgerTotals([
    order({ productsTotal: 300000, deposit: 100000, shippingFee: 30000, actualShippingFee: 20000, shippingTrackingCode: 'A1', monthEndChecked: true }),
    order({ productsTotal: 200000, deposit: 300000, shippingFee: 0 }), // COD -100000
    order({ productsTotal: 999999, status: 'cancelled' }),
  ])
  assert.equal(t.count, 2)
  assert.equal(t.cancelledCount, 1)
  assert.equal(t.orderTotal, 500000)
  assert.equal(t.deposit, 400000)
  assert.equal(t.cod, 230000 - 100000)
  assert.equal(t.refundCod, -100000)
  assert.equal(t.refundCount, 1)
  assert.equal(t.shipDiff, 10000)
  assert.equal(t.appReceive, t.cod - 20000)
  assert.equal(t.uncheckedCount, 1)
  assert.equal(t.missingTrackingCount, 1)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { bookOne, cancelOne, prepareOrder } from '../src/lib/vtp/bookingCore.js'

const cfg = { service: 'VSL7', defaultWeightGram: 800, codPayment: 3, sender: { id: 's1', name: 'QOA', phone: '0901234567', address: '1 Lê Lợi', groupaddressId: 11, cusId: 22, provinceId: 2, districtId: 43, wardsId: 620 } }
const order = (o = {}) => ({ id: 'o1', invoiceCode: 'QOA001', customerName: 'An', customerPhone: '0912345678', deliveryAddress: '5 Nguyễn Huệ', items: [{ productName: 'Hộp', quantity: 1, unitPrice: 100000 }], subtotal: 100000, codAmount: 100000, shippingStatus: 'pending', ...o })

function mkDeps({ ids = { provinceId: 38, districtId: 428, wardId: 8060 }, services = [{ code: 'VSL7', fee: 16500, time: '2 ngày' }] } = {}) {
  const calls = { resolve: 0, create: 0, cancel: 0, stock: [], updates: [] }
  return {
    calls,
    vtp: {
      resolve: async () => { calls.resolve++; return { receiverIds: ids, receiverText: 'P, Q, T', services } },
      create: async () => { calls.create++; return { ORDER_NUMBER: '160754208361', MONEY_TOTAL: 16500 } },
      cancel: async () => { calls.cancel++ },
    },
    stock: async (x) => { calls.stock.push(x) },
    update: async (id, set, push) => { calls.updates.push({ id, set, push }) },
  }
}

test('prepare: resolve được → ước tính cước + ID vào payload', async () => {
  const r = await prepareOrder(order(), cfg, mkDeps())
  assert.deepEqual(r.errors, [])
  assert.equal(r.estimate.fee, 16500)
  assert.equal(r.payload.RECEIVER_WARD, 8060)
})

test('prepare: VTP không nhận diện địa chỉ / không có dịch vụ → lỗi', async () => {
  const bad = await prepareOrder(order(), cfg, mkDeps({ ids: { provinceId: 0, districtId: 0, wardId: 0 } }))
  assert.match(bad.errors.join(), /không nhận diện được địa chỉ/)
  const nosvc = await prepareOrder(order(), cfg, mkDeps({ services: [{ code: 'VCN', fee: 1 }] }))
  assert.match(nosvc.errors.join(), /VSL7 không khả dụng/)
})

test('đơn nháp: không gọi createOrder, không mã vận đơn, không trừ kho', async () => {
  const d = mkDeps()
  const r = await bookOne(order(), cfg, 'draft', d)
  assert.equal(r.ok, true)
  assert.equal(d.calls.create, 0)
  assert.equal(d.calls.stock.length, 0)
  const set = d.calls.updates[0].set
  assert.equal(set['vtp.mode'], 'draft')
  assert.equal(set['vtp.estimatedFee'], 16500)
  assert.equal(set.shippingStatus, 'booking')
  assert.equal('shippingTrackingCode' in set, false)
})

test('lên đơn: tạo đơn thật, lưu mã + cước, trừ kho, booked', async () => {
  const d = mkDeps()
  const r = await bookOne(order(), cfg, 'confirm', d)
  assert.equal(r.trackingCode, '160754208361')
  assert.equal(d.calls.create, 1)
  assert.equal(d.calls.updates[0].set.actualShippingFee, 16500)
  assert.equal(d.calls.updates[0].set['vtp.mode'], 'sent')
  assert.equal(d.calls.updates.at(-1).set.shippingStatus, 'booked')
  assert.equal(d.calls.stock[0].nextShippingStatus, 'booked')
})

test('gửi đơn nháp (đơn đang booking, chưa mã) → tạo đơn thật', async () => {
  const d = mkDeps()
  const r = await bookOne(order({ shippingStatus: 'booking', vtp: { mode: 'draft' } }), cfg, 'confirm', d)
  assert.equal(r.ok, true)
  assert.equal(d.calls.create, 1)
})

test('hủy đơn nháp: không gọi VTP', async () => {
  const d = mkDeps()
  const r = await cancelOne(order({ shippingStatus: 'booking', vtp: { mode: 'draft' } }), '', d)
  assert.equal(r.ok, true)
  assert.equal(d.calls.cancel, 0)
  assert.equal(d.calls.stock.length, 0)
  assert.equal(d.calls.updates[0].set.shippingStatus, 'pending')
})

test('hủy đơn đã gửi: gọi VTP + trả kho + xóa mã', async () => {
  const d = mkDeps()
  await cancelOne(order({ shippingStatus: 'booked', shippingTrackingCode: 'X1' }), 'n', d)
  assert.equal(d.calls.cancel, 1)
  assert.equal(d.calls.stock.length, 1)
  assert.equal(d.calls.updates[0].set.shippingTrackingCode, '')
  assert.deepEqual(d.calls.updates[0].push, { 'vtp.cancelledCodes': 'X1' })
})

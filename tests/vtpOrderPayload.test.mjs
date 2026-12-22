import assert from 'node:assert/strict'
import test from 'node:test'
import { buildVtpOrderPayload, truncateBytes } from '../src/lib/vtp/orderPayload.js'

const settings = { sender: { name: 'QOA', phone: '0901234567', address: '1 Lê Lợi, Q1, HCM' }, defaultWeightGram: 800, defaultNote: 'Cho xem hàng' }
const order = (o = {}) => ({
  invoiceCode: 'QOA001', customerName: 'An', customerPhone: '+84 912 345 678', deliveryAddress: '5 Nguyễn Huệ, Q1, HCM',
  items: [{ productName: 'Hộp 99k', quantity: 2, color: 'Hồng', unitPrice: 99000 }, { productName: 'Ly hoa', quantity: 1, unitPrice: 50000 }],
  subtotal: 248000, codAmount: 248000, shippingStatus: 'pending', ...o,
})

test('COD > 0', () => {
  const { payload, errors } = buildVtpOrderPayload(order({ deliveryNote: 'Gọi trước' }), settings)
  assert.deepEqual(errors, [])
  assert.equal(payload.ORDER_PAYMENT, 3)
  assert.equal(payload.MONEY_COLLECTION, 248000)
  assert.equal(payload.RECEIVER_PHONE, '0912345678')
  assert.equal(payload.PRODUCT_NAME, '2x Hộp 99k (Hồng), 1x Ly hoa')
  assert.equal(payload.PRODUCT_QUANTITY, 3)
  assert.equal(payload.PRODUCT_WEIGHT, 800)
  assert.equal(payload.PRODUCT_DETAIL[0].PRODUCT_PRICE, 198000)
  assert.equal(payload.ORDER_NOTE, 'Cho xem hàng. Gọi trước')
  assert.equal(payload.ORDER_SERVICE, 'VSL7')
})

test('COD 0 → không thu hộ', () => {
  const { payload } = buildVtpOrderPayload(order({ codAmount: 0 }), settings)
  assert.equal(payload.ORDER_PAYMENT, 1)
  assert.equal(payload.MONEY_COLLECTION, 0)
})

test('COD âm là lỗi', () => {
  assert.match(buildVtpOrderPayload(order({ codAmount: -5000 }), settings).errors.join(), /COD âm/)
})

test('thiếu/sai SĐT, đã có mã vận đơn, thiếu người gửi', () => {
  assert.match(buildVtpOrderPayload(order({ customerPhone: '123' }), settings).errors.join(), /SĐT/)
  assert.match(buildVtpOrderPayload(order({ shippingTrackingCode: 'X1' }), settings).errors.join(), /mã vận đơn/)
  assert.match(buildVtpOrderPayload(order(), {}).errors.join(), /người gửi/)
  assert.match(buildVtpOrderPayload(order({ shippingStatus: 'cancelled' }), settings).errors.join(), /hủy/)
})

test('giới hạn byte', () => {
  const long = 'Đường số '.repeat(30)
  assert.match(buildVtpOrderPayload(order({ deliveryAddress: long }), settings).errors.join(), /quá 150/)
  const t = truncateBytes('ệ'.repeat(100), 150)
  assert.ok(Buffer.byteLength(t) <= 150 && !t.includes('\uFFFD'))
  const big = order({ items: Array.from({ length: 20 }, (_, i) => ({ productName: `Sản phẩm dài số ${i}`, quantity: 1, unitPrice: 1 })) })
  const r = buildVtpOrderPayload(big, settings)
  assert.ok(Buffer.byteLength(r.payload.PRODUCT_NAME) <= 150)
  assert.equal(r.warnings.length, 1)
})

test('đặt lại sau khi hủy thêm hậu tố', () => {
  assert.equal(buildVtpOrderPayload(order({ vtp: { attempt: 1 } }), settings).payload.ORDER_NUMBER, 'QOA001-2')
})

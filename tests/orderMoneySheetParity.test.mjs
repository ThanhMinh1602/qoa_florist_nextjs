import test from 'node:test'
import assert from 'node:assert/strict'
import * as XLSX from 'xlsx'
import { registerHooks } from 'node:module'
import { calcOrderMoney } from '../src/legacy-web/utils/orderMoney.js'

// parser dùng import không đuôi .js (kiểu bundler) nên cần hook resolve khi chạy bằng node thuần
registerHooks({
  resolve(s, c, n) {
    try {
      return n(s, c)
    } catch (e) {
      if (s.startsWith('.') && !/\.[mc]?jsx?$/.test(s)) return n(`${s}.js`, c)
      throw e
    }
  },
})
const { parseOrderSheetFile } = await import('../src/legacy-web/utils/parseOrderSheet.js')

const HEAD = ['STT', 'Ngày đặt', 'Ngày cần', 'Thời gian ship', 'Tên KH', 'SĐT', 'Địa chỉ', 'Sản phẩm', 'SL', 'Tổng giá sản phẩm', 'Thêm theo y/c', 'Tổng giá trị đơn hàng', 'Cọc', 'Tiền ship báo khách']
function parse(rows) {
  const ws = XLSX.utils.aoa_to_sheet([HEAD, ...rows])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'T')
  return parseOrderSheetFile(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })), 'x.xlsx')
}

test('COD trừ phát sinh khỏi cọc', () => {
  const m = calcOrderMoney({ productsTotal: 500000, deposit: 200000, shippingFee: 30000, incidentalAmount: 50000, actualShippingFee: 20000 })
  assert.equal(m.codAmount, 500000 + 30000 - 150000)
  assert.equal(m.appReceive, m.codAmount - 20000)
})

test('COD và thu về được âm; override âm giữ nguyên', () => {
  const m = calcOrderMoney({ productsTotal: 100000, deposit: 300000, shippingFee: 0, actualShippingFee: 25000 })
  assert.equal(m.codAmount, -200000)
  assert.equal(m.appReceive, -225000)
  assert.equal(calcOrderMoney({ codOverride: -5000 }).codAmount, -5000)
})

test('ship trống = 0', () => {
  const r = parse([[1, '1/10/2026', '', '5/10/2026', 'Khách A', '0900000001', 'HN', 'Hoa X', 1, 100000, '', 100000, '', '']])
  assert.equal(r.orders[0].shippingFee, 0)
})

test('dòng phụ đơn gộp: cộng cột Thêm theo y/c, cảnh báo khi tổng sheet lệch', () => {
  const rows = [
    [1, '1/10/2026', '', '5/10/2026', 'Khách B', '0900000002', 'HN', 'Hoa X', 1, 100000, 10000, 130000, '', 0],
    ['', '', '', '', '', '', '', 'Hoa Y', 1, 20000, 5000, '', '', ''],
  ]
  const r = parse(rows)
  assert.equal(r.orders[0].addOnAmount, 15000)
  assert.equal(r.warnings.length, 1) // sheet ghi 130000, tính ra 135000
  rows[0][11] = 135000
  assert.equal(parse(rows).warnings.length, 0)
})

test('thời gian ship là chữ tự do: giữ chữ, không bịa shipDate, có cảnh báo', () => {
  const r = parse([[1, '1/10/2026', '', 'Đầu t11', 'Khách C', '0900000003', 'HN', 'Hoa X', 1, 100000, '', 100000, '', 0]])
  const o = r.orders[0]
  assert.equal(o.shipDate, undefined)
  assert.equal(o.deliveryTimeSlot, 'Đầu t11')
  assert.equal(r.warnings.length, 1)
})

test('thời gian ship là ngày thật: không lặp vào deliveryTimeSlot', () => {
  const o = parse([[1, '1/10/2026', '', '5/10/2026', 'Khách D', '0900000004', 'HN', 'Hoa X', 1, 100000, '', 100000, '', 0]]).orders[0]
  assert.equal(o.shipDate, '2026-10-05')
  assert.equal(o.deliveryTimeSlot, '')
})

test('thiếu ngày đặt: dùng ngày ship, rồi ngày đặt dòng trên, có cảnh báo', () => {
  const r = parse([
    ['1', '05/10/2026', '', '', 'Khách A', '0900000001', 'HN', 'Hộp', '1', '100000', '', '', '', ''],
    ['2', '', '', '20/10/2026', 'Khách B', '0900000002', 'HN', 'Hộp', '1', '100000', '', '', '', ''],
    ['3', '', '', 'Minh ship', 'Khách C', '0900000003', 'HN', 'Hộp', '1', '100000', '', '', '', ''],
  ])
  const [a, b, c] = r.orders
  assert.equal(a.orderDate, '2026-10-05')
  assert.equal(b.orderDate, '2026-10-20')
  assert.equal(c.orderDate, '2026-10-05')
  assert.ok(r.warnings.some((w) => String(w).includes('Khách B') && String(w).includes('thiếu ngày đặt')))
  assert.ok(r.warnings.some((w) => String(w).includes('Khách C') && String(w).includes('dòng trên')))
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { canAdvance, codeFromStatusName, mapVtpStatus, parseVtpDate } from '../src/lib/vtp/status.js'
import { previewImportRows } from '../src/lib/vtp/importRows.js'
import { normalizeWebhookData } from '../src/lib/vtp/processEvent.js'

test('mapping mã VTP', () => {
  assert.equal(mapVtpStatus(200).shippingStatus, 'shipping')
  assert.equal(mapVtpStatus(501).shippingStatus, 'delivered')
  assert.equal(mapVtpStatus(504).final, true)
  const c = mapVtpStatus(201)
  assert.equal(c.shippingStatus, null)
  assert.equal(c.needsAttention, true)
  assert.equal(mapVtpStatus(104).final, false)
})

test('forward-only', () => {
  assert.equal(canAdvance('shipping', 'booked'), false)
  assert.equal(canAdvance('delivered', 'shipping'), false)
  assert.equal(canAdvance('returned', 'delivery_failed'), false)
  assert.equal(canAdvance('delivery_failed', 'shipping'), true)
  assert.equal(canAdvance('pending', 'shipping'), true)
  assert.equal(canAdvance('cancelled', 'shipping'), false)
})

test('parse ngày giờ VN và tên trạng thái không dấu', () => {
  assert.equal(parseVtpDate('21/12/2026 08:30:15').toISOString(), '2026-12-21T01:30:15.000Z')
  assert.equal(parseVtpDate('bad'), null)
  assert.equal(codeFromStatusName('PHAT THANH CONG'), 501)
  assert.equal(codeFromStatusName('Phát tiếp'), 508)
})

test('normalize webhook bỏ SĐT bưu tá, cộng VAT', () => {
  const d = normalizeWebhookData({ ORDER_NUMBER: '1', ORDER_STATUS: 501, ORDER_STATUSDATE: '01/01/2026 10:00:00', MONEY_TOTALFEE: 20000, MONEY_TOTALVAT: 2000, EMPLOYEE_PHONE: '09' })
  assert.equal(d.totalFee, 22000)
  assert.equal(d.raw.EMPLOYEE_PHONE, undefined)
  assert.equal(normalizeWebhookData({ ORDER_NUMBER: '1' }), null)
})

test('preview import', () => {
  const orders = new Map([['A1', { id: 'o1', shippingStatus: 'shipping', actualShippingFee: 0, codAmount: 100000 }]])
  const [r, miss] = previewImportRows(
    [{ orderNumber: 'A1', statusName: 'Phát thành công', codCollected: 90000, totalFee: 25000 }, { orderNumber: 'ZZ' }],
    orders,
  )
  assert.equal(r.changes.shippingStatus.to, 'delivered')
  assert.equal(r.changes.actualShippingFee.to, 25000)
  assert.equal(r.codMismatch, true)
  assert.equal(miss.matched, false)
})

test('file Xuất Excel VTP: tìm dòng tiêu đề, đọc trạng thái, tiền, ngày', async () => {
  const { parseVtpExportRows } = await import('../src/lib/vtp/excel.js')
  const { codeFromStatusName, mapVtpStatus } = await import('../src/lib/vtp/status.js')
  const sheet = [
    ['', 'TỔNG CÔNG TY BƯU CHÍNH VIETTEL'],
    [],
    ['STT', 'Mã Vận Đơn', 'Người nhận', ' Tiền thu hộ (4) ', ' Tổng phí (9)= (3)+(5)+(6)+(7)-(8) ', 'Trạng Thái', 'Lý do', 'Trạng thái đối soát COD', 'Trạng thái thanh toán', 'Ngày chuyển trạng thái'],
    ['1', '150000000001', 'Khách A', '104,000', '18,000', 'Giao thành công', '', 'Đã nhận COD', 'Đã thanh toán', '04/09/2026 10:44:19'],
    ['2', '150000000002', 'Khách B', '0', '18,000', 'Đã trả', 'Không liên lạc được', 'Không có COD', '0', '06/09/2026 16:37:08'],
    ['3', '150000000003', 'Khách C', '0', '18,000', 'Đang chuyển hoàn', '', 'Không có COD', '0', '12/10/2026 09:46:34'],
    ['', 'Tổng cộng'],
  ]
  const { rows, error } = parseVtpExportRows(sheet)
  assert.equal(error, undefined)
  assert.equal(rows.length, 3)
  assert.deepEqual(
    { n: rows[0].orderNumber, s: rows[0].statusName, cod: rows[0].codCollected, fee: rows[0].totalFee, r: rows[0].codReconcile },
    { n: '150000000001', s: 'Giao thành công', cod: 104000, fee: 18000, r: 'Đã nhận COD' },
  )
  assert.equal(mapVtpStatus(codeFromStatusName(rows[0].statusName)).shippingStatus, 'delivered')
  assert.equal(mapVtpStatus(codeFromStatusName(rows[1].statusName)).shippingStatus, 'returned')
  assert.equal(codeFromStatusName(rows[2].statusName), 505)
  assert.equal(codeFromStatusName('Phát tiếp'), 508) // tên webhook vẫn khớp chính xác
  assert.ok(parseVtpExportRows([['a', 'b']]).error)
})

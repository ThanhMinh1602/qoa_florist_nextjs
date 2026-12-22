import { canAdvance, codeFromStatusName, mapVtpStatus } from './status.js'

// Dòng chuẩn hóa lấy từ excel.js parseVtpExportRows (file «Quản lý vận đơn → Xuất Excel»).

/**
 * Xem trước thay đổi từ các dòng đã chuẩn hóa. Pure.
 * @param {object[]} rows dòng chuẩn hóa
 * @param {Map<string, object>|object} ordersByTracking mã vận đơn -> đơn (shippingStatus, actualShippingFee, codAmount, id, invoiceCode)
 */
export function previewImportRows(rows, ordersByTracking) {
  const get = (k) => (ordersByTracking instanceof Map ? ordersByTracking.get(k) : ordersByTracking?.[k])
  return rows.map((row) => {
    const orderNumber = String(row.orderNumber || '').trim()
    const order = get(orderNumber)
    if (!order) return { orderNumber, matched: false, changes: {}, statusLabel: row.statusName || '', note: 'Không có đơn khớp mã vận đơn.', receiverName: row.receiverName || '' }
    const code = row.statusCode ?? codeFromStatusName(row.statusName)
    const mapped = code == null ? null : mapVtpStatus(code)
    const changes = {}
    if (mapped?.shippingStatus && canAdvance(order.shippingStatus || 'pending', mapped.shippingStatus)) {
      changes.shippingStatus = { from: order.shippingStatus || 'pending', to: mapped.shippingStatus }
    }
    const fee = Number(row.totalFee) || 0
    if (fee > 0 && !(Number(order.actualShippingFee) > 0)) changes.actualShippingFee = { from: 0, to: fee }
    const cod = row.codCollected == null ? null : Number(row.codCollected)
    const codMismatch = cod != null && Number.isFinite(cod) && cod !== (Number(order.codAmount) || 0)
    return {
      orderNumber, matched: true, orderId: order.id, invoiceCode: order.invoiceCode,
      statusCode: code, statusLabel: mapped?.label ?? (row.statusName || ''),
      unknownStatus: code == null, needsAttention: !!mapped?.needsAttention,
      changes, codMismatch, codExpected: Number(order.codAmount) || 0, codReported: cod,
      reason: row.reason || '', codReconcile: row.codReconcile || '', statusDate: row.statusDate || '',
      customerName: order.customerName || '',
    }
  })
}

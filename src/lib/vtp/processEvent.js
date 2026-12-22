import { randomUUID } from 'node:crypto'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../../legacy-api/models/CustomerRequest.js'
import { Notification } from '../../legacy-api/models/Notification.js'
import { VtpEvent } from '../../legacy-api/models/VtpEvent.js'
import { syncOrderStockChange } from '../../legacy-api/utils/orderStock.js'
import { recordOrderEvents } from '../../legacy-api/services/orderHistory.js'
import { REASON_LABELS, canAdvance, mapVtpStatus, parseVtpDate } from './status.js'

/** Chuẩn hóa body.DATA của webhook thành doc VtpEvent; null nếu thiếu trường bắt buộc. */
export function normalizeWebhookData(d) {
  const orderNumber = String(d?.ORDER_NUMBER || '').trim()
  const statusCode = Number(d?.ORDER_STATUS)
  const statusDate = parseVtpDate(d?.ORDER_STATUSDATE)
  if (!orderNumber || !Number.isFinite(statusCode) || !statusDate) return null
  const num = (v) => Number(v) || 0
  const { EMPLOYEE_PHONE, ...raw } = d // không lưu SĐT bưu tá
  return {
    orderNumber, statusCode, statusDate,
    statusName: String(d.STATUS_NAME || ''),
    location: String(d.LOCATION_CURRENTLY || ''),
    note: String(d.NOTE || ''),
    reasonCode: d.REASON_CODE == null ? '' : String(d.REASON_CODE),
    moneyCollection: num(d.MONEY_COLLECTION),
    totalFee: num(d.MONEY_TOTALFEE) + num(d.MONEY_TOTALVAT),
    employeeName: String(d.EMPLOYEE_NAME || ''),
    raw: { ...raw, ORDER_REFERENCE: String(d.ORDER_REFERENCE || '') },
  }
}

async function notify(order, title, body) {
  await Notification.create({ id: randomUUID(), type: 'custom_request', title, body, referenceId: order.id, read: false, createdAt: new Date() })
}

/** Áp 1 event đã lưu lên đơn. Idempotent: gọi lại không gây tác dụng phụ kép. */
export async function applyVtpEvent(event) {
  const ref = String(event.raw?.ORDER_REFERENCE || '').trim().toUpperCase()
  let order = await CustomerRequest.findOne({ shippingTrackingCode: event.orderNumber, ...ACTIVE_ORDER_FILTER })
  if (!order && ref) order = await CustomerRequest.findOne({ invoiceCode: ref, ...ACTIVE_ORDER_FILTER })
  if (!order) return { matched: false }

  const mapped = mapVtpStatus(event.statusCode)
  const label = order.invoiceCode || event.orderNumber
  const set = {}
  let applied = false
  let written = false

  // Event cũ hơn event đã áp -> chỉ lưu timeline.
  const newer = await VtpEvent.exists({ orderNumber: event.orderNumber, applied: true, statusDate: { $gt: event.statusDate } })
  const prev = order.shippingStatus || 'pending'
  const next = mapped.shippingStatus
  if (!newer && next && canAdvance(prev, next)) {
    await syncOrderStockChange({
      previousShippingStatus: prev,
      nextShippingStatus: next,
      previousItems: order.toObject().items || [],
      nextItems: order.toObject().items || [],
      confirmNegativeStock: true, // hàng đã giao cho VTP, kho thực tế đã đi
      confirmColorFallback: true, // không thể chặn: màu lạ thì trừ vào màu mặc định
      orderId: order.id,
      by: 'VTP',
    })
    set.shippingStatus = next
    applied = true
  }
  if (event.totalFee > 0 && !(Number(order.actualShippingFee) > 0)) set.actualShippingFee = event.totalFee

  if (Object.keys(set).length) {
    const res = await CustomerRequest.updateOne({ id: order.id, shippingStatus: order.shippingStatus }, { $set: set })
    written = res.modifiedCount > 0
    if (!res.modifiedCount && set.shippingStatus) {
      // đơn vừa bị sửa tay: hoàn tác kho đã đổi
      await syncOrderStockChange({ previousShippingStatus: next, nextShippingStatus: prev, previousItems: order.toObject().items || [], nextItems: order.toObject().items || [], confirmNegativeStock: true, confirmColorFallback: true, orderId: order.id, by: 'VTP' })
      applied = false
    }
  }

  const codExpected = Number(order.codAmount) || 0
  const codMismatch = event.moneyCollection > 0 && event.moneyCollection !== codExpected
  const wasFlagged = codMismatch && (await VtpEvent.exists({ orderNumber: event.orderNumber, codMismatch: true, _id: { $ne: event._id } }))
  await VtpEvent.updateOne({ _id: event._id }, { orderId: order.id, applied, codMismatch, codExpected })

  if (written && applied && set.shippingStatus) {
    await recordOrderEvents(order.id, [{ type: 'shipping', from: prev, to: next, note: `VTP: ${mapped.label}` }], 'VTP')
  }
  if (written && set.actualShippingFee) {
    await recordOrderEvents(order.id, [{ type: 'money', from: Number(order.actualShippingFee) || 0, to: set.actualShippingFee, note: 'Ship thực tế (VTP)' }], 'VTP')
  }
  if (mapped.needsAttention) await notify(order, `VTP: ${mapped.label}`, `Đơn ${label} (${event.orderNumber}): ${event.note || mapped.label}`)
  else if (applied && (next === 'delivery_failed' || next === 'returned')) {
    const reason = REASON_LABELS[event.reasonCode] || event.note
    await notify(order, `VTP: ${mapped.label}`, `Đơn ${label} (${event.orderNumber})${reason ? ` — ${reason}` : ''}`)
  }
  if (codMismatch && !wasFlagged) {
    await notify(order, 'VTP: COD lệch', `Đơn ${label}: VTP thu hộ ${event.moneyCollection}đ, đơn ghi ${codExpected}đ.`)
  }
  return { matched: true, applied, orderId: order.id }
}

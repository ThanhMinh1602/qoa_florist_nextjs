// Sổ đơn tháng: logic thuần (không DB) — dùng chung server (totals) và client (hiển thị, sửa nhanh).
import { calcOrderMoney } from '../legacy-web/utils/orderMoney.js'
import { vnDate } from '../legacy-api/utils/vnDate.js'

export const LEDGER_FIELDS =
  'id invoiceCode orderDate deliveryDate shipDate deliveryTimeSlot customerName customerPhone deliveryAddress items productsTotal addOnAmount note deposit shippingFee actualShippingFee incidentalAmount codAmount shippingTrackingCode shippingStatus status monthEndChecked'

/** 'YYYY-MM' -> {y, m} hoặc null. */
export function parseMonth(value) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(value || ''))
  return match ? { y: Number(match[1]), m: Number(match[2]) } : null
}

/** [start, end) theo lịch VN của tháng 'YYYY-MM'. */
export function monthRange(value) {
  const p = parseMonth(value)
  if (!p) return null
  return { start: vnDate(p.y, p.m, 1), end: vnDate(p.y, p.m + 1, 1) }
}

export const isCancelledOrder = (o) => o?.status === 'cancelled' || o?.shippingStatus === 'cancelled'

/** Tiền một đơn theo công thức sổ (cùng calcOrderMoney với form/export). */
export function ledgerMoney(order) {
  const itemsSum = (order.items || []).reduce(
    (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1),
    0,
  )
  return calcOrderMoney({
    productsTotal: Number(order.productsTotal) > 0 ? Number(order.productsTotal) : itemsSum,
    addOnAmount: order.addOnAmount,
    deposit: order.deposit,
    shippingFee: order.shippingFee,
    actualShippingFee: order.actualShippingFee,
    incidentalAmount: order.incidentalAmount,
    codOverride: order.codAmount,
  })
}

/** Tổng tháng. Đơn huỷ chỉ đếm cancelledCount, không cộng tiền. */
export function computeLedgerTotals(orders = []) {
  const t = {
    count: 0, cancelledCount: 0,
    productsTotal: 0, addOnAmount: 0, orderTotal: 0, deposit: 0, incidentalAmount: 0, netDeposit: 0,
    shippingFee: 0, actualShippingFee: 0, shipDiff: 0, cod: 0, refundCod: 0, refundCount: 0, appReceive: 0,
    uncheckedCount: 0, missingTrackingCount: 0,
  }
  for (const order of orders) {
    if (isCancelledOrder(order)) {
      t.cancelledCount += 1
      continue
    }
    const m = ledgerMoney(order)
    t.count += 1
    t.productsTotal += m.productsTotal
    t.addOnAmount += m.addOnAmount
    t.orderTotal += m.orderTotal
    t.deposit += m.deposit
    t.incidentalAmount += m.incidentalAmount
    t.netDeposit += m.netDeposit
    t.shippingFee += m.shippingFee
    t.actualShippingFee += m.actualShippingFee
    t.shipDiff += m.shipDiff
    t.cod += m.codAmount
    if (m.codAmount < 0) {
      t.refundCod += m.codAmount
      t.refundCount += 1
    }
    t.appReceive += m.appReceive
    if (!order.monthEndChecked) t.uncheckedCount += 1
    if (!String(order.shippingTrackingCode || '').trim()) t.missingTrackingCount += 1
  }
  return t
}

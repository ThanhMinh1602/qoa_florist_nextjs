import 'server-only'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../../legacy-api/models/CustomerRequest.js'
import { VtpSettings } from '../../legacy-api/models/VtpSettings.js'
import { syncOrderStockChange } from '../../legacy-api/utils/orderStock.js'
import { buildVtpOrderPayload } from './orderPayload.js'
import { vtpCreateOrder, vtpPrintUrl, vtpUpdateOrder } from './orders.js'

const NO_TRACKING = { $in: ['', null] }

export async function getVtpSettings() {
  return (await VtpSettings.findById('default').lean()) || { senders: [], service: 'VSL7', defaultWeightGram: 1000, codPayment: 3, labelSize: 'A6', showPostage: true }
}

function pickSender(settings, senderId) {
  const list = settings.senders || []
  return list.find((s) => s.id === senderId) || list.find((s) => s.id === settings.defaultSenderId) || list[0] || null
}

/** Chạy tuần tự, mỗi đơn một kết quả; lỗi một đơn không chặn đơn khác. */
async function runEach(ids, fn) {
  const results = []
  for (const orderId of ids) {
    try {
      results.push(await fn(orderId))
    } catch (err) {
      results.push({ orderId, ok: false, message: err?.message || 'Lỗi không xác định' })
    }
  }
  return results
}

/** Khóa nguyên tử theo đơn (vtp.creating) để không bấm đúp; luôn nhả khóa. */
async function withLock(orderId, extraFilter, fn) {
  const doc = await CustomerRequest.findOneAndUpdate(
    { id: orderId, ...ACTIVE_ORDER_FILTER, 'vtp.creating': { $ne: true }, ...extraFilter },
    { $set: { 'vtp.creating': true } },
    { new: true },
  ).lean()
  if (!doc) {
    // Nói rõ lý do để người dùng biết bấm lại có cần không.
    const current = await CustomerRequest.findOne({ id: orderId, ...ACTIVE_ORDER_FILTER }).select('invoiceCode shippingTrackingCode vtp').lean()
    const message = !current
      ? 'Không tìm thấy đơn (đã xoá?)'
      : current.vtp?.creating
        ? 'Đơn đang được gửi lên VTP, đợi vài giây rồi tải lại'
        : current.shippingTrackingCode
          ? `Đơn đã có mã vận đơn ${current.shippingTrackingCode}`
          : 'Đơn không ở trạng thái phù hợp cho thao tác này'
    return { orderId, invoiceCode: current?.invoiceCode, ok: false, message }
  }
  try {
    return await fn(doc)
  } finally {
    await CustomerRequest.updateOne({ id: orderId }, { $set: { 'vtp.creating': false } })
  }
}

const head = (o) => ({ orderId: o.id, invoiceCode: o.invoiceCode })

/** Duyệt đơn trên VTP + chuyển 'booked' (trừ kho). Gọi trong khóa. */
async function approve(o) {
  await vtpUpdateOrder(1, o.shippingTrackingCode)
  const stock = { previousShippingStatus: o.shippingStatus, nextShippingStatus: 'booked', previousItems: o.items, nextItems: o.items }
  // Đơn thật đã tạo trên VTP nên cho phép kho âm / màu chưa khớp.
  await syncOrderStockChange({ ...stock, confirmNegativeStock: true, confirmColorFallback: true })
  try {
    await CustomerRequest.updateOne({ id: o.id }, { $set: { shippingStatus: 'booked', 'vtp.mode': 'confirmed', 'vtp.confirmedAt': new Date(), 'vtp.lastError': '' } })
  } catch (err) {
    await syncOrderStockChange({ previousShippingStatus: 'booked', nextShippingStatus: o.shippingStatus, previousItems: o.items, nextItems: o.items, confirmNegativeStock: true, confirmColorFallback: true }).catch(() => null)
    throw err
  }
}

export async function createOrders({ orderIds, mode = 'confirm', senderId, validateOnly = false }) {
  const settings = await getVtpSettings()
  const sender = pickSender(settings, senderId)
  const cfg = { ...settings, sender }

  if (validateOnly) {
    const docs = await CustomerRequest.find({ id: { $in: orderIds }, ...ACTIVE_ORDER_FILTER }).lean()
    const byId = new Map(docs.map((d) => [d.id, d]))
    return orderIds.map((orderId) => {
      const o = byId.get(orderId)
      if (!o) return { orderId, ok: false, errors: ['Không tìm thấy đơn'], warnings: [] }
      const { payload, errors, warnings } = buildVtpOrderPayload(o, cfg)
      if (o.vtp?.creating) errors.push('Đơn đang được xử lý')
      return {
        ...head(o), ok: !errors.length, errors, warnings,
        summary: { receiver: payload.RECEIVER_FULLNAME, phone: payload.RECEIVER_PHONE, address: payload.RECEIVER_ADDRESS, cod: payload.MONEY_COLLECTION, product: payload.PRODUCT_NAME, orderNumber: payload.ORDER_NUMBER },
      }
    })
  }

  return runEach(orderIds, (orderId) =>
    withLock(orderId, { shippingTrackingCode: NO_TRACKING }, async (o) => {
      const { payload, errors, warnings } = buildVtpOrderPayload(o, cfg)
      if (errors.length) return { ...head(o), ok: false, message: errors.join('; ') }
      let data
      try {
        data = await vtpCreateOrder(payload)
      } catch (err) {
        await CustomerRequest.updateOne({ id: o.id }, { $set: { 'vtp.lastError': err.message } })
        return { ...head(o), ok: false, message: err.message }
      }
      const code = String(data?.ORDER_NUMBER || '').trim()
      if (!code) return { ...head(o), ok: false, message: 'VTP không trả mã vận đơn' }
      const fee = Number(data.MONEY_TOTAL) || 0
      const set = {
        shippingProvider: 'viettel_post', shippingTrackingCode: code, shippingStatus: 'booking',
        'vtp.mode': 'draft', 'vtp.attempt': (Number(o.vtp?.attempt) || 0) + 1, 'vtp.createdAt': new Date(),
        'vtp.moneyTotal': fee, 'vtp.lastError': '',
      }
      if (Number(data.KPI_HT)) set['vtp.kpiHours'] = Number(data.KPI_HT)
      if (!o.actualShippingFee && fee) set.actualShippingFee = fee
      await CustomerRequest.updateOne({ id: o.id }, { $set: set })
      const res = { ...head(o), ok: true, trackingCode: code, fee, warnings }
      if (mode === 'confirm') {
        try {
          await approve({ ...o, shippingTrackingCode: code, shippingStatus: 'booking' })
        } catch (err) {
          res.message = `Đã tạo đơn nháp ${code} nhưng duyệt thất bại: ${err.message}`
        }
      }
      return res
    }),
  )
}

export async function confirmOrders({ orderIds }) {
  return runEach(orderIds, (orderId) =>
    withLock(orderId, { shippingTrackingCode: { $nin: ['', null] }, 'vtp.mode': 'draft', shippingStatus: { $in: ['pending', 'booking'] } }, async (o) => {
      await approve(o)
      return { ...head(o), ok: true, trackingCode: o.shippingTrackingCode }
    }),
  )
}

export async function cancelOrders({ orderIds, note = '' }) {
  return runEach(orderIds, (orderId) =>
    withLock(orderId, { shippingTrackingCode: { $nin: ['', null] }, shippingStatus: { $in: ['pending', 'booking', 'booked'] } }, async (o) => {
      await vtpUpdateOrder(4, o.shippingTrackingCode, note)
      await syncOrderStockChange({ previousShippingStatus: o.shippingStatus, nextShippingStatus: 'pending', previousItems: o.items, nextItems: o.items, confirmNegativeStock: true, confirmColorFallback: true })
      const set = { shippingStatus: 'pending', shippingTrackingCode: '', 'vtp.mode': 'cancelled' }
      if (o.vtp?.moneyTotal && o.actualShippingFee === o.vtp.moneyTotal) set.actualShippingFee = 0
      await CustomerRequest.updateOne({ id: o.id }, { $set: set, $push: { 'vtp.cancelledCodes': o.shippingTrackingCode } })
      return { ...head(o), ok: true, trackingCode: o.shippingTrackingCode }
    }),
  )
}

export async function printOrders({ orderIds, size }) {
  const settings = await getVtpSettings()
  const docs = await CustomerRequest.find({ id: { $in: orderIds }, ...ACTIVE_ORDER_FILTER }).select('id invoiceCode shippingTrackingCode').lean()
  const withCode = docs.filter((d) => d.shippingTrackingCode)
  if (!withCode.length) throw new Error('Không đơn nào có mã vận đơn')
  const url = await vtpPrintUrl(withCode.map((d) => d.shippingTrackingCode), { size: size || settings.labelSize, showPostage: settings.showPostage !== false })
  return { url, printed: withCode.length, skipped: orderIds.length - withCode.length }
}

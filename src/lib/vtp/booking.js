import 'server-only'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../../legacy-api/models/CustomerRequest.js'
import { VtpSettings } from '../../legacy-api/models/VtpSettings.js'
import { syncOrderStockChange } from '../../legacy-api/utils/orderStock.js'
import { recordOrderEvents } from '../../legacy-api/services/orderHistory.js'
import { bookOne, cancelOne, prepareOrder } from './bookingCore.js'
import { vtpCancelOrder, vtpCreateOrder, vtpPrintUrl, vtpResolve } from './orders.js'

const BY = 'VTP'
const NO_TRACKING = { $in: ['', null] }
const deps = {
  vtp: { resolve: vtpResolve, create: vtpCreateOrder, cancel: vtpCancelOrder },
  stock: syncOrderStockChange,
  update: (id, set, push) => CustomerRequest.updateOne({ id }, push ? { $set: set, $push: push } : { $set: set }),
}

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

/** Kho của đơn này ghi lịch sử theo orderId, người thực hiện 'VTP'. */
const depsFor = (orderId, by) => ({ ...deps, stock: (args) => syncOrderStockChange({ ...args, orderId, by }) })

const head = (o) => ({ orderId: o.id, invoiceCode: o.invoiceCode })

export async function createOrders({ orderIds, mode = 'confirm', senderId, validateOnly = false, onlyDraft = false }) {
  const settings = await getVtpSettings()
  const cfgFor = (o) => ({ ...settings, sender: pickSender(settings, senderId || (onlyDraft ? o.vtp?.senderId : '')) })

  if (validateOnly) {
    const docs = await CustomerRequest.find({ id: { $in: orderIds }, ...ACTIVE_ORDER_FILTER }).lean()
    const byId = new Map(docs.map((d) => [d.id, d]))
    return runEach(orderIds, async (orderId) => {
      const o = byId.get(orderId)
      if (!o) return { orderId, ok: false, errors: ['Không tìm thấy đơn'], warnings: [] }
      const { payload, errors, warnings, estimate } = await prepareOrder(o, cfgFor(o), deps)
      if (o.vtp?.creating) errors.push('Đơn đang được xử lý')
      return {
        ...head(o), ok: !errors.length, errors, warnings,
        summary: { receiver: payload.RECEIVER_FULLNAME, phone: payload.RECEIVER_PHONE, address: payload.RECEIVER_ADDRESS, cod: payload.MONEY_COLLECTION, product: payload.PRODUCT_NAME, orderNumber: payload.ORDER_NUMBER },
        estimate: estimate && { fee: estimate.fee, time: estimate.time, resolvedAddress: estimate.receiverText },
      }
    })
  }

  const extra = { shippingTrackingCode: NO_TRACKING, ...(onlyDraft ? { 'vtp.mode': 'draft', shippingStatus: 'booking' } : {}) }
  return runEach(orderIds, async (orderId) => {
    const result = await withLock(orderId, extra, (o) => bookOne(o, cfgFor(o), mode, depsFor(orderId, BY)))
    if (result.ok) {
      const note = result.draft ? 'Lưu nháp lên đơn VTP' : `Lên đơn VTP${result.fee ? ` (cước ${result.fee}đ)` : ''}`
      await recordOrderEvents(orderId, [{ type: 'vtp', to: result.trackingCode || '', note }], BY)
    }
    return result
  })
}

/** Gửi đơn nháp (web) lên VTP = tạo đơn thật. */
export const confirmOrders = ({ orderIds }) => createOrders({ orderIds, mode: 'confirm', onlyDraft: true })

export async function cancelOrders({ orderIds, note = '' }) {
  const hasCodeOrDraft = { $or: [{ shippingTrackingCode: { $nin: ['', null] } }, { 'vtp.mode': 'draft' }] }
  return runEach(orderIds, (orderId) =>
    withLock(orderId, { ...hasCodeOrDraft, shippingStatus: { $in: ['pending', 'booking', 'booked'] } }, (o) => cancelOne(o, note, depsFor(orderId, BY))).then(async (result) => {
      if (result.ok) {
        const text = result.draft ? 'Hủy đơn nháp VTP' : 'Hủy đơn VTP'
        await recordOrderEvents(orderId, [{ type: 'vtp', from: result.trackingCode || '', note: text }], BY)
      }
      return result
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

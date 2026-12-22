// Logic lên đơn / hủy đơn VTP cho MỘT đơn; I/O truyền qua `deps` để test bằng mock (không import server-only).
import { buildVtpOrderPayload } from './orderPayload.js'

const head = (o) => ({ orderId: o.id, invoiceCode: o.invoiceCode })
const BOOK_STOCK = { confirmNegativeStock: true, confirmColorFallback: true } // đơn thật đã tạo trên VTP nên cho kho âm

/**
 * Kiểm tra đơn + resolve địa chỉ (read-only) + ước tính cước.
 * deps.vtp.resolve(...). → { payload, errors, warnings, estimate }
 */
export async function prepareOrder(o, cfg, deps) {
  const first = buildVtpOrderPayload(o, cfg)
  const { errors, warnings } = first
  if (errors.length) return { ...first, estimate: null }
  const p = first.payload
  let r
  try {
    r = await deps.vtp.resolve({
      senderAddress: p.SENDER_ADDRESS, receiverAddress: p.RECEIVER_ADDRESS, weight: p.PRODUCT_WEIGHT, price: p.PRODUCT_PRICE,
      cod: p.MONEY_COLLECTION, service: p.ORDER_SERVICE, serviceAdd: p.ORDER_SERVICE_ADD,
    })
  } catch (err) {
    // VTP trả tiếng Anh khi không hiểu địa chỉ ("Price does not apply to this itinerary!").
    const reason = /itinerary|price does not apply/i.test(String(err.message))
      ? "VTP không nhận diện được địa chỉ, sửa địa chỉ chi tiết hơn (số nhà, phường/xã, quận/huyện, tỉnh)"
      : `Không báo giá được: ${err.message}`
    return { ...first, errors: [reason], estimate: null }
  }
  const second = buildVtpOrderPayload(o, cfg, r.receiverIds)
  const svc = r.services.find((s) => s.code === p.ORDER_SERVICE)
  if (!second.errors.length && !svc) second.errors.push(`Dịch vụ ${p.ORDER_SERVICE} không khả dụng cho tuyến này`)
  return { ...second, estimate: { fee: svc?.fee || 0, time: svc?.time || '', receiverIds: r.receiverIds, receiverText: r.receiverText } }
}

/** mode 'draft': chỉ lưu web (không tạo đơn VTP). 'confirm': tạo đơn thật trên VTP + trừ kho. */
export async function bookOne(o, cfg, mode, deps) {
  const { payload, errors, warnings, estimate } = await prepareOrder(o, cfg, deps)
  if (errors.length) return { ...head(o), ok: false, message: errors.join('; ') }

  if (mode === 'draft') {
    await deps.update(o.id, {
      shippingStatus: 'booking', 'vtp.mode': 'draft', 'vtp.estimatedFee': estimate.fee, 'vtp.receiverIds': estimate.receiverIds,
      'vtp.senderId': cfg.sender.id, 'vtp.lastError': '',
    })
    return { ...head(o), ok: true, draft: true, fee: estimate.fee, warnings }
  }

  let data
  try {
    data = await deps.vtp.create(payload)
  } catch (err) {
    await deps.update(o.id, { 'vtp.lastError': err.message })
    return { ...head(o), ok: false, message: err.message }
  }
  const code = String(data?.ORDER_NUMBER || '').trim()
  if (!code) return { ...head(o), ok: false, message: 'VTP không trả mã vận đơn' }
  const fee = Number(data.MONEY_TOTAL) || 0
  // Lưu mã trước (đơn thật đã tồn tại trên VTP), rồi mới trừ kho + chuyển 'booked'.
  const set = {
    shippingProvider: 'viettel_post', shippingTrackingCode: code, shippingStatus: 'booking', 'vtp.mode': 'sent',
    'vtp.attempt': (Number(o.vtp?.attempt) || 0) + 1, 'vtp.createdAt': new Date(), 'vtp.moneyTotal': fee, 'vtp.lastError': '',
  }
  if (Number(data.KPI_HT)) set['vtp.kpiHours'] = Number(data.KPI_HT)
  if (!o.actualShippingFee && fee) set.actualShippingFee = fee
  await deps.update(o.id, set)
  const res = { ...head(o), ok: true, trackingCode: code, fee, warnings }
  const stock = { previousShippingStatus: 'booking', nextShippingStatus: 'booked', previousItems: o.items, nextItems: o.items, ...BOOK_STOCK }
  try {
    await deps.stock(stock)
    try {
      await deps.update(o.id, { shippingStatus: 'booked', 'vtp.confirmedAt': new Date() })
    } catch (err) {
      await deps.stock({ ...stock, previousShippingStatus: 'booked', nextShippingStatus: 'booking' }).catch(() => null)
      throw err
    }
  } catch (err) {
    res.message = `Đã tạo đơn ${code} trên VTP nhưng trừ kho/cập nhật trạng thái thất bại: ${err.message}`
  }
  return res
}

/** Đơn nháp (chưa có mã) chỉ revert về pending, không gọi VTP. */
export async function cancelOne(o, note, deps) {
  const code = o.shippingTrackingCode
  if (!code) {
    await deps.update(o.id, { shippingStatus: 'pending', 'vtp.mode': 'cancelled' })
    return { ...head(o), ok: true, draft: true }
  }
  await deps.vtp.cancel(code, note)
  await deps.stock({ previousShippingStatus: o.shippingStatus, nextShippingStatus: 'pending', previousItems: o.items, nextItems: o.items, ...BOOK_STOCK })
  const set = { shippingStatus: 'pending', shippingTrackingCode: '', 'vtp.mode': 'cancelled' }
  if (o.vtp?.moneyTotal && o.actualShippingFee === o.vtp.moneyTotal) set.actualShippingFee = 0
  await deps.update(o.id, set, { 'vtp.cancelledCodes': code })
  return { ...head(o), ok: true, trackingCode: code }
}

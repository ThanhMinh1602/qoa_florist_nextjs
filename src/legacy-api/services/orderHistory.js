import { OrderEvent } from '../models/OrderEvent.js'

const clip = (value, max = 500) => String(value ?? '').slice(0, max)

/**
 * Ghi sự kiện nhật ký cho đơn. Best-effort: lỗi chỉ log, không ném.
 * @param {string} orderId
 * @param {{type: string, from?: any, to?: any, note?: string}[]} events
 * @param {string} by
 */
export async function recordOrderEvents(orderId, events, by = '') {
  if (!orderId || !events?.length) return
  try {
    const at = new Date()
    await OrderEvent.insertMany(
      events.map((event) => ({
        orderId,
        at,
        by: clip(by, 80),
        type: event.type,
        from: clip(event.from),
        to: clip(event.to),
        note: clip(event.note),
      })),
      { ordered: false },
    )
  } catch (error) {
    console.warn('order event write failed', orderId, error?.message)
  }
}

/** Cùng một sự kiện cho nhiều đơn (xóa / khôi phục hàng loạt). */
export async function recordOrderEventForMany(orderIds, event, by = '') {
  await Promise.all(orderIds.map((id) => recordOrderEvents(id, [event], by)))
}

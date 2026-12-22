import { randomUUID } from 'node:crypto'
import { buildAlerts, LATE_LOOKBACK_DAYS } from '../../lib/alert-rules.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { Notification } from '../models/Notification.js'
import { Product } from '../models/Product.js'
import { vnDate, vnIsoDate, vnParts } from '../utils/vnDate.js'

const MAX_ALERTS_PER_SWEEP = 200

/**
 * Quét và tạo thông báo cảnh báo. Idempotent: khóa (type, referenceId, ngày VN) unique
 * → chạy nhiều lần / nhiều instance trong ngày không tạo trùng.
 */
export async function runAlertSweep(now = new Date()) {
  const p = vnParts(now)
  const [orders, products] = await Promise.all([
    CustomerRequest.find({
      ...ACTIVE_ORDER_FILTER,
      status: { $ne: 'cancelled' },
      shippingStatus: { $in: ['pending', 'booking'] },
      shipDate: { $gte: vnDate(p.y, p.m, p.d - LATE_LOOKBACK_DAYS), $lt: vnDate(p.y, p.m, p.d + 1) },
    })
      .select('id invoiceCode customerName shipDate shippingStatus status shippingTrackingCode')
      .lean(),
    Product.find({ deletedAt: null, active: true }).select('id name stock minStock colors active').lean(),
  ])

  const day = vnIsoDate(now)
  const alerts = buildAlerts({ orders, products, now }).slice(0, MAX_ALERTS_PER_SWEEP)
  let created = 0
  for (const alert of alerts) {
    try {
      const result = await Notification.updateOne(
        { dedupeKey: `${alert.type}:${alert.referenceId}:${day}` },
        {
          $setOnInsert: {
            id: randomUUID(),
            type: alert.type,
            title: alert.title,
            body: alert.body,
            referenceId: alert.referenceId,
            read: false,
            createdAt: now,
          },
        },
        { upsert: true },
      )
      if (result.upsertedCount) created += 1
    } catch (error) {
      if (error?.code !== 11000) throw error // race giữa 2 instance: bản kia đã tạo
    }
  }
  return { checked: alerts.length, created }
}

/** Throttle trong bộ nhớ: tối đa 1 lần / intervalMs; không bao giờ ném lỗi. */
export function createSweepThrottle(run, intervalMs, clock = Date.now) {
  let lastRun = 0
  let inFlight = null
  return async function maybeRun() {
    const now = clock()
    if (inFlight) return inFlight
    if (lastRun && now - lastRun < intervalMs) return null
    lastRun = now
    inFlight = Promise.resolve()
      .then(() => run(new Date(now)))
      .catch((error) => {
        console.warn('alert sweep failed', error?.message)
        return null
      })
      .finally(() => {
        inFlight = null
      })
    return inFlight
  }
}

export const maybeRunAlertSweep = createSweepThrottle(runAlertSweep, 10 * 60 * 1000)

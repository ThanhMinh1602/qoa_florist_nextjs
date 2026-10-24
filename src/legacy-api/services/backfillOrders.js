import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { fallbackInvoiceCode, parseFlexibleDate } from '../utils/normalizeOrder.js'
import { logger } from '../utils/logger.js'

async function uniqueLegacyInvoiceCode(id) {
  const compact = String(id || '')
    .replace(/-/g, '')
    .toUpperCase()
  const candidates = [compact.slice(0, 8), compact.slice(0, 12), compact, `L.${compact.slice(0, 8)}`]
  for (const code of candidates) {
    if (!code) continue
    const taken = await CustomerRequest.exists({ invoiceCode: code })
    if (!taken) return code
  }
  return fallbackInvoiceCode(id) || compact
}

/** Bổ sung field mới cho đơn cũ, không đụng đơn đã có dữ liệu. */
export async function backfillLegacyOrders() {
  const filter = {
    ...ACTIVE_ORDER_FILTER,
    $or: [
      { invoiceCode: { $exists: false } },
      { invoiceCode: null },
      { invoiceCode: '' },
      { shipDate: null },
      { shipDate: { $exists: false } },
      { orderDate: null },
      { orderDate: { $exists: false } },
    ],
  }

  const cursor = CustomerRequest.find(filter)
    .select({
      id: 1,
      invoiceCode: 1,
      shipDate: 1,
      orderDate: 1,
      createdAt: 1,
      deliveryDate: 1,
      deliveryTimeSlot: 1,
    })
    .lean()
    .cursor()

  let updated = 0
  for await (const doc of cursor) {
    const $set = {}
    if (!doc.invoiceCode) {
      $set.invoiceCode = await uniqueLegacyInvoiceCode(doc.id)
    }
    if (!doc.orderDate && doc.createdAt) {
      $set.orderDate = doc.createdAt
    }
    if (!doc.shipDate) {
      const parsed = parseFlexibleDate(doc.deliveryDate || doc.deliveryTimeSlot)
      if (parsed) $set.shipDate = parsed
    }
    if (Object.keys($set).length === 0) continue
    await CustomerRequest.updateOne({ id: doc.id, ...ACTIVE_ORDER_FILTER }, { $set })
    updated += 1
  }

  if (updated) {
    logger.info({ updated }, 'Backfilled legacy orders')
  }
  return { updated }
}

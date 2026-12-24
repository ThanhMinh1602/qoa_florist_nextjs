import { vnDateStrict, vnParts } from './vnDate.js'

const STATUS_VALUES = ['pending', 'waiting_stock', 'arranging', 'ready', 'done', 'reviewed', 'cancelled']
const SHIPPING_VALUES = ['pending', 'booking', 'booked', 'shipping', 'delivered', 'delivery_failed', 'returned', 'redelivery', 'cancelled']
const PAYMENT_VALUES = ['unpaid', 'deposit', 'paid']

export function fallbackInvoiceCode(id) {
  const compact = String(id || '')
    .replace(/-/g, '')
    .toUpperCase()
  return compact.slice(0, 8) || ''
}

export function parseFlexibleDate(value) {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  const raw = String(value).trim()
  if (!raw) return null

  // Chỉ ngày (hoặc giờ không kèm múi giờ) → ngày lịch VN; có Z/offset → đúng instant đó.
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](.*))?$/)
  if (iso && (!iso[4] || !/(Z|[+-]\d{2}:?\d{2})$/i.test(iso[4]))) {
    return vnDateStrict(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  }

  // dd/mm/yyyy, d/m/yyyy; d/m (không năm) = năm hiện tại theo lịch VN.
  const dmy = raw.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{4}))?$/)
  if (dmy) {
    return vnDateStrict(dmy[3] ? Number(dmy[3]) : vnParts().y, Number(dmy[2]), Number(dmy[1])) || null
  }

  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function toIsoSafe(value) {
  const date = parseFlexibleDate(value)
  if (!date) return null
  try {
    return date.toISOString()
  } catch {
    return null
  }
}

export function normalizeOrderItems(items) {
  if (!Array.isArray(items)) return []
  return items.map((item) => ({
    productId: item?.productId || '',
    productName: String(item?.productName || item?.name || '').trim() || 'Sản phẩm',
    quantity: Math.max(1, Number(item?.quantity) || 1),
    unitPrice: Math.max(0, Number(item?.unitPrice) || 0),
    unitCost: Math.max(0, Number(item?.unitCost) || 0),
    color: String(item?.color || '').trim(),
    note: String(item?.note || '').trim(),
  }))
}

function pickStatus(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback
}

/** Chuẩn hóa đơn cũ → shape hiện tại, không làm vỡ khi thiếu field. */
export function serializeOrder(doc) {
  if (!doc || typeof doc !== 'object') return doc

  const invoiceCode = String(doc.invoiceCode || fallbackInvoiceCode(doc.id) || '')
    .trim()
    .toUpperCase()
  const customerName = String(doc.customerName || '').trim()
  const status = pickStatus(doc.status, STATUS_VALUES, 'pending')
  const shippingStatus = pickStatus(doc.shippingStatus, SHIPPING_VALUES, 'pending')
  const isCancelled = status === 'cancelled' || shippingStatus === 'cancelled'

  return {
    ...doc,
    invoiceCode,
    customerName,
    customerPhone: String(doc.customerPhone || '').trim(),
    deliveryRecipientName: String(doc.deliveryRecipientName || customerName || '').trim(),
    deliveryPhone: String(doc.deliveryPhone || doc.customerPhone || '').trim(),
    deliveryAddress: String(doc.deliveryAddress || '').trim(),
    deliveryDate: String(doc.deliveryDate || '').trim(),
    deliveryTimeSlot: String(doc.deliveryTimeSlot || '').trim(),
    deliveryNote: String(doc.deliveryNote || '').trim(),
    note: String(doc.note || '').trim(),
    items: normalizeOrderItems(doc.items),
    addOnItems: Array.isArray(doc.addOnItems)
      ? doc.addOnItems.map((item) => ({
        name: String(item.name || '').trim(),
        amount: Number(item.amount) || 0,
        quantity: Math.max(1, Math.trunc(Number(item.quantity) || 1)),
        cost: Math.max(0, Number(item.cost) || 0),
        ...(item.accessoryId ? { accessoryId: String(item.accessoryId) } : {}),
      }))
      : [],
    orderDate: toIsoSafe(doc.orderDate || doc.createdAt),
    shipDate:
      toIsoSafe(doc.shipDate) ||
      toIsoSafe(doc.deliveryDate) ||
      toIsoSafe(doc.deliveryTimeSlot) ||
      null,
    createdAt: toIsoSafe(doc.createdAt),
    deletedAt: toIsoSafe(doc.deletedAt) || null,
    status: isCancelled ? 'cancelled' : status,
    shippingStatus: isCancelled ? 'cancelled' : shippingStatus,
    paymentStatus: pickStatus(doc.paymentStatus, PAYMENT_VALUES, 'unpaid'),
    addOnAmount: Math.max(0, Number(doc.addOnAmount) || 0),
    productsTotal: Math.max(0, Number(doc.productsTotal) || 0),
    subtotal: Math.max(0, Number(doc.subtotal) || 0),
    deposit: Math.max(0, Number(doc.deposit) || 0),
    shippingFee: Math.max(0, Number(doc.shippingFee) || 0),
    actualShippingFee: Math.max(0, Number(doc.actualShippingFee) || 0),
    incidentalAmount: Math.max(0, Number(doc.incidentalAmount) || 0),
    codAmount: Number(doc.codAmount) || 0,
    paidAmount: Math.max(0, Number(doc.paidAmount) || 0),
    monthEndChecked: Boolean(doc.monthEndChecked),
  }
}

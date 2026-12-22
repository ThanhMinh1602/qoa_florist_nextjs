// Quy tắc cảnh báo tự động (thuần, không DB) — runAlertSweep gọi buildAlerts rồi ghi Notification.
import { vnDate, vnParts, vnStartOfDay } from '../legacy-api/utils/vnDate.js'

/** Trễ ship chỉ xét đơn trong N ngày gần đây (đơn tồn từ lâu không spam mỗi ngày). */
export const LATE_LOOKBACK_DAYS = 14
const OPEN_SHIPPING = new Set(['pending', 'booking'])

export function productStockTotal(product) {
  const colors = Array.isArray(product?.colors) ? product.colors : []
  if (colors.length) return colors.reduce((sum, color) => sum + (Number(color?.stock) || 0), 0)
  return Number(product?.stock) || 0
}

/** Danh sách "sắp hết": tồn ≤ ngưỡng hoặc âm kho. */
export function isLowStock(product) {
  const stock = productStockTotal(product)
  return stock < 0 || stock <= (Number(product?.minStock) || 0)
}

/** Mức thiếu so với ngưỡng (lớn = thiếu nhiều) để sắp xếp. */
export const lowStockShortBy = (product) => (Number(product?.minStock) || 0) - productStockTotal(product)

/** Cảnh báo chỉ khi đã đặt ngưỡng (>0) hoặc âm kho; SP hết hàng nhưng không đặt ngưỡng thì không báo. */
export const shouldAlertLowStock = (product) =>
  productStockTotal(product) < 0 || ((Number(product?.minStock) || 0) > 0 && isLowStock(product))

const dayMonth = (date) => {
  const p = vnParts(date)
  return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}`
}

/**
 * @returns {{type: string, referenceId: string, title: string, body: string}[]}
 */
export function buildAlerts({ orders = [], products = [], now = new Date() }) {
  const today = vnStartOfDay(now)
  const p = vnParts(now)
  const tomorrow = vnDate(p.y, p.m, p.d + 1)
  const lookback = vnDate(p.y, p.m, p.d - LATE_LOOKBACK_DAYS)
  const alerts = []

  for (const order of orders) {
    if (order.status === 'cancelled' || !OPEN_SHIPPING.has(order.shippingStatus || 'pending')) continue
    if (!order.shipDate) continue
    const ship = new Date(order.shipDate)
    if (Number.isNaN(ship.getTime())) continue
    const label = order.invoiceCode || order.id
    const who = order.customerName || ''
    if (ship < today && ship >= lookback) {
      alerts.push({
        type: 'ship_late',
        referenceId: order.id,
        title: `Trễ ship: ${label}`,
        body: `${who} — hẹn ship ${dayMonth(ship)} nhưng chưa ${order.shippingStatus === 'booking' ? 'chốt đơn' : 'lên đơn'}.`,
      })
    } else if (ship >= today && ship < tomorrow && !String(order.shippingTrackingCode || '').trim()) {
      alerts.push({
        type: 'ship_no_tracking',
        referenceId: order.id,
        title: `Chưa lên đơn hôm nay: ${label}`,
        body: `${who} — ship hôm nay (${dayMonth(ship)}) nhưng chưa có mã vận đơn.`,
      })
    }
  }

  // Gộp: nhiều SP âm kho/sắp hết chỉ thành 1 thông báo mỗi ngày (tránh spam chuông).
  const low = products
    .filter((p) => p.active !== false && !p.deletedAt && shouldAlertLowStock(p))
    .map((p) => ({ product: p, stock: productStockTotal(p) }))
  if (low.length === 1) {
    const { product, stock } = low[0]
    alerts.push({
      type: 'low_stock',
      referenceId: product.id,
      title: stock < 0 ? `Âm kho: ${product.name}` : `Sắp hết hàng: ${product.name}`,
      body: stock < 0 ? `Tồn ${stock}.` : `Còn ${stock} (ngưỡng báo ${Number(product.minStock) || 0}).`,
    })
  } else if (low.length > 1) {
    const negative = low.filter((x) => x.stock < 0).length
    alerts.push({
      type: 'low_stock',
      referenceId: 'summary',
      title: `${low.length} sản phẩm cần nhập hàng`,
      body: `${negative} âm kho, ${low.length - negative} sắp hết: ${low.slice(0, 5).map((x) => x.product.name).join(', ')}${low.length > 5 ? '…' : ''}`,
    })
  }
  return alerts
}

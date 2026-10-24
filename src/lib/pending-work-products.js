import { suggestOrderShipDate, vietnamDateOnly } from './order-ship-date.js'

/** Đã làm xong (không còn trong hàng chờ làm) */
const FINISHED_PRODUCTION = new Set(['ready', 'done'])
/** Đã ship / kết thúc giao */
const FINISHED_SHIPPING = new Set(['delivered', 'returned', 'delivery_failed', 'cancelled'])

function normalizeName(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

/** Hộp / box — theo tên sản phẩm (không có field riêng trên catalog). */
export function isBoxProductName(name) {
  const text = normalizeName(name)
  if (!text) return false
  return /(^|\s)(hop|box)(\s|$)/.test(text) || text.includes('hop hoa') || text.startsWith('hop')
}

function isPendingWorkOrder(order) {
  if (!order) return false
  if (order.status === 'cancelled' || order.shippingStatus === 'cancelled') return false
  if (FINISHED_PRODUCTION.has(order.status)) return false
  if (FINISHED_SHIPPING.has(order.shippingStatus)) return false
  return true
}

function workDate(order) {
  return (
    vietnamDateOnly(order.shipDate) ||
    vietnamDateOnly(order.deliveryDate) ||
    suggestOrderShipDate(order.orderDate || order.createdAt, order.deliveryDate) ||
    ''
  )
}

function productLineKey(productId, productName, color, note) {
  return [productId || productName, color || '', note || ''].join('||')
}

function addOnLineKey(name) {
  return normalizeName(name) || name
}

/**
 * Sản phẩm còn cần làm (chưa ready/done) và chưa ship.
 * Gom theo ngày; tách theo màu + ghi chú SP; kèm phụ kiện thêm.
 */
export function buildPendingWorkProducts(orders = []) {
  const pendingOrders = orders.filter(isPendingWorkOrder)
  let totalQuantity = 0
  let boxQuantity = 0
  const byDateMap = new Map()

  for (const order of pendingOrders) {
    const dateKey = workDate(order) || ''
    if (!byDateMap.has(dateKey)) {
      byDateMap.set(dateKey, { products: new Map(), addOns: new Map() })
    }
    const dayBucket = byDateMap.get(dateKey)

    for (const item of order.items || []) {
      const quantity = Math.max(1, Number(item.quantity) || 1)
      const productName = String(item.productName || 'Sản phẩm').trim() || 'Sản phẩm'
      const productId = String(item.productId || '').trim()
      const color = String(item.color || '').trim()
      const note = String(item.note || '').trim()
      const key = productLineKey(productId, productName, color, note)
      const isBox = isBoxProductName(productName)

      totalQuantity += quantity
      if (isBox) boxQuantity += quantity

      const prev = dayBucket.products.get(key) || {
        productId,
        productName,
        color,
        note,
        quantity: 0,
        isBox,
      }
      prev.quantity += quantity
      prev.isBox = prev.isBox || isBox
      dayBucket.products.set(key, prev)
    }

    for (const addOn of order.addOnItems || []) {
      const name = String(addOn?.name || '').trim()
      if (!name) continue
      const key = addOnLineKey(name)
      const prev = dayBucket.addOns.get(key) || {
        name,
        quantity: 0,
        amount: 0,
      }
      prev.quantity += 1
      prev.amount += Number(addOn?.amount) || 0
      dayBucket.addOns.set(key, prev)
    }
  }

  const byDate = [...byDateMap.entries()]
    .map(([date, dayBucket]) => {
      const products = [...dayBucket.products.values()].sort(
        (left, right) => right.quantity - left.quantity
          || left.productName.localeCompare(right.productName, 'vi')
          || left.color.localeCompare(right.color, 'vi'),
      )
      const addOns = [...dayBucket.addOns.values()].sort(
        (left, right) => right.quantity - left.quantity || left.name.localeCompare(right.name, 'vi'),
      )
      return {
        date,
        totalQuantity: products.reduce((sum, item) => sum + item.quantity, 0),
        boxQuantity: products.filter((item) => item.isBox).reduce((sum, item) => sum + item.quantity, 0),
        products,
        addOns,
      }
    })
    .filter((day) => day.products.length || day.addOns.length)
    .sort((left, right) => {
      if (!left.date && right.date) return 1
      if (left.date && !right.date) return -1
      return left.date.localeCompare(right.date)
    })

  return {
    totalQuantity,
    boxQuantity,
    orderCount: pendingOrders.length,
    byDate,
  }
}

function summarizeByDate(byDate) {
  return {
    totalQuantity: byDate.reduce((sum, day) => sum + day.totalQuantity, 0),
    boxQuantity: byDate.reduce((sum, day) => sum + day.boxQuantity, 0),
    dayCount: byDate.length,
    byDate,
  }
}

/**
 * Lọc bảng tồn cần làm: theo khoảng ngày, loại (hộp), và tên sản phẩm / phụ kiện.
 */
export function filterPendingWorkProducts(pendingWork, filters = {}) {
  const from = String(filters.from || '').trim()
  const to = String(filters.to || '').trim()
  const kind = filters.kind === 'box' || filters.kind === 'other' ? filters.kind : 'all'
  const query = normalizeName(filters.q)

  const byDate = (pendingWork?.byDate || [])
    .map((day) => {
      const date = day.date || ''
      if (from && (!date || date < from)) return null
      if (to && (!date || date > to)) return null

      const products = (day.products || []).filter((product) => {
        if (kind === 'box' && !product.isBox) return false
        if (kind === 'other' && product.isBox) return false
        if (!query) return true
        const haystack = normalizeName([product.productName, product.color, product.note].filter(Boolean).join(' '))
        return haystack.includes(query)
      })

      const addOns = kind === 'box'
        ? []
        : (day.addOns || []).filter((item) => {
          if (!query) return true
          return normalizeName(item.name).includes(query)
        })

      if (!products.length && !addOns.length) return null

      return {
        date,
        products,
        addOns,
        totalQuantity: products.reduce((sum, item) => sum + item.quantity, 0),
        boxQuantity: products.filter((item) => item.isBox).reduce((sum, item) => sum + item.quantity, 0),
      }
    })
    .filter(Boolean)

  return summarizeByDate(byDate)
}

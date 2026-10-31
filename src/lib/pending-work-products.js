import { suggestOrderShipDate, vietnamDateOnly } from './order-ship-date.js'

/**
 * Quy tắc chuẩn «Sản phẩm cần làm»:
 * - Chỉ đơn Chưa giao / Đang lên đơn (chưa trừ khỏi danh sách).
 * - Đã lên đơn · Đang giao · Đã giao · Trả hàng · Giao thất bại · Hủy → trừ ra.
 * - Kho: Chưa giao / Đang lên đơn chưa động tới kho; từ Đã lên đơn mới trừ tồn.
 * - Số SP = tổng quantity — không phải 1 đơn = 1 SP.
 * - Phụ kiện thêm hiển thị riêng, không cộng vào «X SP».
 */

/** Còn trong hàng «cần làm» — chưa trừ. */
const PENDING_WORK_SHIPPING = new Set(['pending', 'booking'])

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

export function isPendingWorkOrder(order) {
  if (!order) return false
  if (order.status === 'cancelled') return false
  const shipping = String(order.shippingStatus || 'pending').trim() || 'pending'
  if (shipping === 'cancelled') return false
  return PENDING_WORK_SHIPPING.has(shipping)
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

function uniqueIds(lists = []) {
  const set = new Set()
  for (const list of lists) {
    for (const id of list || []) {
      if (id) set.add(String(id))
    }
  }
  return [...set]
}

/**
 * Sản phẩm trong đơn chưa tới «đã giao trở lên».
 * Gom theo ngày giao; tách theo màu + ghi chú SP; kèm phụ kiện thêm.
 */
export function buildPendingWorkProducts(orders = []) {
  const pendingOrders = orders.filter(isPendingWorkOrder)
  let totalQuantity = 0
  let boxQuantity = 0
  let addOnQuantity = 0
  const byDateMap = new Map()

  for (const order of pendingOrders) {
    const orderId = String(order.id || order._id || '')
    const dateKey = workDate(order) || ''
    if (!byDateMap.has(dateKey)) {
      byDateMap.set(dateKey, { products: new Map(), addOns: new Map(), orderIds: new Set() })
    }
    const dayBucket = byDateMap.get(dateKey)
    if (orderId) dayBucket.orderIds.add(orderId)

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
        orderIds: new Set(),
      }
      prev.quantity += quantity
      prev.isBox = prev.isBox || isBox
      if (orderId) prev.orderIds.add(orderId)
      dayBucket.products.set(key, prev)
    }

    for (const addOn of order.addOnItems || []) {
      const name = String(addOn?.name || '').trim()
      if (!name) continue
      const key = addOnLineKey(name)
      const quantity = Math.max(1, Math.trunc(Number(addOn?.quantity) || 1))
      const unitAmount = Number(addOn?.amount) || 0
      addOnQuantity += quantity
      const prev = dayBucket.addOns.get(key) || {
        name,
        quantity: 0,
        amount: 0,
        orderIds: new Set(),
      }
      prev.quantity += quantity
      prev.amount += unitAmount * quantity
      if (orderId) prev.orderIds.add(orderId)
      dayBucket.addOns.set(key, prev)
    }
  }

  const byDate = [...byDateMap.entries()]
    .map(([date, dayBucket]) => {
      const products = [...dayBucket.products.values()]
        .map((product) => ({
          productId: product.productId,
          productName: product.productName,
          color: product.color,
          note: product.note,
          quantity: product.quantity,
          isBox: product.isBox,
          orderIds: [...product.orderIds],
          orderCount: product.orderIds.size,
        }))
        .sort(
          (left, right) => right.quantity - left.quantity
            || left.productName.localeCompare(right.productName, 'vi')
            || left.color.localeCompare(right.color, 'vi'),
        )
      const addOns = [...dayBucket.addOns.values()]
        .map((item) => ({
          name: item.name,
          quantity: item.quantity,
          amount: item.amount,
          orderIds: [...item.orderIds],
          orderCount: item.orderIds.size,
        }))
        .sort((left, right) => right.quantity - left.quantity || left.name.localeCompare(right.name, 'vi'))

      return {
        date,
        orderIds: [...dayBucket.orderIds],
        orderCount: dayBucket.orderIds.size,
        totalQuantity: products.reduce((sum, item) => sum + item.quantity, 0),
        boxQuantity: products.filter((item) => item.isBox).reduce((sum, item) => sum + item.quantity, 0),
        addOnQuantity: addOns.reduce((sum, item) => sum + item.quantity, 0),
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
    addOnQuantity,
    orderCount: pendingOrders.length,
    byDate,
  }
}

function summarizeByDate(byDate) {
  const orderIds = uniqueIds(byDate.map((day) => {
    const fromProducts = (day.products || []).flatMap((item) => item.orderIds || [])
    const fromAddOns = (day.addOns || []).flatMap((item) => item.orderIds || [])
    return day.orderIds?.length ? day.orderIds : [...fromProducts, ...fromAddOns]
  }))

  return {
    totalQuantity: byDate.reduce((sum, day) => sum + day.totalQuantity, 0),
    boxQuantity: byDate.reduce((sum, day) => sum + day.boxQuantity, 0),
    addOnQuantity: byDate.reduce((sum, day) => sum + (day.addOnQuantity || 0), 0),
    orderCount: orderIds.length,
    dayCount: byDate.length,
    byDate,
  }
}

/**
 * Lọc bảng tồn cần làm: theo khoảng ngày, loại (hộp), và tên sản phẩm / phụ kiện.
 * Số đơn sau lọc = unique orderIds còn lại trên các dòng khớp.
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

      const orderIds = uniqueIds([
        ...products.map((item) => item.orderIds || []),
        ...addOns.map((item) => item.orderIds || []),
      ])

      return {
        date,
        products,
        addOns,
        orderIds,
        orderCount: orderIds.length,
        totalQuantity: products.reduce((sum, item) => sum + item.quantity, 0),
        boxQuantity: products.filter((item) => item.isBox).reduce((sum, item) => sum + item.quantity, 0),
        addOnQuantity: addOns.reduce((sum, item) => sum + item.quantity, 0),
      }
    })
    .filter(Boolean)

  return summarizeByDate(byDate)
}

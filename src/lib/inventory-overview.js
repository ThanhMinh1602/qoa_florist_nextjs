import { findCatalogProduct, resolveCatalogColor } from './catalog-product-match.js'
import { isPendingWorkOrder } from './pending-work-products.js'
import { resolveOrderShipDate } from './today-ship-orders.js'
import { vietnamDateOnly } from './order-ship-date.js'

function normalizeColorKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

function addDaysIso(iso, days) {
  if (!iso) return ''
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function lineKey(productId, productName, color) {
  return `${productId || productName || 'sp'}||${normalizeColorKey(color)}`
}

function priorityRank(priority) {
  return { critical: 0, high: 1, medium: 2, ok: 3, idle: 4 }[priority] ?? 9
}

/**
 * Tồn kho vs nhu cầu từ đơn Chưa giao / Đang lên đơn.
 * needToMake = max(0, demand - stock) — số cần làm thêm để đủ ship.
 */
export function buildInventoryOverview(products = [], orders = [], now = new Date()) {
  const today = vietnamDateOnly(now)
  const tomorrow = addDaysIso(today, 1)
  const demandMap = new Map()

  const activeProducts = products.filter((product) => product && !product.deletedAt)

  for (const order of orders) {
    if (!isPendingWorkOrder(order)) continue
    const shipDate = resolveOrderShipDate(order) || ''
    for (const item of order.items || []) {
      let productId = String(item.productId || '').trim()
      let productName = String(item.productName || 'Sản phẩm').trim() || 'Sản phẩm'
      let color = String(item.color || '').trim()
      // Đơn cũ / nhập tay thiếu productId: gắn lại theo tên catalog để nhu cầu khớp đúng dòng tồn
      const byId = productId
        ? activeProducts.find((product) => String(product.id || '').trim() === productId)
        : null
      const matched = byId || findCatalogProduct(activeProducts, productName)
      if (matched) {
        productId = String(matched.id || '').trim()
        productName = String(matched.name || productName).trim() || productName
        color = resolveCatalogColor(matched, color)
      }
      const quantity = Math.max(1, Math.trunc(Number(item.quantity) || 1))
      const key = lineKey(productId, productName, color)
      const prev = demandMap.get(key) || {
        productId,
        productName,
        color,
        demand: 0,
        orderIds: new Set(),
        earliestShipDate: '',
        lateQuantity: 0,
        todayQuantity: 0,
        tomorrowQuantity: 0,
        laterQuantity: 0,
      }
      prev.demand += quantity
      if (order.id) prev.orderIds.add(String(order.id))
      if (shipDate && (!prev.earliestShipDate || shipDate < prev.earliestShipDate)) {
        prev.earliestShipDate = shipDate
      }
      if (shipDate && shipDate < today) prev.lateQuantity += quantity
      else if (shipDate === today) prev.todayQuantity += quantity
      else if (shipDate === tomorrow) prev.tomorrowQuantity += quantity
      else prev.laterQuantity += quantity
      demandMap.set(key, prev)
    }
  }

  const rows = []
  const seenKeys = new Set()

  for (const product of products) {
    if (product?.deletedAt) continue
    const productId = String(product.id || '').trim()
    const productName = String(product.name || 'Sản phẩm').trim() || 'Sản phẩm'
    const colors = Array.isArray(product.colors) ? product.colors : []

    if (colors.length) {
      for (const color of colors) {
        const colorName = String(color.name || '').trim()
        const key = lineKey(productId, productName, colorName)
        seenKeys.add(key)
        const stock = Number.isFinite(Number(color.stock)) ? Math.trunc(Number(color.stock)) : 0
        const demandInfo = demandMap.get(key)
        rows.push(buildRow({
          productId,
          productName,
          color: colorName,
          hex: color.hex || '',
          active: product.active !== false,
          stock,
          demandInfo,
          today,
          tomorrow,
          mainImage: product.mainImage || product.images?.[0]?.url || '',
          code: product.code || '',
        }))
      }
      continue
    }

    const key = lineKey(productId, productName, '')
    seenKeys.add(key)
    const stock = Number.isFinite(Number(product.stock)) ? Math.trunc(Number(product.stock)) : 0
    rows.push(buildRow({
      productId,
      productName,
      color: '',
      hex: '',
      active: product.active !== false,
      stock,
      demandInfo: demandMap.get(key),
      today,
      tomorrow,
      mainImage: product.mainImage || product.images?.[0]?.url || '',
      code: product.code || '',
    }))
  }

  for (const [key, demandInfo] of demandMap) {
    if (seenKeys.has(key)) continue
    rows.push(buildRow({
      productId: demandInfo.productId,
      productName: demandInfo.productName,
      color: demandInfo.color,
      hex: '',
      active: true,
      stock: 0,
      demandInfo,
      today,
      tomorrow,
      mainImage: '',
      code: '',
      custom: true,
    }))
  }

  rows.sort((left, right) => {
    const byPriority = priorityRank(left.priority) - priorityRank(right.priority)
    if (byPriority) return byPriority
    if (right.needToMake !== left.needToMake) return right.needToMake - left.needToMake
    const leftDate = left.earliestShipDate || '9999'
    const rightDate = right.earliestShipDate || '9999'
    if (leftDate !== rightDate) return leftDate.localeCompare(rightDate)
    return left.productName.localeCompare(right.productName, 'vi')
      || left.color.localeCompare(right.color, 'vi')
  })

  const summary = {
    skuCount: rows.length,
    priorityCount: rows.filter((row) => row.needToMake > 0).length,
    criticalCount: rows.filter((row) => row.priority === 'critical').length,
    highCount: rows.filter((row) => row.priority === 'high').length,
    totalStock: rows.reduce((sum, row) => sum + row.stock, 0),
    totalDemand: rows.reduce((sum, row) => sum + row.demand, 0),
    totalNeedToMake: rows.reduce((sum, row) => sum + row.needToMake, 0),
    coveredDemand: rows.reduce((sum, row) => sum + row.covered, 0),
  }

  return {
    todayShipDate: today,
    tomorrowShipDate: tomorrow,
    summary,
    rows,
  }
}

function buildRow({
  productId,
  productName,
  color,
  hex,
  active,
  stock,
  demandInfo,
  today,
  tomorrow,
  mainImage,
  code,
  custom = false,
}) {
  const demand = demandInfo?.demand || 0
  const covered = Math.min(Math.max(0, stock), demand)
  const needToMake = Math.max(0, demand - Math.max(0, stock))
  const earliestShipDate = demandInfo?.earliestShipDate || ''
  const orderCount = demandInfo?.orderIds?.size || 0

  let priority = 'idle'
  let priorityLabel = 'Không có đơn chờ'
  if (demand > 0 && needToMake <= 0) {
    priority = 'ok'
    priorityLabel = 'Đủ hàng trong kho'
  } else if (needToMake > 0) {
    if ((demandInfo.lateQuantity || 0) > 0 || (demandInfo.todayQuantity || 0) > 0 || (earliestShipDate && earliestShipDate <= today)) {
      priority = 'critical'
      priorityLabel = earliestShipDate && earliestShipDate < today ? 'Trễ ship — làm ngay' : 'Ship hôm nay — ưu tiên'
    } else if ((demandInfo.tomorrowQuantity || 0) > 0 || earliestShipDate === tomorrow) {
      priority = 'high'
      priorityLabel = 'Ship ngày mai'
    } else {
      priority = 'medium'
      priorityLabel = 'Cần làm thêm'
    }
  } else if (stock <= 5 && stock >= 0) {
    priority = 'idle'
    priorityLabel = stock <= 0 ? 'Hết hàng · chưa có đơn' : 'Tồn thấp · chưa có đơn'
  }

  return {
    key: lineKey(productId, productName, color),
    productId,
    productName,
    code,
    color,
    hex,
    active,
    custom,
    mainImage,
    stock,
    demand,
    covered,
    needToMake,
    orderCount,
    orderIds: demandInfo?.orderIds ? [...demandInfo.orderIds] : [],
    earliestShipDate,
    lateQuantity: demandInfo?.lateQuantity || 0,
    todayQuantity: demandInfo?.todayQuantity || 0,
    tomorrowQuantity: demandInfo?.tomorrowQuantity || 0,
    laterQuantity: demandInfo?.laterQuantity || 0,
    priority,
    priorityLabel,
  }
}

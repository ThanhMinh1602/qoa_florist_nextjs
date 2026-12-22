import { Product } from '../models/Product.js'
import { StockMovement } from '../models/StockMovement.js'

/**
 * Kho chỉ bị trừ khi đơn đã «chốt» giao từ Đã lên đơn trở đi.
 * Chưa giao / Đang lên đơn: chưa động tới kho.
 * Hủy / trả / giao thất bại: trả kho nếu trước đó đã trừ.
 */
const STOCK_HELD_SHIPPING = new Set(['booked', 'shipping', 'delivered', 'redelivery'])

export function orderHoldsStock(shippingStatus) {
  return STOCK_HELD_SHIPPING.has(String(shippingStatus || '').trim())
}

function normalizeColorKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

function colorStock(color) {
  return Number.isFinite(Number(color?.stock)) ? Math.trunc(color.stock) : 0
}

function resolveColorIndex(colors = [], colorName = '') {
  const list = Array.isArray(colors) ? colors : []
  if (!list.length) return -1
  const key = normalizeColorKey(colorName)
  if (!key) return 0
  const matched = list.findIndex((color) => normalizeColorKey(color.name) === key)
  return matched >= 0 ? matched : 0
}

/** SP nhiều màu mà màu trên dòng đơn trống/không khớp → kho sẽ rơi vào màu đầu tiên. */
export async function getColorMismatches(items = []) {
  const quantities = quantitiesByProductColor(items)
  if (!quantities.size) return []
  const productIds = [...new Set([...quantities.keys()].map((key) => key.split('||')[0]))]
  const products = await Product.find({ id: { $in: productIds }, deletedAt: null }).select('id name colors').lean()
  const byId = new Map(products.map((product) => [product.id, product]))
  const mismatches = []
  for (const [mapKey, requested] of quantities) {
    const [productId, colorKey] = mapKey.split('||')
    const colors = byId.get(productId)?.colors
    if (!Array.isArray(colors) || colors.length < 2) continue
    if (colorKey && colors.some((color) => normalizeColorKey(color.name) === colorKey)) continue
    mismatches.push({
      productId,
      productName: byId.get(productId).name,
      color: colorKey,
      requested,
      availableColors: colors.map((color) => color.name),
    })
  }
  return mismatches
}

/** Gom SL theo productId + màu (key màu đã chuẩn hóa). */
export function quantitiesByProductColor(items = []) {
  const quantities = new Map()
  for (const item of items) {
    const id = String(item.productId || '').trim()
    if (!id) continue
    const colorKey = normalizeColorKey(item.color)
    const mapKey = `${id}||${colorKey}`
    quantities.set(
      mapKey,
      (quantities.get(mapKey) || 0) + Math.max(1, Math.trunc(Number(item.quantity) || 1)),
    )
  }
  return quantities
}

export function quantitiesByProduct(items = []) {
  const quantities = new Map()
  for (const [mapKey, quantity] of quantitiesByProductColor(items)) {
    const productId = mapKey.split('||')[0]
    quantities.set(productId, (quantities.get(productId) || 0) + quantity)
  }
  return quantities
}

/**
 * @param {object[]} items - SP sắp trừ
 * @param {object[]} [creditItems] - SP sắp hoàn lại trước khi trừ (đơn đang giữ kho, đổi SL)
 */
export async function getStockShortages(items, creditItems = []) {
  const quantities = quantitiesByProductColor(items)
  if (!quantities.size) return []
  const credits = quantitiesByProductColor(creditItems)

  const productIds = [...new Set([...quantities.keys()].map((key) => key.split('||')[0]))]
  const products = await Product.find({ id: { $in: productIds }, deletedAt: null })
    .select('id name stock colors')
    .lean()
  const byId = new Map(products.map((product) => [product.id, product]))

  const shortages = []
  for (const [mapKey, requested] of quantities) {
    const [productId, colorKey] = mapKey.split('||')
    const product = byId.get(productId)
    if (!product) continue
    const credit = credits.get(mapKey) || 0

    const colors = Array.isArray(product.colors) ? product.colors : []
    if (colors.length) {
      const colorIndex = resolveColorIndex(colors, colorKey)
      const color = colors[colorIndex]
      const stock = colorStock(color) + credit
      const remaining = stock - requested
      if (remaining < 0) {
        shortages.push({
          productId: product.id,
          productName: product.name,
          color: color?.name || '',
          stock: colorStock(color),
          requested,
          remaining: colorStock(color) - requested,
        })
      }
      continue
    }

    const rawStock = product.stock ?? 0
    const stock = rawStock + credit
    const remaining = stock - requested
    if (remaining < 0) {
      shortages.push({
        productId: product.id,
        productName: product.name,
        color: '',
        stock: rawStock,
        requested,
        remaining: rawStock - requested,
      })
    }
  }

  return shortages
}

/** Chênh lệch tồn giữa 2 bản SP (sửa tay trong form) → danh sách biến động theo màu / tổng. */
export function diffProductStock(before = {}, after = {}) {
  const beforeColors = Array.isArray(before.colors) ? before.colors : []
  const afterColors = Array.isArray(after.colors) ? after.colors : []
  if (beforeColors.length && afterColors.length) {
    const old = new Map(beforeColors.map((color) => [color.id, colorStock(color)]))
    return afterColors
      .map((color) => ({
        colorId: color.id,
        colorName: color.name || '',
        delta: colorStock(color) - (old.get(color.id) || 0),
        balanceAfter: colorStock(color),
      }))
      .filter((move) => move.delta !== 0)
  }
  const delta = (Number(after.stock) || 0) - (Number(before.stock) || 0)
  return delta ? [{ colorId: '', colorName: '', delta, balanceAfter: Number(after.stock) || 0 }] : []
}

/** Ghi lịch sử biến động kho — best-effort, không bao giờ ném. */
export async function recordStockMovements(rows) {
  if (!rows?.length) return
  try {
    await StockMovement.insertMany(rows, { ordered: false })
  } catch (error) {
    console.warn('stock movement write failed', error?.message)
  }
}

/** Map mapKey -> độ lệch có dấu (sign × SL). */
export function deltasFromItems(items, sign) {
  const deltas = new Map()
  for (const [mapKey, quantity] of quantitiesByProductColor(items)) deltas.set(mapKey, sign * quantity)
  return deltas
}

/** Cộng gộp các map độ lệch, bỏ dòng bằng 0 (đổi SL đơn đang giữ kho chỉ ra phần chênh). */
export function mergeDeltas(...maps) {
  const total = new Map()
  for (const map of maps) for (const [key, delta] of map) total.set(key, (total.get(key) || 0) + delta)
  for (const [key, delta] of total) if (delta === 0) total.delete(key)
  return total
}

/**
 * Áp độ lệch tồn kho + ghi StockMovement.
 * ctx: { orderId, by, reason } — reason mặc định: 'order' (trừ) / 'order_cancel' (hoàn).
 */
export async function applyStockDeltas(deltas, ctx = {}) {
  if (!deltas.size) return

  const productIds = [...new Set([...deltas.keys()].map((key) => key.split('||')[0]))]
  const products = await Product.find({ id: { $in: productIds }, deletedAt: null })
    .select('id colors')
    .lean()
  const byId = new Map(products.map((product) => [product.id, product]))

  const ops = []
  const moves = []
  for (const [mapKey, delta] of deltas) {
    const [productId, colorKey] = mapKey.split('||')
    const product = byId.get(productId)
    if (!product) continue

    const colors = Array.isArray(product.colors) ? product.colors : []
    if (colors.length) {
      const color = colors[resolveColorIndex(colors, colorKey)]
      const colorId = color?.id
      if (colorId) {
        ops.push({
          updateOne: {
            filter: { id: productId, deletedAt: null },
            update: {
              $inc: {
                stock: delta,
                'colors.$[color].stock': delta,
              },
            },
            arrayFilters: [{ 'color.id': colorId }],
          },
        })
        moves.push({ productId, colorId, colorName: color.name || '', delta })
        continue
      }
    }

    ops.push({
      updateOne: {
        filter: { id: productId, deletedAt: null },
        update: { $inc: { stock: delta } },
      },
    })
    moves.push({ productId, colorId: '', colorName: '', delta })
  }

  if (!ops.length) return
  await Product.bulkWrite(ops)

  try {
    const after = await Product.find({ id: { $in: productIds }, deletedAt: null }).select('id stock colors').lean()
    const afterById = new Map(after.map((product) => [product.id, product]))
    const at = new Date()
    await recordStockMovements(
      moves.map((move) => {
        const product = afterById.get(move.productId)
        const color = move.colorId ? (product?.colors || []).find((item) => item.id === move.colorId) : null
        const balanceAfter = color ? colorStock(color) : Number.isFinite(Number(product?.stock)) ? product.stock : null
        return {
          ...move,
          reason: ctx.reason || (move.delta < 0 ? 'order' : 'order_cancel'),
          orderId: ctx.orderId || '',
          by: ctx.by || '',
          at,
          balanceAfter,
        }
      }),
    )
  } catch (error) {
    console.warn('stock movement build failed', error?.message)
  }
}

/** direction: -1 trừ kho, +1 hoàn kho */
export async function adjustOrderStock(items, direction = -1, ctx = {}) {
  return applyStockDeltas(deltasFromItems(items, direction >= 0 ? 1 : -1), ctx)
}

export async function deductOrderStock(items, ctx = {}) {
  return adjustOrderStock(items, -1, ctx)
}

export async function restoreOrderStock(items, ctx = {}) {
  return adjustOrderStock(items, 1, ctx)
}

/**
 * Đồng bộ kho khi đổi trạng thái giao / dòng SP.
 * Trả về { applied, shortages } — shortages chỉ khi sắp trừ kho.
 */
export async function syncOrderStockChange({
  previousShippingStatus,
  nextShippingStatus,
  previousItems = [],
  nextItems = [],
  confirmNegativeStock = false,
  confirmColorFallback = false,
  orderId = '',
  by = '',
}) {
  const wasHeld = orderHoldsStock(previousShippingStatus)
  const willHold = orderHoldsStock(nextShippingStatus)

  if (!wasHeld && !willHold) {
    return { applied: false, shortages: [] }
  }

  let shortages = []
  if (willHold) {
    if (confirmColorFallback !== true) {
      const mismatches = await getColorMismatches(nextItems)
      if (mismatches.length) {
        const error = new Error('Có sản phẩm nhiều màu chưa chọn đúng màu. Hãy chọn màu trước khi trừ kho.')
        error.status = 409
        error.code = 'COLOR_NOT_MATCHED'
        error.mismatches = mismatches
        throw error
      }
    }
    shortages = await getStockShortages(nextItems, wasHeld ? previousItems : [])
    if (shortages.length && confirmNegativeStock !== true) {
      const error = new Error('Đơn hàng sẽ làm tồn kho âm. Vui lòng xác nhận trước khi tiếp tục.')
      error.status = 409
      error.code = 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED'
      error.shortages = shortages
      throw error
    }
  }

  // Gộp hoàn + trừ thành một lần áp độ lệch: lịch sử chỉ thấy phần chênh thật.
  await applyStockDeltas(
    mergeDeltas(
      wasHeld ? deltasFromItems(previousItems, 1) : new Map(),
      willHold ? deltasFromItems(nextItems, -1) : new Map(),
    ),
    { orderId, by },
  )

  return { applied: wasHeld || willHold, shortages }
}

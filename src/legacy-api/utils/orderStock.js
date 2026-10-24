import { Product } from '../models/Product.js'

function normalizeColorKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

function colorStock(color) {
  return Number.isFinite(Number(color?.stock)) ? Math.trunc(Number(color.stock)) : 0
}

function resolveColorIndex(colors = [], colorName = '') {
  const list = Array.isArray(colors) ? colors : []
  if (!list.length) return -1
  const key = normalizeColorKey(colorName)
  if (!key) return list.length === 1 ? 0 : 0
  const matched = list.findIndex((color) => normalizeColorKey(color.name) === key)
  return matched >= 0 ? matched : 0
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

export async function getStockShortages(items) {
  const quantities = quantitiesByProductColor(items)
  if (!quantities.size) return []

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

    const colors = Array.isArray(product.colors) ? product.colors : []
    if (colors.length) {
      const colorIndex = resolveColorIndex(colors, colorKey)
      const color = colors[colorIndex]
      const stock = colorStock(color)
      const remaining = stock - requested
      if (remaining < 0) {
        shortages.push({
          productId: product.id,
          productName: product.name,
          color: color?.name || '',
          stock,
          requested,
          remaining,
        })
      }
      continue
    }

    const stock = product.stock ?? 0
    const remaining = stock - requested
    if (remaining < 0) {
      shortages.push({
        productId: product.id,
        productName: product.name,
        color: '',
        stock,
        requested,
        remaining,
      })
    }
  }

  return shortages
}

export async function deductOrderStock(items) {
  const quantities = quantitiesByProductColor(items)
  if (!quantities.size) return

  const productIds = [...new Set([...quantities.keys()].map((key) => key.split('||')[0]))]
  const products = await Product.find({ id: { $in: productIds }, deletedAt: null })
    .select('id colors')
    .lean()
  const byId = new Map(products.map((product) => [product.id, product]))

  const ops = []
  for (const [mapKey, quantity] of quantities) {
    const [productId, colorKey] = mapKey.split('||')
    const product = byId.get(productId)
    if (!product) continue

    const colors = Array.isArray(product.colors) ? product.colors : []
    if (colors.length) {
      const colorIndex = resolveColorIndex(colors, colorKey)
      const colorId = colors[colorIndex]?.id
      if (colorId) {
        ops.push({
          updateOne: {
            filter: { id: productId, deletedAt: null },
            update: {
              $inc: {
                stock: -quantity,
                'colors.$[color].stock': -quantity,
              },
            },
            arrayFilters: [{ 'color.id': colorId }],
          },
        })
        continue
      }
    }

    ops.push({
      updateOne: {
        filter: { id: productId, deletedAt: null },
        update: { $inc: { stock: -quantity } },
      },
    })
  }

  if (ops.length) await Product.bulkWrite(ops)
}

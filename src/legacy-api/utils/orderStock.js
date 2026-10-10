import { Product } from '../models/Product.js'

export function quantitiesByProduct(items = []) {
  const quantities = new Map()
  for (const item of items) {
    const id = String(item.productId || '').trim()
    if (!id) continue
    quantities.set(id, (quantities.get(id) || 0) + Math.max(1, Math.trunc(Number(item.quantity) || 1)))
  }
  return quantities
}

export async function getStockShortages(items) {
  const quantities = quantitiesByProduct(items)
  if (!quantities.size) return []
  const products = await Product.find({ id: { $in: [...quantities.keys()] }, deletedAt: null })
    .select('id name stock')
    .lean()
  return products
    .map((product) => ({
      productId: product.id,
      productName: product.name,
      stock: product.stock ?? 0,
      requested: quantities.get(product.id),
      remaining: (product.stock ?? 0) - quantities.get(product.id),
    }))
    .filter((item) => item.remaining < 0)
}

export async function deductOrderStock(items) {
  const quantities = quantitiesByProduct(items)
  if (!quantities.size) return
  await Product.bulkWrite([...quantities].map(([id, quantity]) => ({
    updateOne: {
      filter: { id, deletedAt: null },
      update: { $inc: { stock: -quantity } },
    },
  })))
}

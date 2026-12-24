import { Router } from 'express'
import mongoose from 'mongoose'
// TODO: đổi sang requirePermission (owner/manager) khi agent E thêm xong.
import { requireAuth } from '../middleware/requireAuth.js'
import { Product } from '../models/Product.js'
import { Stocktake } from '../models/Stocktake.js'
import { buildApplyOps, stocktakeDiff, systemStock } from '../../lib/stocktake.js'
import { recordStockMovements } from '../utils/orderStock.js'

const router = Router()
router.use(requireAuth)

const bad = (res, message, status = 400) => res.status(status).json({ success: false, message })
const validId = (id) => mongoose.isValidObjectId(id)

async function view(session) {
  const ids = [...new Set(session.items.map((i) => i.productId))]
  const products = await Product.find({ id: { $in: ids }, deletedAt: null }).select('id name code stock colors').lean()
  return { ...session.toJSON(), rows: stocktakeDiff(session.items, products) }
}

/** Phiên đang mở (hoặc null). */
router.get('/current', async (_req, res, next) => {
  try {
    const session = await Stocktake.findOne({ status: 'open' }).sort({ startedAt: -1 })
    res.json({ success: true, data: session ? await view(session) : null })
  } catch (e) { next(e) }
})

/** Bắt đầu phiên; nếu đang có phiên mở thì trả lại phiên đó. */
router.post('/', async (req, res, next) => {
  try {
    const session = (await Stocktake.findOne({ status: 'open' })) || (await Stocktake.create({ by: req.user?.username || '' }))
    res.status(201).json({ success: true, data: await view(session) })
  } catch (e) { next(e) }
})

/** Quét: { productId, colorId?, n? (mặc định +1, âm = trừ), counted? (đặt thẳng) }. */
router.post('/:id/scan', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Phiên không hợp lệ.', 404)
    const productId = String(req.body?.productId || '').trim()
    const colorId = String(req.body?.colorId || '').trim()
    const product = await Product.findOne({ id: productId, deletedAt: null }).select('id stock colors').lean()
    if (!product) return bad(res, 'Không tìm thấy sản phẩm của mã QR này.', 404)
    if (systemStock(product, colorId) == null) return bad(res, 'Mã QR không khớp màu của sản phẩm.', 404)

    const direct = req.body?.counted !== undefined
    const value = direct ? Math.max(0, Math.trunc(Number(req.body.counted) || 0)) : Math.trunc(Number(req.body?.n ?? 1)) || 1
    const match = { _id: req.params.id, status: 'open' }
    const elem = { items: { $elemMatch: { productId, colorId } } }
    const op = direct ? { $set: { 'items.$.counted': value } } : { $inc: { 'items.$.counted': value } }
    let result = await Stocktake.updateOne({ ...match, ...elem }, op)
    if (!result.matchedCount) {
      result = await Stocktake.updateOne({ ...match, items: { $not: { $elemMatch: { productId, colorId } } } }, { $push: { items: { productId, colorId, counted: Math.max(0, value) } } })
    }
    if (!result.matchedCount) return bad(res, 'Phiên kiểm kho đã đóng hoặc không tồn tại.', 409)
    res.json({ success: true, data: await view(await Stocktake.findById(req.params.id)) })
  } catch (e) { next(e) }
})

/** Áp dụng: đặt tồn = đã đếm cho các dòng đã quét, ghi StockMovement 'adjust'. */
router.post('/:id/apply', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Phiên không hợp lệ.', 404)
    // Khóa phiên trước (chống bấm 2 lần áp trùng).
    const session = await Stocktake.findOneAndUpdate({ _id: req.params.id, status: 'open' }, { $set: { status: 'applied', appliedAt: new Date() } }, { new: true })
    if (!session) return bad(res, 'Phiên kiểm kho đã áp dụng hoặc không tồn tại.', 409)
    try {
      const ids = [...new Set(session.items.map((i) => i.productId))]
      const products = await Product.find({ id: { $in: ids }, deletedAt: null }).lean()
      const rows = stocktakeDiff(session.items, products)
      const at = new Date()
      const movements = []
      for (const op of buildApplyOps(rows)) {
        const updated = await Product.findOneAndUpdate({ id: op.productId, deletedAt: null }, { $inc: op.inc }, { arrayFilters: op.arrayFilters.length ? op.arrayFilters : undefined, new: true }).lean()
        for (const row of op.rows) {
          const color = row.colorId ? (updated?.colors || []).find((c) => String(c.id) === row.colorId) : null
          movements.push({ productId: row.productId, colorId: row.colorId, colorName: row.colorName, delta: row.diff, reason: 'adjust', by: req.user?.username || '', at, balanceAfter: color ? color.stock : updated?.stock })
        }
      }
      await recordStockMovements(movements)
      res.json({ success: true, message: `Đã điều chỉnh ${movements.length} dòng tồn kho.`, data: { adjusted: movements.length } })
    } catch (error) {
      await Stocktake.updateOne({ _id: session._id }, { $set: { status: 'open', appliedAt: null } })
      throw error
    }
  } catch (e) { next(e) }
})

router.delete('/:id', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Phiên không hợp lệ.', 404)
    await Stocktake.deleteOne({ _id: req.params.id, status: 'open' })
    res.json({ success: true })
  } catch (e) { next(e) }
})

export default router

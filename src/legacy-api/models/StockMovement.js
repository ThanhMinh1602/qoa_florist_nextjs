import mongoose from 'mongoose'

export const STOCK_MOVEMENT_REASONS = ['restock', 'order', 'order_cancel', 'adjust', 'import']

/** Lịch sử biến động tồn kho (mỗi sản phẩm / màu). Ghi best-effort. */
const stockMovementSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    colorId: { type: String, default: '' },
    colorName: { type: String, default: '' },
    /** + nhập / hoàn, - trừ */
    delta: { type: Number, required: true },
    reason: { type: String, enum: STOCK_MOVEMENT_REASONS, required: true },
    orderId: { type: String, default: '' },
    by: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    /** Tồn của màu (hoặc SP không màu) sau biến động */
    balanceAfter: { type: Number, default: null },
  },
  { versionKey: false },
)
stockMovementSchema.index({ productId: 1, at: -1 })

stockMovementSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id)
    delete ret._id
    ret.at = ret.at?.toISOString?.() ?? ret.at
    return ret
  },
})

export const StockMovement = mongoose.models.StockMovement || mongoose.model('StockMovement', stockMovementSchema)

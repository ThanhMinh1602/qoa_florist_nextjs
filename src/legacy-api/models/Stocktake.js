import mongoose from 'mongoose'

/** Phiên kiểm kho bằng quét QR. Chỉ 1 phiên `open` tại một thời điểm. */
const stocktakeSchema = new mongoose.Schema(
  {
    startedAt: { type: Date, default: Date.now },
    by: { type: String, default: '' },
    status: { type: String, enum: ['open', 'applied'], default: 'open', index: true },
    appliedAt: { type: Date, default: null },
    items: {
      type: [{ productId: String, colorId: { type: String, default: '' }, counted: { type: Number, default: 0, min: 0 }, _id: false }],
      default: [],
    },
  },
  { versionKey: false },
)

stocktakeSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id)
    delete ret._id
    return ret
  },
})

export const Stocktake = mongoose.models.Stocktake || mongoose.model('Stocktake', stocktakeSchema)

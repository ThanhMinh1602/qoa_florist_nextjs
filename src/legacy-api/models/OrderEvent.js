import mongoose from 'mongoose'

export const ORDER_EVENT_TYPES = ['created', 'status', 'shipping', 'payment', 'money', 'items', 'vtp', 'deleted', 'restored', 'notify']

/** Nhật ký thay đổi đơn (audit log). Ghi best-effort, không bao giờ làm hỏng request chính. */
const orderEventSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, index: true },
    at: { type: Date, default: Date.now },
    /** username admin, 'VTP' hoặc 'khách' */
    by: { type: String, default: '' },
    type: { type: String, enum: ORDER_EVENT_TYPES, required: true },
    from: { type: String, default: '' },
    to: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { versionKey: false },
)
orderEventSchema.index({ orderId: 1, at: -1 })

orderEventSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id)
    delete ret._id
    ret.at = ret.at?.toISOString?.() ?? ret.at
    return ret
  },
})

export const OrderEvent = mongoose.models.OrderEvent || mongoose.model('OrderEvent', orderEventSchema)

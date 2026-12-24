import mongoose from 'mongoose'

/** Giao dịch ngân hàng nhận từ webhook SePay / Casso. Idempotent theo (provider, txId). */
const bankTransactionSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['sepay', 'casso', 'manual'], required: true },
    txId: { type: String, required: true },
    amount: { type: Number, required: true },
    content: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    accountNumber: { type: String, default: '' },
    reference: { type: String, default: '' },
    matchedOrderId: { type: String, default: '', index: true },
    status: { type: String, enum: ['matched', 'unmatched', 'ignored'], default: 'unmatched', index: true },
    /** Lý do chưa khớp / ghi chú xử lý */
    note: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
)
bankTransactionSchema.index({ provider: 1, txId: 1 }, { unique: true })
bankTransactionSchema.index({ at: -1 })

bankTransactionSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id)
    delete ret._id
    ret.at = ret.at?.toISOString?.() ?? ret.at
    ret.createdAt = ret.createdAt?.toISOString?.() ?? ret.createdAt
    return ret
  },
})

export const BankTransaction = mongoose.models.BankTransaction || mongoose.model('BankTransaction', bankTransactionSchema)

import mongoose from 'mongoose'

const cashEntrySchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    note: {
      type: String,
      default: '',
      trim: true,
    },
    counterparty: {
      type: String,
      default: '',
      trim: true,
    },
    /** Danh mục thu/chi (free text, gợi ý: CASH_CATEGORIES) */
    category: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60,
    },
    isDebt: {
      type: Boolean,
      default: false,
      index: true,
    },
    orderId: {
      type: String,
      default: '',
      index: true,
    },
    // Đơn liên kết đã xóa/hủy: bút toán giữ nguyên, chỉ gắn cờ để sổ quỹ hiển thị.
    orderVoided: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false },
)

cashEntrySchema.set('toJSON', {
  transform(_doc, ret) {
    ret.date = ret.date?.toISOString?.() ?? ret.date
    ret.createdAt = ret.createdAt?.toISOString?.() ?? ret.createdAt
    return ret
  },
})

export const CashEntry = mongoose.models.CashEntry || mongoose.model('CashEntry', cashEntrySchema)

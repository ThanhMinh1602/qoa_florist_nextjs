import mongoose from 'mongoose'

const vtpEventSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, index: true },
    statusCode: { type: Number, required: true },
    statusName: { type: String, default: '' },
    statusDate: { type: Date, required: true },
    location: { type: String, default: '' },
    note: { type: String, default: '' },
    reasonCode: { type: String, default: '' },
    moneyCollection: { type: Number, default: 0 },
    totalFee: { type: Number, default: 0 },
    employeeName: { type: String, default: '' },
    raw: { type: mongoose.Schema.Types.Mixed, default: null },
    orderId: { type: String, default: null, index: true },
    applied: { type: Boolean, default: false },
    /** COD VTP thu khác codAmount của đơn */
    codMismatch: { type: Boolean, default: false },
    codExpected: { type: Number, default: null },
    receivedAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
)
vtpEventSchema.index({ orderNumber: 1, statusCode: 1, statusDate: 1 }, { unique: true })

export const VtpEvent = mongoose.models.VtpEvent || mongoose.model('VtpEvent', vtpEventSchema)

// Cache token đối tác (1 doc) để chia sẻ giữa các instance.
const vtpAuthSchema = new mongoose.Schema(
  { _id: String, token: String, expiresAt: Date },
  { versionKey: false },
)
export const VtpAuth = mongoose.models.VtpAuth || mongoose.model('VtpAuth', vtpAuthSchema)

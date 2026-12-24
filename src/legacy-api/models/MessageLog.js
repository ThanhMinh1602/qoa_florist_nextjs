import mongoose from 'mongoose'

/** Nhật ký tin nhắn gửi khách (Zalo ZNS). Unique (orderId,event,dedupeKey) khi chưa lỗi → không gửi trùng. */
const messageLogSchema = new mongoose.Schema(
  {
    channel: { type: String, default: 'zalo' },
    orderId: { type: String, required: true, index: true },
    event: { type: String, required: true },
    dedupeKey: { type: String, default: '' },
    phone: { type: String, default: '' },
    templateId: { type: String, default: '' },
    params: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['pending', 'sent', 'dry_run', 'failed'], default: 'pending' },
    error: { type: String, default: '' },
    providerMsgId: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false },
)
messageLogSchema.index(
  { orderId: 1, event: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['pending', 'sent', 'dry_run'] } } },
)

export const MessageLog = mongoose.models.MessageLog || mongoose.model('MessageLog', messageLogSchema)

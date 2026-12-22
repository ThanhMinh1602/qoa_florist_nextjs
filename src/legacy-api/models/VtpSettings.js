import mongoose from 'mongoose'

// Một doc duy nhất (_id 'default'): cấu hình lên đơn Viettel Post.
const senderSchema = new mongoose.Schema(
  { id: String, label: { type: String, default: '' }, name: String, phone: String, address: String, groupaddressId: Number, cusId: Number, provinceId: Number, districtId: Number, wardsId: Number },
  { _id: false },
)

const vtpSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'default' },
    senders: { type: [senderSchema], default: [] },
    defaultSenderId: { type: String, default: '' },
    service: { type: String, default: 'VSL7' },
    serviceAdd: { type: String, default: '' },
    defaultWeightGram: { type: Number, default: 1000 },
    codPayment: { type: Number, default: 3 },
    defaultNote: { type: String, default: '' },
    labelSize: { type: String, default: 'A6' },
    showPostage: { type: Boolean, default: true },
  },
  { versionKey: false },
)

export const VtpSettings = mongoose.models.VtpSettings || mongoose.model('VtpSettings', vtpSettingsSchema)

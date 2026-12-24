import mongoose from 'mongoose'

export const ZALO_EVENTS = ['confirmed', 'shipping', 'delivered', 'delivery_failed', 'payment']

const eventConfig = { enabled: { type: Boolean, default: false }, templateId: { type: String, default: '', trim: true } }

/** Cài đặt Zalo ZNS (1 doc `_id: 'default'`). Token làm mới được lưu ở đây vì refresh_token chỉ dùng được 1 lần. */
const zaloSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'default' },
    events: Object.fromEntries(ZALO_EVENTS.map((key) => [key, eventConfig])),
    tokens: {
      accessToken: { type: String, default: '' },
      refreshToken: { type: String, default: '' },
      expiresAt: { type: Date, default: null },
    },
  },
  { versionKey: false, minimize: false },
)

export const ZaloSettings = mongoose.models.ZaloSettings || mongoose.model('ZaloSettings', zaloSettingsSchema)

import mongoose from 'mongoose'

const googleCalendarIntegrationSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      index: true,
    },
    enabled: {
      type: Boolean,
      default: false,
    },
    calendarId: {
      type: String,
      default: '',
      trim: true,
    },
    /** Tối đa 3 Gmail được share lịch giao hàng */
    notifyEmails: {
      type: [String],
      default: [],
    },
    /**
     * Khung giờ nhắc trong ngày (HH:mm), tối đa 10.
     * Khi ngày có đơn chưa giao → tạo event báo thức tại các giờ này.
     */
    notifyTimes: {
      type: [String],
      default: () => ['08:00', '13:00', '17:00'],
    },
    /** Map key `${date}_${HH:mm}` → Google event id (báo thức ngày) */
    alarmEventIds: {
      type: Map,
      of: String,
      default: () => new Map(),
    },
    connectedEmail: {
      type: String,
      default: '',
      trim: true,
    },
    refreshToken: {
      type: String,
      default: '',
    },
    accessToken: {
      type: String,
      default: '',
    },
    tokenExpiryDate: {
      type: Number,
      default: 0,
    },
    connectedAt: {
      type: Date,
      default: null,
    },
  },
  { versionKey: false },
)

export const GoogleCalendarIntegration = mongoose.models.GoogleCalendarIntegration || mongoose.model(
  'GoogleCalendarIntegration',
  googleCalendarIntegrationSchema,
)

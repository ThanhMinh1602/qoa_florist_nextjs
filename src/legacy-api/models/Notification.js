import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      default: 'custom_request',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      default: '',
      trim: true,
    },
    referenceId: {
      type: String,
      required: true,
      index: true,
    },
    /** Khóa chống trùng cho cảnh báo tự động: `${type}:${referenceId}:${YYYY-MM-DD}` */
    dedupeKey: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    versionKey: false,
  },
)

notificationSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.createdAt = ret.createdAt?.toISOString?.() ?? ret.createdAt
    return ret
  },
})

export const ACTIVE_NOTIFICATION_FILTER = { deletedAt: null }

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema)

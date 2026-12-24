import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    // Tăng khi đổi mật khẩu để vô hiệu hóa token cũ (thiếu = 0).
    tokenVersion: {
      type: Number,
      default: 0,
    },
    // Thiếu field (tài khoản cũ) được đọc như 'owner' qua normalizeRole; không backfill DB.
    role: {
      type: String,
      enum: ['owner', 'manager', 'staff'],
      default: 'owner',
    },
    displayName: {
      type: String,
      trim: true,
      default: '',
    },
    // false = bị khóa: không đăng nhập được, token cũ bị từ chối.
    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    versionKey: false,
    timestamps: true,
  },
)

export const User = mongoose.models.User || mongoose.model('User', userSchema)

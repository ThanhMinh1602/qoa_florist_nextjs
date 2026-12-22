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
  },
  {
    versionKey: false,
    timestamps: true,
  },
)

export const User = mongoose.models.User || mongoose.model('User', userSchema)

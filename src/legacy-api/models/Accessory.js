import mongoose from 'mongoose'

const accessorySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  nameKey: { type: String, required: true, unique: true },
  price: { type: Number, required: true, min: 0 },
  /** Giá vốn phụ kiện (0 = chưa nhập) */
  cost: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false })

export const Accessory = mongoose.models.Accessory || mongoose.model('Accessory', accessorySchema)

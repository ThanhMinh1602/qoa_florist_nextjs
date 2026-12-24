import mongoose from 'mongoose'

const productImageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
    isMain: { type: Boolean, default: false },
  },
  { _id: false },
)

const productColorSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, default: '', trim: true },
    hex: { type: String, default: '#C4A484', trim: true },
    stock: { type: Number, default: 0 },
    /** Giá vốn riêng của màu; 0 = dùng giá vốn SP */
    costPrice: { type: Number, default: 0, min: 0 },
    images: { type: [productImageSchema], default: [] },
  },
  { _id: false },
)

const productSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    nameKey: { type: String },
    materials: {
      type: String,
      default: '',
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    images: {
      type: [productImageSchema],
      default: [],
    },
    /** Mỗi màu tối đa 3 ảnh; images[] là bản phẳng để tương thích */
    colors: {
      type: [productColorSchema],
      default: [],
    },
    costPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    makeMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    listPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    sellPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    otherCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** Doanh số tạm nhập tay (số lượng đã bán) — dùng xếp Bán chạy */
    soldCount: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },
    stock: {
      type: Number,
      default: 0,
    },
    /** Ngưỡng báo sắp hết hàng (0 = không đặt) */
    minStock: {
      type: Number,
      default: 0,
      min: 0,
    },
    active: {
      type: Boolean,
      default: true,
      index: true,
    },
    /** Soft delete — null = còn hiệu lực */
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    categoryIds: {
      type: [String],
      default: [],
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false },
)

// Mã SP chỉ unique giữa các SP chưa xóa mềm (SP đã xóa không chặn tạo lại mã).
productSchema.index(
  { code: 1 },
  { name: 'code_active_unique', unique: true, partialFilterExpression: { deletedAt: null } },
)

productSchema.index(
  { nameKey: 1 },
  { unique: true, partialFilterExpression: { nameKey: { $type: 'string' }, deletedAt: null } },
)

productSchema.virtual('profit').get(function profit() {
  return (this.sellPrice || 0) - (this.costPrice || 0) - (this.otherCost || 0)
})

productSchema.virtual('mainImage').get(function mainImage() {
  const main = (this.images || []).find((image) => image.isMain)
  return main?.url || this.images?.[0]?.url || ''
})

productSchema.set('toJSON', {
  virtuals: true,
  transform(_doc, ret) {
    ret.createdAt = ret.createdAt?.toISOString?.() ?? ret.createdAt
    ret.profit = (ret.sellPrice || 0) - (ret.costPrice || 0) - (ret.otherCost || 0)
    ret.mainImage =
      (ret.images || []).find((image) => image.isMain)?.url || ret.images?.[0]?.url || ''
    return ret
  },
})

export const Product = mongoose.models.Product || mongoose.model('Product', productSchema)

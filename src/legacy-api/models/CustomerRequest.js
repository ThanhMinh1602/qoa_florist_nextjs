import mongoose from 'mongoose'
import { serializeOrder } from '../utils/normalizeOrder.js'

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: String, default: '' },
    productName: { type: String, default: 'Sản phẩm', trim: true },
    quantity: { type: Number, default: 1, min: 1 },
    unitPrice: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, default: 0, min: 0 },
    /** Màu / biến thể (vd: hồng, 2 xanh 3 hồng) */
    color: { type: String, default: '', trim: true },
    note: { type: String, default: '', trim: true },
  },
  { _id: false },
)

const customerRequestSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    invoiceCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
      default: undefined,
    },
    /** Key chống tạo trùng đơn khi client retry (optional) */
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      default: undefined,
    },
    cardId: {
      type: String,
      default: '',
      index: true,
    },
    topicId: {
      type: String,
      default: '',
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    customerPhone: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    /** Nguồn đơn: shop | custom | admin | zalo */
    source: {
      type: String,
      enum: ['shop', 'custom', 'admin', 'zalo'],
      default: 'custom',
      index: true,
    },
    /** ID người dùng Zalo (nếu có từ OA / Mini App) */
    zaloUserId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    senderName: {
      type: String,
      default: '',
      trim: true,
    },
    recipientName: {
      type: String,
      default: '',
      trim: true,
    },
    message: {
      type: String,
      default: '',
      trim: true,
    },
    note: {
      type: String,
      default: '',
      trim: true,
    },
    deliveryRecipientName: {
      type: String,
      required: true,
      trim: true,
    },
    deliveryPhone: {
      type: String,
      default: '',
      trim: true,
    },
    deliveryAddress: {
      type: String,
      default: '',
      trim: true,
    },
    deliveryDate: {
      type: String,
      default: '',
      trim: true,
    },
    /** Thời gian ship / người ship (free text, vd: "Minh ship") */
    deliveryTimeSlot: {
      type: String,
      default: '',
      trim: true,
    },
    deliveryNote: {
      type: String,
      default: '',
      trim: true,
    },
    /** Ngày đặt hàng */
    orderDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    /** Ngày cần / ngày ship */
    shipDate: {
      type: Date,
      default: null,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      default: [],
    },
    /** Tổng giá sản phẩm (sum dòng hàng) */
    productsTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** Thêm theo yêu cầu */
    addOnAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    addOnItems: {
      type: [{
        name: { type: String, required: true, trim: true },
        amount: { type: Number, required: true, min: 0 },
        quantity: { type: Number, default: 1, min: 1 },
        accessoryId: { type: String, default: '' },
        /** Giá vốn / 1 phụ kiện, chụp lúc tạo đơn */
        cost: { type: Number, default: 0, min: 0 },
        _id: false,
      }],
      default: [],
    },
    /** Tổng giá trị đơn = productsTotal + addOnAmount */
    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** Cọc + chuyển khoản */
    deposit: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** Tiền ship báo khách */
    shippingFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** Ship thực tế */
    actualShippingFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** Tiền phát sinh / đền bù */
    incidentalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    /**
     * COD = Tổng đơn + ship báo khách - cọc
     */
    codAmount: {
      type: Number,
      default: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'deposit', 'paid'],
      default: 'unpaid',
      index: true,
    },
    paymentNote: {
      type: String,
      default: '',
      trim: true,
    },
    shippingProvider: {
      type: String,
      default: 'viettel_post',
      trim: true,
    },
    shippingTrackingCode: {
      type: String,
      default: '',
      trim: true,
    },
    shippingStatus: {
      type: String,
      enum: ['pending', 'booking', 'booked', 'shipping', 'delivered', 'delivery_failed', 'returned', 'redelivery', 'cancelled'],
      default: 'pending',
      index: true,
    },
    /** Lên đơn Viettel Post qua API */
    vtp: {
      mode: { type: String, enum: ['draft', 'sent', 'confirmed', 'cancelled'] },
      estimatedFee: Number,
      receiverIds: { provinceId: Number, districtId: Number, wardId: Number },
      senderId: String,
      attempt: { type: Number, default: 0 },
      createdAt: Date,
      confirmedAt: Date,
      moneyTotal: Number,
      kpiHours: Number,
      creating: { type: Boolean, default: false },
      lastError: String,
      cancelledCodes: [String],
    },
    /** Check cuối tháng */
    monthEndChecked: {
      type: Boolean,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'waiting_stock', 'arranging', 'ready', 'done', 'reviewed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    /** Google Calendar event id (sync lịch giao) */
    googleCalendarEventId: {
      type: String,
      default: '',
      trim: true,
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

customerRequestSchema.set('toJSON', {
  transform(_doc, ret) {
    return serializeOrder(ret)
  },
})

export const ACTIVE_ORDER_FILTER = { deletedAt: null }

/** Đơn đã xóa mềm — giữ 30 ngày rồi xóa vĩnh viễn. */
export const ORDER_TRASH_RETENTION_DAYS = 30

export const DELETED_ORDER_FILTER = { deletedAt: { $ne: null } }

export function orderTrashCutoffDate(now = new Date()) {
  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - ORDER_TRASH_RETENTION_DAYS)
  return cutoff
}

export function orderTrashExpiresAt(deletedAt) {
  if (!deletedAt) return null
  const expires = new Date(deletedAt)
  if (Number.isNaN(expires.getTime())) return null
  expires.setDate(expires.getDate() + ORDER_TRASH_RETENTION_DAYS)
  return expires
}

export const CustomerRequest = mongoose.models.CustomerRequest || mongoose.model('CustomerRequest', customerRequestSchema)

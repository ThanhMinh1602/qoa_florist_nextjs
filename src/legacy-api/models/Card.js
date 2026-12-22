import mongoose from 'mongoose'

const cardSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    /** Mã thiệp ngắn — khách đọc cho shop khi đặt hoa */
    code: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    /** Tên gợi nhớ / tên khách hàng do shop đặt — để tìm QR trong danh sách */
    label: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    /** Dịp (sinh_nhat, tet…) — thiệp cũ: id hiệu ứng cũ (birthday, rose_bloom…) */
    topicId: {
      type: String,
      required: true,
      index: true,
    },
    /** Hiệu ứng (scene) — thiệp cũ không có, suy từ topicId (utils/cardPayload.js LEGACY_TOPICS) */
    effectId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    /** "Tiêu đề lớn" trên thẻ lời chúc (scene 3D) — rỗng thì không hiện */
    headline: {
      type: String,
      default: '',
      trim: true,
    },
    senderName: {
      type: String,
      default: '',
      trim: true,
    },
    recipientName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    message: {
      type: String,
      default: '',
      trim: true,
    },
    /** Galaxy: cụm từ bay quanh ngân hà (tối đa 6) */
    keywords: {
      type: [String],
      default: [],
    },
    /** Galaxy: lời nhắn tuần tự (tối đa 10) */
    messages: {
      type: [String],
      default: [],
    },
    /** Galaxy: id bài nhạc nền (tên file trong public/audio) */
    music: {
      type: String,
      default: '',
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
  },
)

cardSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.createdAt = ret.createdAt?.toISOString?.() ?? ret.createdAt
    return ret
  },
})

export const Card = mongoose.models.Card || mongoose.model('Card', cardSchema)

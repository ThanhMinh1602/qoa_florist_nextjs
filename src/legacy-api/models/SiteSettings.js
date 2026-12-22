import mongoose from 'mongoose'

const settingsImageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
  },
  { _id: false },
)

const priceTierSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    images: {
      type: [settingsImageSchema],
      default: [],
    },
  },
  { _id: false },
)

// Ảnh banner: không cần id riêng (banner đã có id)
const bannerImageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
  },
  { _id: false },
)

const bannerSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    image: { type: bannerImageSchema, required: true },
    mobileImage: { type: bannerImageSchema, default: null },
    eyebrow: { type: String, default: '', trim: true },
    title: { type: String, default: '', trim: true },
    subtitle: { type: String, default: '', trim: true },
    ctaText: { type: String, default: '', trim: true },
    ctaLink: { type: String, default: '', trim: true },
    ctaText2: { type: String, default: '', trim: true },
    ctaLink2: { type: String, default: '', trim: true },
    align: { type: String, enum: ['left', 'center', 'right'], default: 'left' },
    theme: { type: String, enum: ['light', 'dark'], default: 'dark' },
    active: { type: Boolean, default: true },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
  },
  { _id: false },
)

const promoBannerSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    image: { type: bannerImageSchema, required: true },
    title: { type: String, default: '', trim: true },
    subtitle: { type: String, default: '', trim: true },
    ctaText: { type: String, default: '', trim: true },
    ctaLink: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { _id: false },
)

const siteSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: 'landing',
    },
    heroImages: {
      type: [settingsImageSchema],
      default: [],
    },
    heroAutoPlayMs: {
      type: Number,
      default: 5000,
      min: 2000,
      max: 30000,
    },
    priceTiers: {
      type: [priceTierSchema],
      default: [],
    },
    // Slider đầu trang chủ (tối đa 8). Rỗng → trang chủ tự dựng slide mặc định từ heroImages + ảnh sản phẩm.
    banners: {
      type: [bannerSchema],
      default: [],
    },
    // Banner khuyến mãi giữa trang (tối đa 4)
    promoBanners: {
      type: [promoBannerSchema],
      default: [],
    },
    // Dải thông báo trên header
    announcement: {
      text: { type: String, default: '', trim: true },
      link: { type: String, default: '', trim: true },
      active: { type: Boolean, default: false },
    },
    // Home copy
    heroTitle: { type: String, default: '', trim: true },
    heroSubtitle: { type: String, default: '', trim: true },
    heroCtaPrimary: { type: String, default: '', trim: true },
    heroCtaSecondary: { type: String, default: '', trim: true },
    priceTiersTitle: { type: String, default: '', trim: true },
    featuredTitle: { type: String, default: '', trim: true },
    customCardTitle: { type: String, default: '', trim: true },
    customCardEyebrow: { type: String, default: '', trim: true },
    customCardHeading: { type: String, default: '', trim: true },
    customCardBody: { type: String, default: '', trim: true },
    customCardCta: { type: String, default: '', trim: true },
    footerBrand: { type: String, default: '', trim: true },
    footerTagline: { type: String, default: '', trim: true },
    footerCopyright: { type: String, default: '', trim: true },
    footerEmail: { type: String, default: '', trim: true },
    footerZaloPhone: { type: String, default: '', trim: true },
  },
  { versionKey: false },
)

siteSettingsSchema.set('toJSON', { virtuals: true })
siteSettingsSchema.set('toObject', { virtuals: true })

export const SiteSettings = mongoose.models.SiteSettings || mongoose.model('SiteSettings', siteSettingsSchema)

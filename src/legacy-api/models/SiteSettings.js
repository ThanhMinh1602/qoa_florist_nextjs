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

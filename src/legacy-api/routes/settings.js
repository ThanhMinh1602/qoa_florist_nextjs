import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { SiteSettings } from '../models/SiteSettings.js'
import { deleteCloudinaryImage } from '../config/cloudinary.js'
import {
  bannerPublicIds,
  mergeBannerSettings,
  normalizeAnnouncement,
} from '../utils/landingBanners.js'

const router = Router()
const LANDING_KEY = 'landing'

const PRICE_TIER_IDS = ['under-100', '100-150', '150-200', 'over-200']

const COPY_FIELDS = [
  'heroTitle',
  'heroSubtitle',
  'heroCtaPrimary',
  'heroCtaSecondary',
  'priceTiersTitle',
  'featuredTitle',
  'customCardTitle',
  'customCardEyebrow',
  'customCardHeading',
  'customCardBody',
  'customCardCta',
  'footerBrand',
  'footerTagline',
  'footerCopyright',
  'footerEmail',
  'footerZaloPhone',
]

function normalizeImages(images) {
  if (!Array.isArray(images)) return []
  return images
    .map((image) => ({
      id: image.id || randomUUID(),
      url: String(image.url || '').trim(),
      publicId: String(image.publicId || '').trim(),
    }))
    .filter((image) => image.url)
}

function normalizePriceTiers(tiers) {
  const byId = new Map()
  if (Array.isArray(tiers)) {
    for (const tier of tiers) {
      const id = String(tier?.id || '').trim()
      if (!PRICE_TIER_IDS.includes(id)) continue
      byId.set(id, {
        id,
        description: String(tier?.description || '').trim(),
        images: normalizeImages(tier?.images),
      })
    }
  }

  return PRICE_TIER_IDS.map((id) => byId.get(id) || { id, description: '', images: [] })
}

function normalizeCopy(source = {}, fallback = {}) {
  const next = {}
  for (const key of COPY_FIELDS) {
    const raw = source[key]
    if (typeof raw === 'string') {
      next[key] = raw.trim()
    } else if (typeof fallback[key] === 'string') {
      next[key] = fallback[key]
    } else {
      next[key] = ''
    }
  }
  return next
}

function collectPublicIds(images = []) {
  return [
    ...new Set(
      images
        .map((image) => String(image?.publicId || '').trim())
        .filter(Boolean),
    ),
  ]
}

function collectAllPublicIds(heroImages = [], priceTiers = [], banners = [], promoBanners = []) {
  const tierImages = (priceTiers || []).flatMap((tier) => tier.images || [])
  // Ảnh dùng chung giữa hero/banner/promo vẫn còn trong nextIds → không bị xóa
  return [...new Set([...collectPublicIds([...heroImages, ...tierImages]), ...bannerPublicIds(banners, promoBanners)])]
}

async function deleteRemovedImages(previousIds = [], nextIds = []) {
  const nextSet = new Set(nextIds)
  const removedIds = previousIds.filter((id) => !nextSet.has(id))
  if (removedIds.length === 0) return
  await Promise.allSettled(removedIds.map((publicId) => deleteCloudinaryImage(publicId)))
}

const plain = (value) => (value?.toObject ? value.toObject() : value)

function serializeLanding(doc) {
  return {
    heroImages: doc.heroImages || [],
    heroAutoPlayMs: doc.heroAutoPlayMs || 5000,
    priceTiers: normalizePriceTiers(doc.priceTiers),
    banners: plain(doc.banners) || [],
    promoBanners: plain(doc.promoBanners) || [],
    announcement: normalizeAnnouncement(plain(doc.announcement)),
    ...normalizeCopy(doc),
  }
}

async function getOrCreateLandingSettings() {
  let doc = await SiteSettings.findOne({ key: LANDING_KEY })
  if (!doc) {
    doc = await SiteSettings.create({
      key: LANDING_KEY,
      heroImages: [],
      heroAutoPlayMs: 5000,
      priceTiers: normalizePriceTiers([]),
    })
  }
  return doc
}

router.get('/landing', async (_req, res, next) => {
  try {
    const doc = await getOrCreateLandingSettings()
    res.json({
      success: true,
      data: serializeLanding(doc),
    })
  } catch (error) {
    next(error)
  }
})

router.put('/landing', requireAuth, async (req, res, next) => {
  try {
    const existing = await getOrCreateLandingSettings()
    // Chỉ field có trong body mới bị thay; field vắng mặt giữ nguyên (và không xóa ảnh Cloudinary của nó).
    const heroImages = Array.isArray(req.body?.heroImages)
      ? normalizeImages(req.body.heroImages)
      : existing.heroImages || []
    const existingTiers = normalizePriceTiers(existing.priceTiers)
    const sentTiers = new Map(
      (Array.isArray(req.body?.priceTiers) ? req.body.priceTiers : []).map((tier) => [String(tier?.id || '').trim(), tier]),
    )
    const priceTiers = existingTiers.map((tier) => {
      const sent = sentTiers.get(tier.id)
      if (!sent) return tier
      return {
        id: tier.id,
        description: typeof sent.description === 'string' ? sent.description.trim() : tier.description,
        images: Array.isArray(sent.images) ? normalizeImages(sent.images) : tier.images,
      }
    })
    const autoPlay = Number(req.body?.heroAutoPlayMs)
    const heroAutoPlayMs =
      req.body?.heroAutoPlayMs === undefined
        ? existing.heroAutoPlayMs || 5000
        : Number.isFinite(autoPlay) && autoPlay >= 2000 && autoPlay <= 30000 ? autoPlay : 5000

    const copy = normalizeCopy(req.body, existing)
    const existingBanners = plain(existing.banners) || []
    const existingPromos = plain(existing.promoBanners) || []
    const { banners, promoBanners, announcement } = mergeBannerSettings(req.body, {
      banners: existingBanners,
      promoBanners: existingPromos,
      announcement: plain(existing.announcement),
    })

    const previousIds = collectAllPublicIds(existing.heroImages, existing.priceTiers, existingBanners, existingPromos)
    const nextIds = collectAllPublicIds(heroImages, priceTiers, banners, promoBanners)

    const doc = await SiteSettings.findOneAndUpdate(
      { key: LANDING_KEY },
      { $set: { heroImages, heroAutoPlayMs, priceTiers, banners, promoBanners, announcement, ...copy } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    )

    await deleteRemovedImages(previousIds, nextIds).catch(() => null)

    res.json({
      success: true,
      data: serializeLanding(doc),
    })
  } catch (error) {
    next(error)
  }
})

export default router

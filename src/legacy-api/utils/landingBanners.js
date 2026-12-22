import { randomUUID } from 'node:crypto'

/** Giới hạn banner trang chủ (Cài đặt > Banner / Hero). */
export const MAX_BANNERS = 8
export const MAX_PROMO_BANNERS = 4

const ALIGNS = ['left', 'center', 'right']
const THEMES = ['light', 'dark']

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Link nút: đường dẫn nội bộ "/…" (không "//"), "#id" hoặc http(s). Còn lại (javascript:, data:…) → rỗng. */
export function safeLink(value) {
  const link = text(value, 500)
  if (!link) return ''
  if (link.startsWith('#')) return link
  if (link.startsWith('/') && !link.startsWith('//')) return link
  return /^https?:\/\/[^\s]+$/i.test(link) ? link : ''
}

/** Ảnh banner: chỉ nhận URL http(s); publicId giữ để xóa trên Cloudinary khi gỡ. */
export function normalizeBannerImage(image) {
  if (!image || typeof image !== 'object') return null
  const url = text(image.url, 1000)
  if (!/^https?:\/\//i.test(url)) return null
  return { url, publicId: text(image.publicId, 300) }
}

function normalizeDate(value) {
  if (value === null || value === undefined || value === '') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function normalizeBanners(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const result = []
  for (const raw of list) {
    if (result.length >= MAX_BANNERS) break
    const image = normalizeBannerImage(raw?.image)
    if (!image) continue
    let id = text(raw?.id, 80) || randomUUID()
    if (seen.has(id)) id = randomUUID()
    seen.add(id)
    const startAt = normalizeDate(raw?.startAt)
    let endAt = normalizeDate(raw?.endAt)
    if (startAt && endAt && endAt <= startAt) endAt = null
    result.push({
      id,
      image,
      mobileImage: normalizeBannerImage(raw?.mobileImage),
      eyebrow: text(raw?.eyebrow, 80),
      title: text(raw?.title, 160),
      subtitle: text(raw?.subtitle, 320),
      ctaText: text(raw?.ctaText, 40),
      ctaLink: safeLink(raw?.ctaLink),
      ctaText2: text(raw?.ctaText2, 40),
      ctaLink2: safeLink(raw?.ctaLink2),
      align: ALIGNS.includes(raw?.align) ? raw.align : 'left',
      theme: THEMES.includes(raw?.theme) ? raw.theme : 'dark',
      active: raw?.active !== false,
      startAt,
      endAt,
    })
  }
  return result
}

export function normalizePromoBanners(list) {
  if (!Array.isArray(list)) return []
  const result = []
  for (const raw of list) {
    if (result.length >= MAX_PROMO_BANNERS) break
    const image = normalizeBannerImage(raw?.image)
    if (!image) continue
    result.push({
      id: text(raw?.id, 80) || randomUUID(),
      image,
      title: text(raw?.title, 120),
      subtitle: text(raw?.subtitle, 240),
      ctaText: text(raw?.ctaText, 40),
      ctaLink: safeLink(raw?.ctaLink),
      active: raw?.active !== false,
    })
  }
  return result
}

export function normalizeAnnouncement(raw) {
  const announcement = raw && typeof raw === 'object' ? raw : {}
  const textValue = text(announcement.text, 200)
  return {
    text: textValue,
    link: safeLink(announcement.link),
    // Không có chữ thì không bật được
    active: Boolean(announcement.active) && Boolean(textValue),
  }
}

/** publicId của mọi ảnh banner/promo — dùng so cũ/mới để xóa ảnh bị gỡ. */
export function bannerPublicIds(banners = [], promoBanners = []) {
  return [
    ...(banners || []).flatMap((banner) => [banner?.image?.publicId, banner?.mobileImage?.publicId]),
    ...(promoBanners || []).map((promo) => promo?.image?.publicId),
  ].filter(Boolean)
}

/**
 * PUT /settings/landing: chỉ trường có trong body mới bị thay; vắng mặt → giữ bản đang lưu (đã ở dạng plain object).
 */
export function mergeBannerSettings(body = {}, existing = {}) {
  return {
    banners: Array.isArray(body?.banners) ? normalizeBanners(body.banners) : existing.banners || [],
    promoBanners: Array.isArray(body?.promoBanners)
      ? normalizePromoBanners(body.promoBanners)
      : existing.promoBanners || [],
    announcement: normalizeAnnouncement(
      body?.announcement && typeof body.announcement === 'object' ? body.announcement : existing.announcement,
    ),
  }
}

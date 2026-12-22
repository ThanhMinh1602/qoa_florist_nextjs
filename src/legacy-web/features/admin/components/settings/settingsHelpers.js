import { uploadImagesApi } from '../../../../api/uploadsApi'
import { LANDING_COPY_DEFAULTS } from '../../../../constants/landingCopy'
import { PRICE_TIERS } from '../../../../constants/priceTiers'
import { resizeImageFiles } from '../../../../utils/resizeImage'

export const COPY_FIELD_KEYS = Object.keys(LANDING_COPY_DEFAULTS)

export function createLocalId() {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function revokePreviewUrl(image) {
  if (image?.previewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(image.previewUrl)
  }
}

export function emptyTierState() {
  return PRICE_TIERS.map((tier) => ({
    id: tier.id,
    description: tier.description,
    images: [],
  }))
}

export function hydrateTierState(savedTiers = []) {
  const byId = new Map((savedTiers || []).map((tier) => [tier.id, tier]))
  return PRICE_TIERS.map((tier) => {
    const saved = byId.get(tier.id)
    return {
      id: tier.id,
      description: saved?.description?.trim() || tier.description,
      images: (saved?.images || []).map((image) => ({
        id: image.id,
        url: image.url,
        publicId: image.publicId || '',
        file: null,
        previewUrl: null,
      })),
    }
  })
}

export function mapFilesToImages(files) {
  return files.map((file) => {
    const previewUrl = URL.createObjectURL(file)
    return {
      id: createLocalId(),
      url: previewUrl,
      previewUrl,
      publicId: '',
      file,
    }
  })
}

export async function resolveUploadedImages(images) {
  const pending = images.filter((image) => image.file)
  let uploadedByIndex = []

  if (pending.length > 0) {
    const resized = await resizeImageFiles(
      pending.map((image) => image.file),
      { maxWidth: 1920, maxHeight: 1920, quality: 0.85 },
    )
    const result = await uploadImagesApi(resized, { folder: 'settings' })
    uploadedByIndex = result.data || []
    if (uploadedByIndex.length !== pending.length) {
      throw new Error('Upload ảnh không đủ số lượng.')
    }
  }

  let uploadIndex = 0
  return images.map((image) => {
    if (!image.file) {
      return {
        id: image.id,
        url: image.url,
        publicId: image.publicId || '',
      }
    }
    const uploaded = uploadedByIndex[uploadIndex]
    uploadIndex += 1
    return {
      id: uploaded.id || image.id,
      url: uploaded.url,
      publicId: uploaded.publicId || '',
    }
  })
}

/** ISO / Date → giá trị ô datetime-local (giờ máy). */
export function toLocalDateTimeInput(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** Ô datetime-local (giờ máy) → ISO, rỗng → null. */
export function fromLocalDateTimeInput(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/**
 * Upload mọi ảnh mới (file) của banner + banner khuyến mãi trong một lần, trả bản sạch để gửi API
 * (ảnh { url, publicId }, lịch dạng ISO). Ảnh đã lưu giữ nguyên.
 */
export async function resolveBannerUploads(banners = [], promos = []) {
  const slots = []
  for (const banner of banners) {
    if (banner.image) slots.push(banner.image)
    if (banner.mobileImage) slots.push(banner.mobileImage)
  }
  for (const promo of promos) if (promo.image) slots.push(promo.image)

  const resolved = await resolveUploadedImages(slots.map((image, index) => ({ ...image, id: String(index) })))
  const byRef = new Map(slots.map((image, index) => [image, { url: resolved[index].url, publicId: resolved[index].publicId || '' }]))
  const clean = (image) => (image ? byRef.get(image) : null)

  return {
    banners: banners
      .filter((banner) => banner.image)
      .map((banner) => ({
        id: banner.id,
        image: clean(banner.image),
        mobileImage: clean(banner.mobileImage),
        eyebrow: banner.eyebrow.trim(),
        title: banner.title.trim(),
        subtitle: banner.subtitle.trim(),
        ctaText: banner.ctaText.trim(),
        ctaLink: banner.ctaLink.trim(),
        ctaText2: banner.ctaText2.trim(),
        ctaLink2: banner.ctaLink2.trim(),
        align: banner.align,
        theme: banner.theme,
        active: banner.active,
        startAt: fromLocalDateTimeInput(banner.startAt),
        endAt: fromLocalDateTimeInput(banner.endAt),
      })),
    promoBanners: promos
      .filter((promo) => promo.image)
      .map((promo) => ({
        id: promo.id,
        image: clean(promo.image),
        title: promo.title.trim(),
        subtitle: promo.subtitle.trim(),
        ctaText: promo.ctaText.trim(),
        ctaLink: promo.ctaLink.trim(),
        active: promo.active,
      })),
  }
}

export function reorderList(list, fromId, toId) {
  if (!fromId || !toId || fromId === toId) return list
  const fromIndex = list.findIndex((item) => item.id === fromId)
  const toIndex = list.findIndex((item) => item.id === toId)
  if (fromIndex < 0 || toIndex < 0) return list
  const next = [...list]
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item)
  return next
}

export function moveInList(list, id, direction) {
  const index = list.findIndex((item) => item.id === id)
  if (index < 0) return list
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= list.length) return list
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(nextIndex, 0, item)
  return next
}

/**
 * PUT /settings/landing chỉ nhận đúng các trường trang đang sửa (backend merge theo trường có mặt).
 * Không trộn snapshot SWR cũ — tránh ghi đè trường do trang khác vừa lưu.
 */
export function buildLandingPayload(patch = {}) {
  return Object.fromEntries(
    Object.entries(patch).map(([key, value]) => [
      key,
      COPY_FIELD_KEYS.includes(key) ? String(value ?? '').trim() : value,
    ]),
  )
}

/** Kết quả sau khi lưu: ưu tiên bản server trả về, không có thì ghép payload vào snapshot hiện tại. */
export function mergeSavedSettings(settings, result, payload) {
  return result?.data || { ...(settings || {}), ...payload }
}

export const SETTINGS_MENU_ITEMS = [
  {
    to: 'guide',
    icon: 'menu_book',
    title: 'Hướng dẫn vận hành',
    description: 'Cách đếm SP cần làm, đơn cần giao, nhập kho và phụ kiện.',
  },
  {
    to: 'backup',
    icon: 'backup',
    title: 'Sao lưu dữ liệu',
    description: 'Xuất Excel và xem bản sao MongoDB hằng ngày.',
  },
  {
    to: 'viettel-post',
    icon: 'local_shipping',
    title: 'Viettel Post',
    description: 'Người gửi, dịch vụ, tem khi lên đơn VTP.',
  },
  {
    to: 'google-calendar',
    icon: 'calendar_month',
    title: 'Google Calendar',
    description: 'Kết nối, Calendar ID, Gmail share và giờ nhắc.',
  },
  {
    to: 'hero',
    icon: 'view_carousel',
    title: 'Banner / Hero',
    description: 'Slider đầu trang, thanh thông báo, banner khuyến mãi.',
  },
  {
    to: 'sections',
    icon: 'title',
    title: 'Tiêu đề các section',
    description: 'Mức giá, bán chạy và khối thiệp số.',
  },
  {
    to: 'footer',
    icon: 'vertical_align_bottom',
    title: 'Footer',
    description: 'Brand, tagline, email và số Zalo.',
  },
  {
    to: 'price-tiers',
    icon: 'sell',
    title: 'Giới thiệu theo mức giá',
    description: 'Ảnh và mô tả cho 4 mức giá trên trang chủ.',
  },
]

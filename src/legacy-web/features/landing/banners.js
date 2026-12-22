/**
 * Banner trang chủ (Cài đặt > Banner / Hero). Hàm thuần — dùng chung trang chủ, preview admin và test.
 * Backend chuẩn hoá ở src/legacy-api/utils/landingBanners.js.
 */

export const MAX_BANNERS = 8
export const MAX_PROMO_BANNERS = 4

// Copy mặc định của slide 1 trước đây (constants/landingCopy) — chủ shop chưa đổi thì dùng copy mới.
const LEGACY_HERO_TITLE = 'Hoa handmade chọn tay.\nThiệp số gắn QR.'

/** Banner đang hiển thị: bật + trong khung giờ (startAt/endAt rỗng = không giới hạn). */
export function isBannerLive(banner, now = new Date()) {
  if (!banner?.image?.url || banner.active === false) return false
  const time = now.getTime()
  if (banner.startAt && new Date(banner.startAt).getTime() > time) return false
  if (banner.endAt && new Date(banner.endAt).getTime() <= time) return false
  return true
}

/** Trạng thái hiển thị cho admin: 'off' | 'scheduled' | 'expired' | 'live'. */
export function bannerStatus(banner, now = new Date()) {
  if (banner?.active === false) return 'off'
  if (banner?.startAt && new Date(banner.startAt).getTime() > now.getTime()) return 'scheduled'
  if (banner?.endAt && new Date(banner.endAt).getTime() <= now.getTime()) return 'expired'
  return 'live'
}

/** Ảnh có thật để dựng slide mặc định: ảnh hero đã upload trước, rồi ảnh chính sản phẩm (bán chạy trước). Không trùng. */
export function collectPhotoPool(heroImages = [], products = []) {
  const urls = [
    ...(heroImages || []).map((image) => image?.url),
    ...(products || []).map((product) => product?.mainImage),
  ].filter(Boolean)
  return [...new Set(urls)]
}

/**
 * 3 slide mặc định khi chủ shop chưa tạo banner. publicId rỗng: lưu lại từ mẫu này không bao giờ làm xóa ảnh gốc.
 * Không đủ ảnh → ít slide hơn (không lặp ảnh).
 */
export function buildDefaultBanners({ heroImages = [], products = [], copy = {} } = {}) {
  const pool = collectPhotoPool(heroImages, products)
  const heroUrls = new Set((heroImages || []).map((image) => image?.url))
  const ownTitle = copy.heroTitle && copy.heroTitle !== LEGACY_HERO_TITLE
  const slides = [
    {
      id: 'default-handmade',
      eyebrow: 'Hoa handmade',
      title: ownTitle ? copy.heroTitle : 'Hoa handmade\ncho mọi dịp',
      subtitle: ownTitle
        ? copy.heroSubtitle
        : 'Từng cành hoa uốn bằng tay, bó theo dịp và ngân sách của bạn. Giữ được rất lâu, không cần tưới.',
      ctaText: copy.heroCtaPrimary || 'Khám phá bộ sưu tập',
      ctaLink: '/shop',
      ctaText2: copy.heroCtaSecondary || 'Tạo thiệp lời chúc',
      ctaLink2: '/shop/card',
      align: 'left',
    },
    {
      id: 'default-qr',
      eyebrow: 'Thiệp QR 3D',
      title: 'Mở thiệp ra\nlà một bất ngờ',
      subtitle: 'Gắn thiệp QR vào bó hoa. Người nhận quét mã là thấy lời chúc của bạn với hiệu ứng 3D, không cần cài ứng dụng.',
      ctaText: 'Xem thử thiệp',
      ctaLink: '/shop/card',
      align: 'left',
    },
    {
      id: 'default-bestsellers',
      eyebrow: 'Bán chạy',
      title: 'Những bó hoa\nđược chọn nhiều nhất',
      subtitle: 'Các mẫu khách đặt nhiều nhất ở QOA, từ hộp hoa nhỏ xinh tới bó trăm bông.',
      ctaText: 'Xem mẫu bán chạy',
      ctaLink: '/shop?sort=popular',
      align: 'left',
    },
  ]
  return slides.slice(0, pool.length).map((slide, index) => ({
    ctaText2: '',
    ctaLink2: '',
    theme: 'dark',
    active: true,
    startAt: null,
    endAt: null,
    mobileImage: null,
    ...slide,
    image: { url: pool[index], publicId: '' },
    // Ảnh sản phẩm là ảnh dọc: trên màn ngang đặt trong khung vòm thay vì cắt tràn viền (chỉ ở slide mặc định)
    frame: heroUrls.has(pool[index]) ? undefined : 'arch',
  }))
}

/** Slide cho trang chủ: banner đang hiển thị, không có thì slide mặc định. */
export function resolveHeroBanners({ banners = [], heroImages = [], products = [], copy = {}, now = new Date() } = {}) {
  const live = (banners || []).filter((banner) => isBannerLive(banner, now)).slice(0, MAX_BANNERS)
  return live.length ? live : buildDefaultBanners({ heroImages, products, copy })
}

/**
 * Banner khuyến mãi mặc định: 2 ô dẫn vào trang có thật. Ảnh tránh 3 ảnh đầu (đã dùng ở hero);
 * ô "dưới 100k" lấy ảnh một mẫu thật sự dưới 100k để ảnh khớp lời.
 */
export function buildDefaultPromos({ heroImages = [], products = [] } = {}) {
  const pool = collectPhotoPool(heroImages, products)
  const heroUsed = new Set(pool.length > 5 ? pool.slice(0, 3) : [])
  const free = (url) => url && !heroUsed.has(url)
  const cheap = (products || []).find((product) => Number(product?.price) > 0 && Number(product.price) < 100000 && free(product.mainImage))
  const cheapUrl = cheap?.mainImage
  const otherUrl = pool.find((url) => free(url) && url !== cheapUrl)
  const promos = [
    cheapUrl && {
      id: 'default-under-100',
      title: 'Quà nhỏ dưới 100k',
      subtitle: 'Hộp hoa, ly hoa, chậu hoa xinh xắn cho những lời cảm ơn hằng ngày.',
      ctaText: 'Xem mẫu dưới 100k',
      ctaLink: '/shop?price=under-100',
      image: { url: cheapUrl, publicId: '' },
    },
    otherUrl && {
      id: 'default-custom',
      title: 'Bó theo ý bạn',
      subtitle: 'Nhắn shop màu hoa, ngày giao và lời chúc. Shop bó theo đơn và gắn thiệp QR riêng.',
      ctaText: 'Xem cách đặt',
      ctaLink: '#cach-dat',
      image: { url: otherUrl, publicId: '' },
    },
  ]
  return promos.filter(Boolean).map((promo) => ({ active: true, ...promo }))
}

export function resolvePromoBanners({ promoBanners = [], heroImages = [], products = [] } = {}) {
  const live = (promoBanners || []).filter((promo) => promo?.image?.url && promo.active !== false).slice(0, MAX_PROMO_BANNERS)
  return live.length ? live : buildDefaultPromos({ heroImages, products })
}

/** Link ngoài (http) mở tab mới; link nội bộ "/…" đi bằng router; "#id" cuộn tại chỗ. */
export function linkKind(link = '') {
  if (!link) return 'none'
  if (link.startsWith('#')) return 'hash'
  if (link.startsWith('/') && !link.startsWith('//')) return 'route'
  return /^https?:\/\//i.test(link) ? 'external' : 'none'
}

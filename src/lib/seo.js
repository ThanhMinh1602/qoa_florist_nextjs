/**
 * SEO thuần (không DB, không Next) — metadata, JSON-LD, sitemap, robots. Test ở tests/seo.test.mjs.
 * Phần đọc DB nằm ở src/services/seo.js.
 */
import { OCCASIONS } from '../legacy-web/constants/occasions.js'
import { isProductInStock } from '../legacy-web/features/shop/shopUtils.js'

export const SITE_NAME = 'QOA Florist'
// Trang riêng tư / quản trị: không index, không đưa vào sitemap, chặn trong robots.
export const PRIVATE_ROOTS = ['admin', 'q', 'tra-cuu-don', 'demo']

export function siteBaseUrl(env = process.env) {
  return String(env.NEXT_PUBLIC_PUBLIC_BASE_URL || 'http://localhost:3002').replace(/\/+$/, '')
}

export function absoluteUrl(path = '/', base = siteBaseUrl()) {
  if (/^https?:\/\//i.test(path)) return path
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

/** Ảnh chia sẻ 1200x630 qua Cloudinary (f_jpg: Zalo/Facebook crawler chắc chắn đọc được). URL khác Cloudinary giữ nguyên. */
export function ogImageUrl(url, base = siteBaseUrl()) {
  if (!url || typeof url !== 'string') return ''
  const marker = '/image/upload/'
  const idx = url.indexOf(marker)
  if (idx < 0) return absoluteUrl(url, base)
  const rest = url.slice(idx + marker.length)
  // Bỏ transform cũ (đoạn đầu dạng "w_800,c_limit,...") trước khi gắn transform mới.
  const first = rest.split('/')[0]
  const clean = /^[a-z]{1,3}_[^/]+$/.test(first) && first.includes(',') ? rest.slice(first.length + 1) : rest
  return `${url.slice(0, idx + marker.length)}w_1200,h_630,c_fill,g_auto,f_jpg,q_auto/${clean}`
}

/** HTML/rich text → chữ thường, gọn, cắt theo độ dài (cắt ở khoảng trắng, thêm …). */
export function plainText(value, max = 160) {
  const text = String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6))}…`
}

function vnd(value) {
  return Number(value) > 0 ? Math.round(Number(value)) : 0
}

function priceText(value) {
  return `${new Intl.NumberFormat('vi-VN').format(vnd(value))}₫`
}

export function productDescription(product) {
  const own = plainText(product?.description)
  if (own) return own
  const price = vnd(product?.price) ? ` Giá ${priceText(product.price)}.` : ''
  return `${product?.name} - hoa handmade làm theo đơn tại ${SITE_NAME}.${price} Đặt qua Messenger, giao tận nơi.`
}

export function productMetadata(product, base = siteBaseUrl()) {
  const path = `/shop/product/${product.id}`
  const title = `${product.name} | ${SITE_NAME}`
  const description = productDescription(product)
  const image = ogImageUrl(product.mainImage || product.images?.[0]?.url, base)
  const images = image ? [{ url: image, width: 1200, height: 630, alt: product.name }] : undefined
  const price = vnd(product.price)
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, locale: 'vi_VN', type: 'website', images },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image ? [image] : undefined },
    // Meta giá cho Facebook/Zalo; Next render ra name=, một số crawler vẫn đọc.
    other: price ? { 'product:price:amount': String(price), 'product:price:currency': 'VND' } : undefined,
  }
}

export function occasionMetadata(occasionId) {
  const occasion = OCCASIONS.find((item) => item.id === occasionId)
  if (!occasion) return null
  const title = `Hoa tặng ${occasion.name.toLowerCase()} | ${SITE_NAME}`
  const description = `Hoa handmade tặng dịp ${occasion.name.toLowerCase()}, kèm thiệp QR có lời chúc riêng. ${occasion.description}`
  return {
    title,
    description,
    alternates: { canonical: `/shop?occasion=${occasion.id}` },
    openGraph: { title, description, url: `/shop?occasion=${occasion.id}`, locale: 'vi_VN', type: 'website' },
  }
}

export function homeMetadata(copy = {}) {
  const brand = copy.footerBrand || SITE_NAME
  const title = `${brand} | Hoa handmade & thiệp QR`
  const description = plainText(copy.heroSubtitle || copy.footerTagline) || 'Hoa handmade làm theo đơn, kèm thiệp QR có lời chúc riêng.'
  return {
    title,
    description,
    alternates: { canonical: '/' },
    openGraph: { title, description, url: '/', siteName: brand, locale: 'vi_VN', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

// ---- JSON-LD ----

const CTX = 'https://schema.org'

export function productJsonLd(product, base = siteBaseUrl(), copy = {}) {
  const url = absoluteUrl(`/shop/product/${product.id}`, base)
  const images = [...new Set([product.mainImage, ...(product.images || []).map((image) => image.url)].filter(Boolean))]
    .slice(0, 6)
    .map((src) => ogImageUrl(src, base))
  const price = vnd(product.price)
  const data = {
    '@context': CTX,
    '@type': 'Product',
    name: product.name,
    description: productDescription(product),
    sku: product.code || product.id,
    url,
    brand: { '@type': 'Brand', name: copy.footerBrand || SITE_NAME },
  }
  if (images.length) data.image = images
  if (product.categories?.[0]?.name) data.category = product.categories[0].name
  if (product.materials) data.material = plainText(product.materials, 120)
  // Giá 0 = "Liên hệ" → không khai báo offer (Google yêu cầu price hợp lệ).
  if (price) {
    data.offers = {
      '@type': 'Offer',
      url,
      priceCurrency: 'VND',
      price,
      availability: isProductInStock(product) ? `${CTX}/InStock` : `${CTX}/OutOfStock`,
      itemCondition: `${CTX}/NewCondition`,
    }
  }
  return data
}

export function organizationJsonLd(copy = {}, { base = siteBaseUrl(), facebookUrl = '' } = {}) {
  const phone = String(copy.footerZaloPhone || '').replace(/\s/g, '')
  const data = {
    '@context': CTX,
    '@type': 'Florist',
    '@id': `${base}/#florist`,
    name: copy.footerBrand || SITE_NAME,
    url: base,
    logo: absoluteUrl('/logo.jpg', base),
    image: absoluteUrl('/logo.jpg', base),
    description: copy.footerTagline || undefined,
    email: copy.footerEmail || undefined,
    telephone: phone || undefined,
    areaServed: { '@type': 'Country', name: 'Việt Nam' },
    sameAs: facebookUrl ? [facebookUrl] : undefined,
  }
  return JSON.parse(JSON.stringify(data)) // bỏ field undefined
}

export function websiteJsonLd(copy = {}, base = siteBaseUrl()) {
  return {
    '@context': CTX,
    '@type': 'WebSite',
    name: copy.footerBrand || SITE_NAME,
    url: base,
    inLanguage: 'vi-VN',
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${base}/shop?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  }
}

/** items: [{ name, path }] — path tương đối. */
export function breadcrumbJsonLd(items, base = siteBaseUrl()) {
  return {
    '@context': CTX,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path, base),
    })),
  }
}

export function productBreadcrumbs(product) {
  const category = product.categories?.[0]
  return [
    { name: 'Trang chủ', path: '/' },
    { name: 'Sản phẩm', path: '/shop' },
    ...(category ? [{ name: category.name, path: `/shop?cat=${encodeURIComponent(category.id)}` }] : []),
    { name: product.name, path: `/shop/product/${product.id}` },
  ]
}

/** Chuỗi an toàn để nhúng trong <script type="application/ld+json"> (chặn "</script>"). */
export function jsonLdString(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '')
}

// ---- sitemap / robots ----

export function sitemapEntries({ products = [], base = siteBaseUrl(), now = new Date() } = {}) {
  const page = (path, changeFrequency, priority, lastModified = now, images) => ({
    url: absoluteUrl(path, base),
    lastModified,
    changeFrequency,
    priority,
    ...(images?.length ? { images } : {}),
  })
  return [
    page('/', 'weekly', 1),
    page('/shop', 'daily', 0.9),
    page('/shop/card', 'monthly', 0.6),
    ...OCCASIONS.map((occasion) => page(`/shop?occasion=${occasion.id}`, 'weekly', 0.5)),
    ...products.map((product) =>
      page(`/shop/product/${product.id}`, 'weekly', 0.8, product.updatedAt || product.createdAt || now,
        product.mainImage ? [product.mainImage] : undefined),
    ),
  ]
}

export function robotsConfig(base = siteBaseUrl()) {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/q/', '/api/', '/tra-cuu-don', '/demo/'] },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  }
}

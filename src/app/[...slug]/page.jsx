import { notFound } from 'next/navigation'
import JsonLd from '../../components/JsonLd'
import LegacyEntry from '../../components/LegacyEntry'
import ProductNoscript from '../../components/ProductNoscript'
import {
  breadcrumbJsonLd, PRIVATE_ROOTS, productBreadcrumbs, productJsonLd, productMetadata, siteBaseUrl,
} from '../../lib/seo'
import { getPublicProduct } from '../../services/catalog'
import { getSeoCopy } from '../../services/seo'

// Nhóm route đầu tiên mà SPA (legacy-web/App.jsx) xử lý. Ngoài danh sách → 404 thật.
const SPA_ROOTS = new Set(['shop', 'q', 'admin', 'demo', 'tra-cuu-don'])
// Trang riêng tư (thiệp theo mã, quản trị, tra cứu đơn): không cho index.
const PRIVATE = new Set(PRIVATE_ROOTS)

/** /shop/product/:id → sản phẩm công khai; false = không phải trang SP; null = không có/đã ẩn (404); undefined = lỗi DB (để SPA tự xử lý). */
async function loadProduct(slug) {
  if (slug?.[0] !== 'shop' || slug[1] !== 'product' || !slug[2] || slug.length > 3) return false
  try {
    return await getPublicProduct(decodeURIComponent(slug[2]))
  } catch {
    return undefined
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  if (PRIVATE.has(slug?.[0])) return { robots: { index: false, follow: false } }
  if (slug?.[0] === 'shop' && slug[1] === 'card' && !slug[2]) {
    const title = 'Tạo thiệp QR lời chúc | QOA Florist'
    const description = 'Tạo thiệp số có lời chúc riêng, gắn mã QR vào bó hoa - người nhận quét là mở ra hiệu ứng 3D.'
    return {
      title,
      description,
      alternates: { canonical: '/shop/card' },
      openGraph: { title, description, url: '/shop/card', locale: 'vi_VN', type: 'website' },
    }
  }
  const product = await loadProduct(slug)
  return product ? productMetadata(product) : {}
}

export default async function LegacyPage({ params }) {
  const { slug } = await params
  if (!SPA_ROOTS.has(slug?.[0])) notFound()
  const product = await loadProduct(slug)
  if (product === null) notFound()
  if (!product) return <LegacyEntry />
  const copy = await getSeoCopy()
  return (
    <>
      <JsonLd data={productJsonLd(product, siteBaseUrl(), copy)} />
      <JsonLd data={breadcrumbJsonLd(productBreadcrumbs(product))} />
      <LegacyEntry />
      <ProductNoscript product={product} />
    </>
  )
}

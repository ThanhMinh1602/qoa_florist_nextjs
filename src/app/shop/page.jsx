import JsonLd from '../../components/JsonLd'
import LegacyEntry from '../../components/LegacyEntry'
import { breadcrumbJsonLd, occasionMetadata } from '../../lib/seo'

const SHOP_META = {
  title: 'Sản phẩm | QOA Florist',
  description: 'Xem hoa handmade của QOA Florist, lọc theo danh mục và mức giá. Đặt qua Messenger, giao tận nơi.',
  alternates: { canonical: '/shop' },
  openGraph: { title: 'Sản phẩm | QOA Florist', url: '/shop', locale: 'vi_VN', type: 'website' },
}

// ?occasion=<id> là landing theo dịp (có trong sitemap) → metadata riêng; các bộ lọc khác canonical về /shop.
export async function generateMetadata({ searchParams }) {
  const { occasion } = await searchParams
  return (typeof occasion === 'string' && occasionMetadata(occasion)) || SHOP_META
}

export default function ShopPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: 'Trang chủ', path: '/' }, { name: 'Sản phẩm', path: '/shop' }])} />
      <LegacyEntry />
    </>
  )
}

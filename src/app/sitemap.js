import { sitemapEntries } from '../lib/seo'
import { getSitemapProducts } from '../services/seo'

// Đọc DB mỗi lần crawl (không cache lúc build — build có thể không có DB).
export const dynamic = 'force-dynamic'

export default async function sitemap() {
  return sitemapEntries({ products: await getSitemapProducts() })
}

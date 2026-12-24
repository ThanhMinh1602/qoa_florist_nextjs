import 'server-only'
import { connectDB } from '../lib/db/mongoose'
import { Product } from '../legacy-api/models/Product'
import { SiteSettings } from '../legacy-api/models/SiteSettings'
import { mergeLandingCopy } from '../legacy-web/constants/landingCopy'
import { getFacebookPageUrl } from '../legacy-web/utils/facebook'

/** Copy trang chủ/footer từ Cài đặt (đã gộp mặc định). Lỗi DB → mặc định, SEO không làm sập trang. */
export async function getSeoCopy() {
  try {
    await connectDB()
    const doc = await SiteSettings.findOne({ key: 'landing' }).lean()
    return mergeLandingCopy(doc)
  } catch {
    return mergeLandingCopy()
  }
}

export const facebookUrl = () => getFacebookPageUrl()

/** Mọi sản phẩm đang bán cho sitemap. */
export async function getSitemapProducts() {
  try {
    await connectDB()
    const docs = await Product.find({ active: true, deletedAt: null })
      .select('id images updatedAt createdAt')
      .lean()
    return docs.map((doc) => ({
      id: doc.id,
      mainImage: doc.images?.find((image) => image.isMain)?.url || doc.images?.[0]?.url || '',
      updatedAt: doc.updatedAt,
      createdAt: doc.createdAt,
    }))
  } catch {
    return []
  }
}

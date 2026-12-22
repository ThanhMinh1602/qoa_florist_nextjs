import 'server-only'
import { connectDB } from '../lib/db/mongoose'
import { Product } from '../legacy-api/models/Product'
import { Category } from '../legacy-api/models/Category'

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function publicProduct(product, categoryMap) {
  const images = product.images || []
  const price = product.sellPrice || product.listPrice || 0
  const categoryIds = product.categoryIds || []
  const colors = product.colors?.length
    ? product.colors
    : Array.from({ length: Math.ceil(images.length / 3) }, (_, index) => ({
        id: `${product.id}-legacy-${index}`,
        name: index === 0 ? 'Mặc định' : `Màu ${index + 1}`,
        hex: '#C4A484',
        images: images.slice(index * 3, index * 3 + 3).map((image, imageIndex) => ({
          ...image,
          isMain: imageIndex === 0,
        })),
      }))
  // Không lộ số tồn kho theo màu ra công khai — UI chỉ cần inStock.
  // Hoa làm theo đơn + tồn kho nội bộ chưa chuẩn → mặc định luôn "còn hàng" với khách;
  // bật PUBLIC_SHOW_STOCK=1 khi tồn kho đã được đếm lại chính xác.
  const showStock = process.env.PUBLIC_SHOW_STOCK === '1'
  const publicColors = colors.map(({ stock, ...color }) => ({
    ...color,
    inStock: !showStock || stock === undefined || stock === null || Number(stock) > 0,
  }))
  return {
    id: product.id,
    code: product.code,
    name: product.name,
    materials: product.materials || '',
    description: product.description || '',
    images,
    colors: publicColors,
    mainImage: images.find((image) => image.isMain)?.url || images[0]?.url || '',
    price,
    listPrice: product.listPrice || price,
    makeMinutes: product.makeMinutes || 0,
    categoryIds,
    categories: categoryIds.map((id) => categoryMap.get(id)).filter(Boolean),
    soldCount: product.soldCount || 0,
  }
}

async function categoryMapFor(products) {
  const ids = [...new Set(products.flatMap((product) => product.categoryIds || []))]
  if (!ids.length) return new Map()
  const categories = await Category.find({ id: { $in: ids } }).lean()
  return new Map(categories.map(({ id, name, slug }) => [id, { id, name, slug }]))
}

export async function getPublicCatalog({
  page = 1, limit = 12, q, tag, category, categoryId, minPrice, maxPrice, sort,
} = {}) {
  const safePage = Math.max(1, Math.floor(Number(page) || 1))
  const safeLimit = Math.min(48, Math.max(1, Math.floor(Number(limit) || 12)))
  await connectDB()
  const filter = { active: true, deletedAt: null }
  const andClauses = []
  if (String(q || '').trim()) {
    const regex = new RegExp(escapeRegex(String(q).trim().slice(0, 100)), 'i')
    andClauses.push({ $or: ['name', 'code', 'description', 'materials'].map((key) => ({ [key]: regex })) })
  }
  if (String(tag || '').trim()) {
    const regex = new RegExp(escapeRegex(String(tag).trim().slice(0, 100)), 'i')
    andClauses.push({ $or: ['name', 'description', 'materials'].map((key) => ({ [key]: regex })) })
  }
  let resolvedCategoryId = String(categoryId || '').trim()
  if (!resolvedCategoryId && String(category || '').trim()) {
    const value = String(category).trim()
    const found = await Category.findOne({ active: true, $or: [{ slug: value.toLowerCase() }, { id: value }] }).lean()
    if (!found) return {
      success: true, data: [],
      pagination: { page: safePage, limit: safeLimit, total: 0, hasMore: false, totalPages: 1 },
    }
    resolvedCategoryId = found.id
  }
  if (resolvedCategoryId) andClauses.push({ categoryIds: resolvedCategoryId })
  if (andClauses.length) filter.$and = andClauses
  // Giá hiệu lực = sellPrice || listPrice (giống thẻ sản phẩm). minPrice bao gồm, maxPrice KHÔNG bao gồm.
  const effectivePrice = {
    $cond: [{ $gt: [{ $ifNull: ['$sellPrice', 0] }, 0] }, '$sellPrice', { $ifNull: ['$listPrice', 0] }],
  }
  const priceExpr = []
  if (minPrice != null && minPrice !== '') priceExpr.push({ $gte: [effectivePrice, Math.max(0, Number(minPrice) || 0)] })
  if (maxPrice != null && maxPrice !== '') priceExpr.push({ $lt: [effectivePrice, Math.max(0, Number(maxPrice) || 0)] })
  if (priceExpr.length) filter.$expr = { $and: priceExpr }
  const priceSort = { price_asc: 1, price_desc: -1 }[sort]
  const sortSpec = priceSort
    ? { effectivePrice: priceSort, name: 1 }
    : {
        newest: { createdAt: -1 },
        popular: { soldCount: -1, createdAt: -1 },
      }[sort] || { name: 1 }
  const skip = (safePage - 1) * safeLimit
  // Sản phẩm có ảnh luôn lên trước (trừ khi sắp theo giá) để trang shop không mở đầu bằng ô trống.
  const hasImage = { $gt: [{ $size: { $ifNull: ['$images', []] } }, 0] }
  const [total, products] = await Promise.all([
    Product.countDocuments(filter),
    Product.aggregate([
      { $match: filter },
      { $addFields: { effectivePrice, hasImage } },
      { $sort: priceSort ? sortSpec : { hasImage: -1, ...sortSpec } },
      { $skip: skip },
      { $limit: safeLimit },
    ]),
  ])
  const categoryMap = await categoryMapFor(products)
  const data = products.map((product) => publicProduct(product, categoryMap))
  return {
    success: true,
    data,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      hasMore: safePage * safeLimit < total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  }
}

export async function getPublicProduct(id) {
  await connectDB()
  const product = await Product.findOne({ id, active: true, deletedAt: null }).lean()
  if (!product) return null
  return publicProduct(product, await categoryMapFor([product]))
}

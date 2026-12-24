import { randomBytes, randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { Product } from '../models/Product.js'
import { Category } from '../models/Category.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { findDuplicateName, nameKey, normalizeDisplayName } from '../../lib/name-key.js'
import { buildInventoryOverview } from '../../lib/inventory-overview.js'
import { isLowStock, lowStockShortBy } from '../../lib/alert-rules.js'
import { StockMovement } from '../models/StockMovement.js'
import { diffProductStock, recordStockMovements } from '../utils/orderStock.js'

const router = Router()

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Chưa xóa mềm */
const NOT_DELETED = { deletedAt: null }

/** Số đơn đang mở (chưa giao xong/hủy, chưa xóa) có chứa các sản phẩm này. */
function countOpenOrdersWithProducts(ids) {
  return CustomerRequest.countDocuments({
    ...ACTIVE_ORDER_FILTER,
    'items.productId': { $in: ids },
    shippingStatus: { $in: ['pending', 'booking', 'booked', 'shipping', 'redelivery'] },
  })
}

function openOrdersConflict(res, count) {
  return res.status(409).json({
    success: false,
    code: 'PRODUCT_IN_OPEN_ORDERS',
    openOrderCount: count,
    message: `Sản phẩm đang nằm trong ${count} đơn chưa giao xong. Thêm ?force=1 để vẫn xóa.`,
  })
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

function generateProductCode(length = 8) {
  const bytes = randomBytes(length)
  let code = ''
  for (let i = 0; i < length; i += 1) {
    code += CODE_CHARS[bytes[i] % CODE_CHARS.length]
  }
  return code
}

async function createUniqueProductCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateProductCode(8)
    const exists = await Product.exists({ code }) // gồm cả SP đã xóa mềm
    if (!exists) return code
  }
  throw new Error('Không thể tạo mã sản phẩm.')
}

/** Convert tên SP → mã (bỏ dấu, chỉ A-Z0-9) */
function codeFromProductName(name, { maxLength = 20 } = {}) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, maxLength)
}

async function createUniqueCodeFromName(name) {
  const base = codeFromProductName(name)
  if (!isValidProductCode(base)) {
    return createUniqueProductCode()
  }

  if (!(await Product.exists({ code: base }))) {
    return base
  }

  for (let index = 2; index < 100; index += 1) {
    const suffix = String(index)
    const code = `${base.slice(0, Math.max(2, 20 - suffix.length))}${suffix}`
    if (isValidProductCode(code) && !(await Product.exists({ code }))) {
      return code
    }
  }

  return createUniqueProductCode()
}

function normalizeImages(images, { enforceMain = true } = {}) {
  if (!Array.isArray(images)) return []

  const normalized = images
    .map((image) => ({
      id: image.id || randomUUID(),
      url: String(image.url || '').trim(),
      publicId: String(image.publicId || '').trim(),
      isMain: Boolean(image.isMain),
    }))
    .filter((image) => image.url)

  if (normalized.length === 0) return []

  if (!enforceMain) {
    return normalized.map((image) => ({ ...image, isMain: false }))
  }

  const mainCount = normalized.filter((image) => image.isMain).length
  if (mainCount === 0) {
    normalized[0].isMain = true
  } else if (mainCount > 1) {
    let seen = false
    for (const image of normalized) {
      if (image.isMain && !seen) {
        seen = true
      } else {
        image.isMain = false
      }
    }
  }

  return normalized
}

const MAX_IMAGES_PER_COLOR = 3
const HEX_COLOR_RE = /^#([0-9A-F]{6}|[0-9A-F]{3})$/

function normalizeHexColor(value) {
  let hex = String(value || '').trim().toUpperCase()
  if (!hex) return '#C4A484'
  if (!hex.startsWith('#')) hex = `#${hex}`
  if (/^#[0-9A-F]{3}$/.test(hex)) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
  }
  return HEX_COLOR_RE.test(hex) ? hex : '#C4A484'
}

function flattenColorImages(colors = []) {
  const images = []
  colors.forEach((color, colorIndex) => {
    ;(color.images || []).forEach((image, imageIndex) => {
      images.push({
        ...image,
        isMain: colorIndex === 0 && imageIndex === 0,
      })
    })
  })
  return images
}

function normalizeColorStock(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.trunc(number) : fallback
}

function sumColorStocks(colors = []) {
  return (colors || []).reduce((sum, color) => sum + normalizeColorStock(color?.stock, 0), 0)
}

function colorsFromLegacyImages(images = [], productStock = 0) {
  if (!images.length) return []
  const colors = []
  for (let index = 0; index < images.length; index += MAX_IMAGES_PER_COLOR) {
    const chunk = images.slice(index, index + MAX_IMAGES_PER_COLOR)
    colors.push({
      id: randomUUID(),
      name: colors.length === 0 ? 'Mặc định' : `Màu ${colors.length + 1}`,
      hex: '#C4A484',
      stock: colors.length === 0 ? normalizeColorStock(productStock, 0) : 0,
      images: chunk.map((image, imageIndex) => ({
        ...image,
        isMain: imageIndex === 0,
      })),
    })
  }
  return colors
}

function withMigratedColorStocks(colors, productStock = 0) {
  const list = Array.isArray(colors) ? colors : []
  if (!list.length) return list
  const anyExplicit = list.some((color) => color.stock !== undefined && color.stock !== null && color.stock !== '')
  if (anyExplicit) {
    return list.map((color) => ({
      ...color,
      stock: normalizeColorStock(color.stock, 0),
    }))
  }
  const legacyStock = normalizeColorStock(productStock, 0)
  return list.map((color, index) => ({
    ...color,
    stock: index === 0 ? legacyStock : 0,
  }))
}

function normalizeColors(colors, fallbackImages = [], productStock = 0) {
  let source = Array.isArray(colors) ? colors : []
  if (source.length === 0) {
    source = colorsFromLegacyImages(fallbackImages, productStock)
  }

  const normalized = source
    .map((color, colorIndex) => {
      const images = normalizeImages(color?.images, { enforceMain: false })
        .slice(0, MAX_IMAGES_PER_COLOR)
        .map((image, imageIndex) => ({
          ...image,
          isMain: imageIndex === 0,
        }))
      return {
        id: color?.id || randomUUID(),
        name:
          String(color?.name || '').trim() ||
          (colorIndex === 0 ? 'Mặc định' : `Màu ${colorIndex + 1}`),
        hex: normalizeHexColor(color?.hex),
        stock: color?.stock,
        costPrice: Math.max(0, Number(color?.costPrice) || 0),
        images,
      }
    })
    .filter((color) => color.images.length > 0 || color.name || color.hex)

  return withMigratedColorStocks(normalized, productStock)
}

function suggestedListPrice(costPrice) {
  return Math.round((Number(costPrice) || 0) * 1.7)
}

function normalizeCategoryIds(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map((item) => String(item || '').trim()).filter(Boolean))]
}

function normalizeProductCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

function isValidProductCode(code) {
  return /^[A-Z0-9]{2,20}$/.test(code)
}

function normalizeProductBody(body = {}) {
  const costPrice = Number(body.costPrice) || 0
  const otherCost = Number(body.otherCost) || 0
  const sellPrice = Number(body.sellPrice) || 0
  const listPrice =
    body.listPrice !== undefined && body.listPrice !== ''
      ? Number(body.listPrice) || 0
      : suggestedListPrice(costPrice)

  const legacyImages = normalizeImages(body.images)
  const legacyStock = Number.isFinite(Number(body.stock)) ? Math.trunc(Number(body.stock)) : 0
  const colors = normalizeColors(body.colors, legacyImages, legacyStock)
  const images = colors.length ? flattenColorImages(colors) : legacyImages
  const stock = colors.length ? sumColorStocks(colors) : legacyStock

  const payload = {
    code: normalizeProductCode(body.code),
    name: normalizeDisplayName(body.name),
    materials: body.materials?.trim() ?? '',
    description: body.description?.trim() ?? '',
    images,
    colors,
    costPrice,
    makeMinutes: Number(body.makeMinutes) || 0,
    listPrice,
    sellPrice: sellPrice || listPrice,
    otherCost,
    soldCount: Math.max(0, Math.floor(Number(body.soldCount) || 0)),
    minStock: Math.max(0, Math.trunc(Number(body.minStock) || 0)),
    stock,
    active: body.active !== false && body.active !== 'false',
  }

  if (body.categoryIds !== undefined) {
    payload.categoryIds = normalizeCategoryIds(body.categoryIds)
  }

  return payload
}

async function loadCategoryMap(categoryIds = []) {
  const ids = [...new Set(categoryIds.filter(Boolean))]
  if (!ids.length) return new Map()
  const categories = await Category.find({ id: { $in: ids } }).lean()
  return new Map(categories.map((item) => [item.id, item]))
}

function attachCategories(product, categoryMap) {
  const categoryIds = Array.isArray(product.categoryIds) ? product.categoryIds : []
  const categories = categoryIds
    .map((id) => categoryMap.get(id))
    .filter(Boolean)
    .map((item) => ({
      id: item.id,
      name: item.name,
      slug: item.slug,
    }))
  return { categoryIds, categories }
}

function resolveProductColors(product) {
  const images = product.images || []
  const rawColors =
    Array.isArray(product.colors) && product.colors.length
      ? product.colors
      : colorsFromLegacyImages(images, product.stock)
  const colors = withMigratedColorStocks(rawColors, product.stock)
  return { images, colors }
}

function serializeProduct(product, categoryMap = new Map()) {
  const { images, colors } = resolveProductColors(product)
  const { categoryIds, categories } = attachCategories(product, categoryMap)
  const stock = colors.length ? sumColorStocks(colors) : (product.stock ?? 0)
  return {
    ...product,
    images,
    colors,
    materials: product.materials || '',
    description: product.description || '',
    stock,
    minStock: Number(product.minStock) || 0,
    categoryIds,
    categories,
    mainImage: images.find((image) => image.isMain)?.url || images[0]?.url || '',
    profit: (product.sellPrice || 0) - (product.costPrice || 0) - (product.otherCost || 0),
    createdAt: product.createdAt?.toISOString?.() ?? product.createdAt,
  }
}

router.use(requireAuth)

/** Tồn kho vs nhu cầu đơn Chưa giao / Đang lên đơn — ưu tiên làm hàng. */
router.get('/inventory-overview', async (req, res, next) => {
  try {
    const [products, orders] = await Promise.all([
      Product.find({ ...NOT_DELETED }).sort({ name: 1 }).lean(),
      CustomerRequest.find({
        ...ACTIVE_ORDER_FILTER,
        status: { $ne: 'cancelled' },
        shippingStatus: { $in: ['pending', 'booking'] },
      })
        .select('id status shippingStatus shipDate orderDate deliveryDate createdAt items')
        .lean(),
    ])

    const serializedProducts = products.map((product) => {
      const { images, colors } = resolveProductColors(product)
      return {
        id: product.id,
        code: product.code,
        name: product.name,
        active: product.active !== false,
        stock: colors.length ? sumColorStocks(colors) : (product.stock ?? 0),
        colors,
        images,
        mainImage: images.find((image) => image.isMain)?.url || images[0]?.url || '',
      }
    })

    const data = buildInventoryOverview(serializedProducts, orders)
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
})

/** SP sắp hết / âm kho (stock ≤ minStock hoặc < 0), ít còn nhất trước. */
router.get('/low-stock', async (req, res, next) => {
  try {
    const products = await Product.find({ ...NOT_DELETED, active: true }).lean()
    const low = products
      .map((product) => serializeProduct(product))
      .filter((product) => isLowStock(product))
      .sort((a, b) => lowStockShortBy(b) - lowStockShortBy(a))
    const categoryMap = await loadCategoryMap(low.flatMap((item) => item.categoryIds || []))
    res.json({ success: true, data: low.map((product) => ({ ...product, ...attachCategories(product, categoryMap) })) })
  } catch (error) {
    next(error)
  }
})

/** Sửa hàng loạt: bật/tắt bán, thêm vào danh mục, đặt giá bán, đặt giá vốn. */
router.post('/bulk-update', async (req, res, next) => {
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map((id) => String(id || '').trim()).filter(Boolean))]
    if (!ids.length) return res.status(400).json({ success: false, message: 'Chưa chọn sản phẩm.' })
    const input = req.body?.set && typeof req.body.set === 'object' ? req.body.set : {}
    const $set = {}
    const update = {}
    if (input.active !== undefined) $set.active = input.active === true || input.active === 'true'
    if (input.sellPrice !== undefined && input.sellPrice !== '') {
      const price = Number(input.sellPrice)
      if (!Number.isFinite(price) || price < 0) return res.status(400).json({ success: false, message: 'Giá bán không hợp lệ.' })
      $set.sellPrice = price
    }
    if (input.costPrice !== undefined && input.costPrice !== '') {
      const cost = Number(input.costPrice)
      if (!Number.isFinite(cost) || cost < 0) return res.status(400).json({ success: false, message: 'Giá vốn không hợp lệ.' })
      $set.costPrice = cost
    }
    if (input.categoryId) {
      const categoryId = String(input.categoryId).trim()
      if (!(await Category.exists({ id: categoryId }))) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy danh mục.' })
      }
      update.$addToSet = { categoryIds: categoryId }
    }
    if (Object.keys($set).length) update.$set = $set
    if (!Object.keys(update).length) return res.status(400).json({ success: false, message: 'Chưa chọn thông tin cần cập nhật.' })

    const result = await Product.updateMany({ id: { $in: ids }, ...NOT_DELETED }, update)
    res.json({
      success: true,
      message: `Đã cập nhật ${result.modifiedCount || 0} sản phẩm.`,
      data: { matchedCount: result.matchedCount || 0, modifiedCount: result.modifiedCount || 0 },
    })
  } catch (error) {
    next(error)
  }
})

router.get('/', async (req, res, next) => {
  try {
    const { active, q } = req.query
    const filter = { ...NOT_DELETED }
    if (req.query.stock === 'low') {
      filter.active = true
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ stock: { $lte: 5 } }, { 'colors.stock': { $lte: 5 } }] },
      ]
    }
    if (active === 'true') filter.active = true
    if (active === 'false') filter.active = false

    if (q?.trim()) {
      const keyword = escapeRegex(q.trim())
      filter.$or = [
        { name: new RegExp(keyword, 'i') },
        { code: new RegExp(keyword, 'i') },
        { description: new RegExp(keyword, 'i') },
        { materials: new RegExp(keyword, 'i') },
      ]
    }

    const wantsPagination = req.query.page !== undefined || req.query.limit !== undefined

    if (!wantsPagination) {
      const products = await Product.find(filter).sort({ name: 1 }).lean()
      const categoryMap = await loadCategoryMap(products.flatMap((item) => item.categoryIds || []))
      const data = products.map((product) => serializeProduct(product, categoryMap))
      return res.json({ success: true, data })
    }

    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 25))

    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ])

    const categoryMap = await loadCategoryMap(products.flatMap((item) => item.categoryIds || []))
    const data = products.map((product) => serializeProduct(product, categoryMap))
    const totalPages = Math.max(1, Math.ceil(total / limit))

    res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total,
        totalPages,
      },
    })
  } catch (error) {
    next(error)
  }
})

router.get('/:id/stock-movements', async (req, res, next) => {
  try {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100))
    const page = Math.max(1, Number(req.query.page) || 1)
    const filter = { productId: req.params.id }
    const [total, rows] = await Promise.all([
      StockMovement.countDocuments(filter),
      StockMovement.find(filter).sort({ at: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    ])
    res.json({
      success: true,
      data: rows.map((row) => row.toJSON()),
      pagination: { page, limit, total, hasMore: page * limit < total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    })
  } catch (error) {
    next(error)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findOne({ id: req.params.id, ...NOT_DELETED }).lean()
    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' })
    }
    const categoryMap = await loadCategoryMap(product.categoryIds || [])
    res.json({
      success: true,
      data: serializeProduct(product, categoryMap),
    })
  } catch (error) {
    next(error)
  }
})

router.post('/', async (req, res, next) => {
  try {
    const payload = normalizeProductBody(req.body)
    if (!payload.name) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập tên sản phẩm.' })
    }
    payload.nameKey = nameKey(payload.name)
    const existingNames = await Product.find({ ...NOT_DELETED, $or: [{ nameKey: payload.nameKey }, { nameKey: { $exists: false } }] }).select('id name').lean()
    if (findDuplicateName(existingNames, payload.name)) {
      return res.status(409).json({ success: false, message: 'Tên sản phẩm đã tồn tại.' })
    }
    if (payload.categoryIds === undefined) payload.categoryIds = []

    if (!payload.code || !isValidProductCode(payload.code)) {
      payload.code = await createUniqueCodeFromName(payload.name)
    } else {
      const exists = await Product.exists({ code: payload.code, ...NOT_DELETED })
      if (exists) {
        return res.status(409).json({ success: false, message: 'Mã sản phẩm đã tồn tại.' })
      }
    }

    const product = await Product.create({
      id: randomUUID(),
      ...payload,
      deletedAt: null,
      createdAt: new Date(),
    })
    const lean = product.toObject()
    const categoryMap = await loadCategoryMap(lean.categoryIds || [])
    res.status(201).json({ success: true, data: serializeProduct(lean, categoryMap) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: error.keyPattern?.nameKey ? 'Tên sản phẩm đã tồn tại.' : 'Mã sản phẩm đã tồn tại.' })
    next(error)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const existing = await Product.findOne({ id: req.params.id, ...NOT_DELETED })
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' })
    }

    const merged = { ...existing.toObject(), ...req.body }
    // Tồn kho chỉ đổi khi client báo rõ updateStock === true (tránh ghi đè tồn đã bị đơn hàng trừ/hoàn).
    if (req.body.updateStock !== true) {
      const current = existing.toObject()
      merged.stock = current.stock
      if (Array.isArray(req.body.colors)) {
        merged.colors = req.body.colors.map((color) => {
          const old = (current.colors || []).find((item) => item.id === color?.id)
          return old ? { ...color, stock: old.stock } : color
        })
      }
    }
    const payload = normalizeProductBody(merged)
    if (!payload.name) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập tên sản phẩm.' })
    }
    payload.nameKey = nameKey(payload.name)
    const existingNames = await Product.find({ ...NOT_DELETED, $or: [{ nameKey: payload.nameKey }, { nameKey: { $exists: false } }] }).select('id name').lean()
    if (findDuplicateName(existingNames, payload.name, existing.id)) {
      return res.status(409).json({ success: false, message: 'Tên sản phẩm đã tồn tại.' })
    }

    if (!payload.code || !isValidProductCode(payload.code)) {
      payload.code = existing.code
    } else if (payload.code !== existing.code) {
      const exists = await Product.exists({
        code: payload.code,
        id: { $ne: existing.id },
        ...NOT_DELETED,
      })
      if (exists) {
        return res.status(409).json({ success: false, message: 'Mã sản phẩm đã tồn tại.' })
      }
    }

    const stockBefore = existing.toObject()
    Object.assign(existing, payload)
    await existing.save()
    const lean = existing.toObject()
    if (req.body.updateStock === true) {
      const at = new Date()
      await recordStockMovements(
        diffProductStock(stockBefore, lean).map((move) => ({ ...move, productId: existing.id, reason: 'adjust', by: req.user?.username || '', at })),
      )
    }
    const categoryMap = await loadCategoryMap(lean.categoryIds || [])
    res.json({ success: true, data: serializeProduct(lean, categoryMap) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: error.keyPattern?.nameKey ? 'Tên sản phẩm đã tồn tại.' : 'Mã sản phẩm đã tồn tại.' })
    next(error)
  }
})

/** Cộng tồn nhanh khi hàng về — không mở form sửa đầy đủ. */
router.post('/:id/restock', async (req, res, next) => {
  try {
    const existing = await Product.findOne({ id: req.params.id, ...NOT_DELETED })
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' })
    }

    const { colors: resolvedColors } = resolveProductColors(existing.toObject())
    const increments = Array.isArray(req.body?.colors) ? req.body.colors : []
    const fallbackQty = Math.max(0, Math.trunc(Number(req.body?.qty) || 0))
    // Dùng $inc nguyên tử để không đè tồn kho khi đơn hàng cùng lúc trừ/hoàn.
    let update
    let options = {}
    let restocked = [] // [{ colorId, colorName, qty }]

    if (resolvedColors.length) {
      const byId = new Map(
        increments
          .map((item) => [String(item?.id || '').trim(), Math.max(0, Math.trunc(Number(item?.qty) || 0))])
          .filter(([id, qty]) => id && qty > 0),
      )
      if (!byId.size) {
        return res.status(400).json({ success: false, message: 'Nhập số lượng nhập kho cho ít nhất một màu.' })
      }
      const unknown = [...byId.keys()].filter((id) => !resolvedColors.some((color) => String(color.id) === id))
      if (unknown.length) {
        return res.status(400).json({ success: false, message: 'Có màu không thuộc sản phẩm này.' })
      }
      // Sản phẩm legacy chưa lưu colors[] → ghi colors đã migrate rồi mới $inc.
      const stored = Array.isArray(existing.colors) && existing.colors.length
      if (!stored) {
        existing.colors = resolvedColors
        existing.images = flattenColorImages(resolvedColors)
        await existing.save()
      }
      const inc = { stock: 0 }
      const arrayFilters = []
      let n = 0
      for (const [id, qty] of byId) {
        inc[`colors.$[c${n}].stock`] = qty
        arrayFilters.push({ [`c${n}.id`]: id })
        inc.stock += qty
        n += 1
      }
      update = { $inc: inc }
      options = { arrayFilters }
      restocked = [...byId].map(([id, qty]) => ({ colorId: id, colorName: resolvedColors.find((color) => String(color.id) === id)?.name || '', qty }))
    } else {
      if (fallbackQty <= 0) {
        return res.status(400).json({ success: false, message: 'Nhập số lượng nhập kho lớn hơn 0.' })
      }
      update = { $inc: { stock: fallbackQty } }
      restocked = [{ colorId: '', colorName: '', qty: fallbackQty }]
    }

    const updated = await Product.findOneAndUpdate({ id: existing.id, ...NOT_DELETED }, update, { ...options, new: true })
    const lean = updated.toObject()
    const at = new Date()
    await recordStockMovements(
      restocked.map((item) => {
        const color = item.colorId ? (lean.colors || []).find((c) => String(c.id) === item.colorId) : null
        return {
          productId: existing.id,
          colorId: item.colorId,
          colorName: item.colorName,
          delta: item.qty,
          reason: 'restock',
          by: req.user?.username || '',
          at,
          balanceAfter: color ? color.stock : lean.stock,
        }
      }),
    )
    const categoryMap = await loadCategoryMap(lean.categoryIds || [])
    res.json({ success: true, data: serializeProduct(lean, categoryMap) })
  } catch (error) {
    next(error)
  }
})

router.post('/bulk-delete', async (req, res, next) => {
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean))]

    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Chưa chọn sản phẩm để xóa.' })
    }

    if (req.query.force !== '1' && req.body?.force !== true) {
      const openOrders = await countOpenOrdersWithProducts(ids)
      if (openOrders) return openOrdersConflict(res, openOrders)
    }

    const result = await Product.updateMany(
      { id: { $in: ids }, ...NOT_DELETED },
      { $set: { deletedAt: new Date(), active: false } },
    )

    res.json({
      success: true,
      message: `Đã xóa ${result.modifiedCount || 0} sản phẩm.`,
      data: { deletedCount: result.modifiedCount || 0 },
    })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    if (req.query.force !== '1') {
      const openOrders = await countOpenOrdersWithProducts([req.params.id])
      if (openOrders) return openOrdersConflict(res, openOrders)
    }
    const product = await Product.findOneAndUpdate(
      { id: req.params.id, ...NOT_DELETED },
      { $set: { deletedAt: new Date(), active: false } },
      { new: true },
    )
    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' })
    }

    res.json({ success: true, data: product.toJSON() })
  } catch (error) {
    next(error)
  }
})

export default router

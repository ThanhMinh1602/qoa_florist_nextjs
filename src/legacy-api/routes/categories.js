import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { Category } from '../models/Category.js'
import { Product } from '../models/Product.js'
import { findDuplicateName, nameKey, normalizeDisplayName } from '../../lib/name-key.js'

const router = Router()

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function slugify(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

function serializeCategory(category) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    showInQuickFilter: category.showInQuickFilter !== false,
    sortOrder: category.sortOrder || 0,
    active: category.active !== false,
    createdAt: category.createdAt?.toISOString?.() ?? category.createdAt,
  }
}

/** Public — danh mục dùng cho lọc nhanh shop */
router.get('/public', async (_req, res, next) => {
  try {
    const categories = await Category.find({
      active: true,
      showInQuickFilter: true,
    })
      .sort({ sortOrder: 1, name: 1 })
      .lean()
    res.json({ success: true, data: categories.map(serializeCategory) })
  } catch (error) {
    next(error)
  }
})

router.use(requireAuth)

router.get('/', async (req, res, next) => {
  try {
    const { q, active } = req.query
    const filter = {}
    if (active === 'true') filter.active = true
    if (active === 'false') filter.active = false
    if (q?.trim()) {
      const keyword = escapeRegex(q.trim())
      filter.$or = [
        { name: new RegExp(keyword, 'i') },
        { slug: new RegExp(keyword, 'i') },
      ]
    }

    const wantsPagination = req.query.page !== undefined || req.query.limit !== undefined
    if (!wantsPagination) {
      const categories = await Category.find(filter).sort({ sortOrder: 1, name: 1 }).lean()
      return res.json({ success: true, data: categories.map(serializeCategory) })
    }

    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 25))
    const [total, categories] = await Promise.all([
      Category.countDocuments(filter),
      Category.find(filter)
        .sort({ sortOrder: 1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ])
    const totalPages = Math.max(1, Math.ceil(total / limit))
    res.json({
      success: true,
      data: categories.map(serializeCategory),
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

router.post('/', async (req, res, next) => {
  try {
    const name = normalizeDisplayName(req.body?.name)
    if (!name) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập tên danh mục.' })
    }
    const normalizedName = nameKey(name)
    const existingNames = await Category.find({ $or: [{ nameKey: normalizedName }, { nameKey: { $exists: false } }] }).select('id name').lean()
    if (findDuplicateName(existingNames, name)) {
      return res.status(409).json({ success: false, message: 'Tên danh mục đã tồn tại.' })
    }

    let slug = slugify(req.body?.slug || name)
    if (!slug) slug = `danh-muc-${Date.now()}`

    const exists = await Category.exists({ slug })
    if (exists) {
      return res.status(409).json({ success: false, message: 'Slug danh mục đã tồn tại.' })
    }

    const category = await Category.create({
      id: randomUUID(),
      name,
      nameKey: normalizedName,
      slug,
      showInQuickFilter: req.body?.showInQuickFilter !== false,
      sortOrder: Number(req.body?.sortOrder) || 0,
      active: req.body?.active !== false,
    })

    res.status(201).json({ success: true, data: serializeCategory(category.toObject()) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: error.keyPattern?.nameKey ? 'Tên danh mục đã tồn tại.' : 'Slug danh mục đã tồn tại.' })
    next(error)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const existing = await Category.findOne({ id: req.params.id })
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy danh mục.' })
    }

    if (req.body?.name !== undefined) {
      const name = normalizeDisplayName(req.body.name)
      if (!name) return res.status(400).json({ success: false, message: 'Vui lòng nhập tên danh mục.' })
      const normalizedName = nameKey(name)
      const existingNames = await Category.find({ $or: [{ nameKey: normalizedName }, { nameKey: { $exists: false } }] }).select('id name').lean()
      if (findDuplicateName(existingNames, name, existing.id)) {
        return res.status(409).json({ success: false, message: 'Tên danh mục đã tồn tại.' })
      }
      existing.name = name
      existing.nameKey = normalizedName
    }
    if (req.body?.slug !== undefined) {
      const nextSlug = slugify(req.body.slug)
      if (nextSlug && nextSlug !== existing.slug) {
        const conflict = await Category.exists({ slug: nextSlug, id: { $ne: existing.id } })
        if (conflict) {
          return res.status(409).json({ success: false, message: 'Slug danh mục đã tồn tại.' })
        }
        existing.slug = nextSlug
      }
    }
    if (req.body?.showInQuickFilter !== undefined) {
      existing.showInQuickFilter = Boolean(req.body.showInQuickFilter)
    }
    if (req.body?.sortOrder !== undefined) {
      existing.sortOrder = Number(req.body.sortOrder) || 0
    }
    if (req.body?.active !== undefined) {
      existing.active = Boolean(req.body.active)
    }

    await existing.save()
    res.json({ success: true, data: serializeCategory(existing.toObject()) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: error.keyPattern?.nameKey ? 'Tên danh mục đã tồn tại.' : 'Slug danh mục đã tồn tại.' })
    next(error)
  }
})

/** Sắp xếp lại: ids theo thứ tự mới → sortOrder = vị trí (0, 1, 2…). */
router.post('/reorder', async (req, res, next) => {
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map((id) => String(id || '').trim()).filter(Boolean))]
    if (!ids.length) return res.status(400).json({ success: false, message: 'Chưa có danh mục để sắp xếp.' })
    const result = await Category.bulkWrite(
      ids.map((id, index) => ({ updateOne: { filter: { id }, update: { $set: { sortOrder: index } } } })),
    )
    res.json({ success: true, message: 'Đã lưu thứ tự danh mục.', data: { modifiedCount: result.modifiedCount || 0 } })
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
      return res.status(400).json({ success: false, message: 'Chưa chọn danh mục để xóa.' })
    }

    const result = await Category.deleteMany({ id: { $in: ids } })
    await Product.updateMany(
      { categoryIds: { $in: ids } },
      { $pull: { categoryIds: { $in: ids } } },
    )

    res.json({
      success: true,
      message: `Đã xóa ${result.deletedCount || 0} danh mục.`,
      data: { deletedCount: result.deletedCount || 0 },
    })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    const category = await Category.findOneAndDelete({ id: req.params.id })
    if (!category) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy danh mục.' })
    }

    await Product.updateMany(
      { categoryIds: category.id },
      { $pull: { categoryIds: category.id } },
    )

    res.json({ success: true, message: 'Đã xóa danh mục.' })
  } catch (error) {
    next(error)
  }
})

export default router

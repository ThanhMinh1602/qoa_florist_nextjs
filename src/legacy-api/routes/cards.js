import { randomBytes, randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth, getOptionalUser } from '../middleware/requireAuth.js'
import { Card } from '../models/Card.js'
import { topicIdsForFilter, validateTopicPayload } from '../utils/cardPayload.js'

const router = Router()

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateCardCode(length = 6) {
  const bytes = randomBytes(length)
  let code = ''
  for (let i = 0; i < length; i += 1) {
    code += CODE_CHARS[bytes[i] % CODE_CHARS.length]
  }
  return code
}

async function createUniqueCardCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateCardCode(6)
    const exists = await Card.exists({ code })
    if (!exists) return code
  }
  throw new Error('Không thể tạo mã thiệp.')
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildFilter(query) {
  const filter = {}
  const { phone, recipientName, topicId, from, to, search, label } = query

  if (phone?.trim()) {
    filter.phone = { $regex: escapeRegex(phone.trim()), $options: 'i' }
  }

  if (recipientName?.trim()) {
    filter.recipientName = { $regex: escapeRegex(recipientName.trim()), $options: 'i' }
  }

  if (label?.trim()) {
    filter.label = { $regex: escapeRegex(label.trim()), $options: 'i' }
  }

  if (topicId?.trim()) {
    // Lọc theo dịp → gồm cả thiệp cũ có topicId là hiệu ứng thuộc dịp đó.
    filter.topicId = { $in: topicIdsForFilter(topicId.trim()) }
  }

  if (from || to) {
    filter.createdAt = {}
    if (from) filter.createdAt.$gte = new Date(from)
    if (to) {
      const endDate = new Date(to)
      endDate.setHours(23, 59, 59, 999)
      filter.createdAt.$lte = endDate
    }
  }

  if (search?.trim()) {
    const pattern = escapeRegex(search.trim())
    filter.$or = [
      { code: { $regex: pattern, $options: 'i' } },
      { id: { $regex: pattern, $options: 'i' } },
      { label: { $regex: pattern, $options: 'i' } },
      { recipientName: { $regex: pattern, $options: 'i' } },
      { senderName: { $regex: pattern, $options: 'i' } },
      { phone: { $regex: pattern, $options: 'i' } },
      { message: { $regex: pattern, $options: 'i' } },
      { keywords: { $regex: pattern, $options: 'i' } },
      { messages: { $regex: pattern, $options: 'i' } },
    ]
  }

  return filter
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = buildFilter(req.query)
    const cards = await Card.find(filter).sort({ createdAt: -1 }).lean()
    res.json({ success: true, data: cards })
  } catch (error) {
    next(error)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const card = await Card.findOne({ id: req.params.id }).lean()
    if (!card) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thiệp' })
    }
    // Trang thiệp công khai (/q/:id): ẩn SĐT + nhãn nội bộ nếu không phải admin.
    if (!(await getOptionalUser(req))) {
      const { phone: _phone, label: _label, _id, ...publicCard } = card
      return res.json({ success: true, data: publicCard })
    }
    res.json({ success: true, data: card })
  } catch (error) {
    next(error)
  }
})

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { topicId, phone } = req.body
    if (!topicId?.trim()) {
      return res.status(400).json({ success: false, message: 'Thiếu chủ đề thiệp.' })
    }

    const validated = validateTopicPayload(topicId.trim(), req.body)
    if (!validated.ok) {
      return res.status(400).json({ success: false, message: validated.message })
    }

    const code = await createUniqueCardCode()
    const card = await Card.create({
      id: randomUUID(),
      code,
      label: validated.label,
      topicId: topicId.trim(),
      phone: phone?.trim() ?? '',
      ...validated.fields,
      createdAt: new Date(),
    })

    res.status(201).json({ success: true, data: card.toJSON() })
  } catch (error) {
    next(error)
  }
})

router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const existing = await Card.findOne({ id: req.params.id })
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thiệp' })
    }

    const topicId = (req.body.topicId ?? existing.topicId)?.trim()
    if (!topicId) {
      return res.status(400).json({ success: false, message: 'Thiếu chủ đề thiệp.' })
    }

    const merged = {
      label: req.body.label !== undefined ? req.body.label : existing.label,
      senderName: req.body.senderName !== undefined ? req.body.senderName : existing.senderName,
      recipientName:
        req.body.recipientName !== undefined ? req.body.recipientName : existing.recipientName,
      phone: req.body.phone !== undefined ? req.body.phone : existing.phone,
      message: req.body.message !== undefined ? req.body.message : existing.message,
      keywords: req.body.keywords !== undefined ? req.body.keywords : existing.keywords,
      messages: req.body.messages !== undefined ? req.body.messages : existing.messages,
      music: req.body.music !== undefined ? req.body.music : existing.music,
      effectId: req.body.effectId !== undefined ? req.body.effectId : existing.effectId,
      headline: req.body.headline !== undefined ? req.body.headline : existing.headline,
    }

    const validated = validateTopicPayload(topicId, merged)
    if (!validated.ok) {
      return res.status(400).json({ success: false, message: validated.message })
    }

    const updates = {
      label: validated.label,
      topicId,
      phone: String(merged.phone ?? '').trim(),
      ...validated.fields,
    }

    const card = await Card.findOneAndUpdate({ id: req.params.id }, updates, {
      new: true,
      runValidators: true,
    }).lean()

    res.json({ success: true, data: card })
  } catch (error) {
    next(error)
  }
})

router.post('/bulk-delete', requireAuth, async (req, res, next) => {
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map((id) => String(id || '').trim()).filter(Boolean))]
    if (!ids.length) return res.status(400).json({ success: false, message: 'Chưa chọn thiệp để xóa.' })
    const result = await Card.deleteMany({ id: { $in: ids } })
    res.json({
      success: true,
      message: `Đã xóa ${result.deletedCount || 0} thiệp.`,
      data: { deletedCount: result.deletedCount || 0 },
    })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const card = await Card.findOneAndDelete({ id: req.params.id }).lean()
    if (!card) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thiệp' })
    }
    res.json({ success: true, data: card })
  } catch (error) {
    next(error)
  }
})

export default router

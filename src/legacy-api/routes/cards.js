import { randomBytes, randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth, getOptionalUser } from '../middleware/requireAuth.js'
import { Card } from '../models/Card.js'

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
    filter.topicId = topicId.trim()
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

function normalizePhraseList(value, max) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? '').trim()).filter(Boolean).slice(0, max)
  }
  const str = String(value ?? '')
  const bracketMatches = [...str.matchAll(/\[([^\]]*)\]/g)].map((match) => match[1].trim())
  if (bracketMatches.length > 0) {
    return bracketMatches.filter(Boolean).slice(0, max)
  }
  return str
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max)
}

/** Validate theo chủ đề — mở rộng khi thêm anim mới */
function validateTopicPayload(topicId, body) {
  const label = body.label?.trim()
  if (!label) {
    return {
      ok: false,
      message:
        topicId === 'galaxy_love'
          ? 'Vui lòng nhập tên khách hàng.'
          : 'Vui lòng nhập tên gợi nhớ cho QR.',
    }
  }

  if (topicId === 'birthday') {
    if (!body.recipientName?.trim() || !body.message?.trim()) {
      return { ok: false, message: 'Sinh nhật cần tên người nhận và lời chúc.' }
    }
    return { ok: true, label }
  }

  if (topicId === 'galaxy_love') {
    const keywords = normalizePhraseList(body.keywords, 6)
    const messages = normalizePhraseList(body.messages, 10)
    if (keywords.length === 0) {
      return { ok: false, message: 'Nhập ít nhất 1 keyword bay quanh ngân hà (tối đa 6).' }
    }
    if (messages.length === 0) {
      return { ok: false, message: 'Nhập ít nhất 1 lời nhắn trong ngân hà (tối đa 10).' }
    }
    return {
      ok: true,
      label,
      keywords,
      messages,
      music: String(body.music ?? '').trim(),
      recipientName: label,
      message: messages.join('\n'),
      senderName: '',
    }
  }

  if (!body.recipientName?.trim() || !body.message?.trim()) {
    return { ok: false, message: 'Vui lòng nhập đủ thông tin thiệp theo chủ đề.' }
  }

  return { ok: true, label }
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
    const { topicId, senderName, recipientName, phone, message } = req.body
    if (!topicId?.trim()) {
      return res.status(400).json({ success: false, message: 'Thiếu chủ đề thiệp.' })
    }

    const validated = validateTopicPayload(topicId, req.body)
    if (!validated.ok) {
      return res.status(400).json({ success: false, message: validated.message })
    }

    const isGalaxy = topicId.trim() === 'galaxy_love'
    const code = await createUniqueCardCode()
    const card = await Card.create({
      id: randomUUID(),
      code,
      label: validated.label,
      topicId: topicId.trim(),
      senderName: isGalaxy ? '' : (senderName?.trim() ?? ''),
      recipientName: isGalaxy ? validated.recipientName : recipientName.trim(),
      phone: phone?.trim() ?? '',
      message: isGalaxy ? validated.message : (message?.trim() ?? ''),
      keywords: isGalaxy ? validated.keywords : [],
      messages: isGalaxy ? validated.messages : [],
      music: isGalaxy ? validated.music : '',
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
    }

    const validated = validateTopicPayload(topicId, merged)
    if (!validated.ok) {
      return res.status(400).json({ success: false, message: validated.message })
    }

    const isGalaxy = topicId === 'galaxy_love'
    const updates = isGalaxy
      ? {
          label: validated.label,
          topicId,
          senderName: '',
          recipientName: validated.recipientName,
          phone: String(merged.phone ?? '').trim(),
          message: validated.message,
          keywords: validated.keywords,
          messages: validated.messages,
          music: validated.music,
        }
      : {
          label: validated.label,
          topicId,
          senderName: String(merged.senderName ?? '').trim(),
          recipientName: String(merged.recipientName ?? '').trim(),
          phone: String(merged.phone ?? '').trim(),
          message: String(merged.message ?? '').trim(),
          keywords: [],
          messages: [],
          music: '',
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

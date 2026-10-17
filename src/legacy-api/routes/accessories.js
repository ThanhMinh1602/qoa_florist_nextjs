import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { Accessory } from '../models/Accessory.js'

const router = Router()
router.use(requireAuth)

const nameKey = (name) => name.normalize('NFC').toLocaleLowerCase('vi-VN')
const serialize = (item) => ({
  id: item.id,
  name: item.name,
  price: item.price,
  active: item.active !== false,
  createdAt: item.createdAt?.toISOString?.() ?? item.createdAt,
})

function parseFields(body, partial = false) {
  const fields = {}
  if (!partial || body?.name !== undefined) {
    const name = String(body?.name ?? '').trim()
    if (!name) throw new Error('Vui lòng nhập tên phụ kiện.')
    fields.name = name
    fields.nameKey = nameKey(name)
  }
  if (!partial || body?.price !== undefined) {
    if (body?.price === '' || body?.price === null || body?.price === undefined) throw new Error('Vui lòng nhập giá phụ kiện.')
    const price = Number(body.price)
    if (!Number.isSafeInteger(price) || price < 0) throw new Error('Giá phụ kiện phải là số tiền không âm.')
    fields.price = price
  }
  if (body?.active !== undefined) {
    if (typeof body.active !== 'boolean') throw new Error('Trạng thái phụ kiện không hợp lệ.')
    fields.active = body.active
  }
  return fields
}

router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.active === 'true' ? { active: true } : {}
    const items = await Accessory.find(filter).sort({ nameKey: 1 }).lean()
    res.json({ success: true, data: items.map(serialize) })
  } catch (error) { next(error) }
})

router.post('/', async (req, res, next) => {
  try {
    let fields
    try { fields = parseFields(req.body) } catch (error) { return res.status(400).json({ success: false, message: error.message }) }
    if (await Accessory.exists({ nameKey: fields.nameKey })) return res.status(409).json({ success: false, message: 'Phụ kiện này đã tồn tại.' })
    const item = await Accessory.create({ id: randomUUID(), ...fields })
    res.status(201).json({ success: true, data: serialize(item.toObject()) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Phụ kiện này đã tồn tại.' })
    next(error)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const item = await Accessory.findOne({ id: req.params.id })
    if (!item) return res.status(404).json({ success: false, message: 'Không tìm thấy phụ kiện.' })
    let fields
    try { fields = parseFields(req.body, true) } catch (error) { return res.status(400).json({ success: false, message: error.message }) }
    if (fields.nameKey && fields.nameKey !== item.nameKey && await Accessory.exists({ nameKey: fields.nameKey })) {
      return res.status(409).json({ success: false, message: 'Phụ kiện này đã tồn tại.' })
    }
    Object.assign(item, fields)
    await item.save()
    res.json({ success: true, data: serialize(item.toObject()) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Phụ kiện này đã tồn tại.' })
    next(error)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    const item = await Accessory.findOneAndDelete({ id: req.params.id })
    if (!item) return res.status(404).json({ success: false, message: 'Không tìm thấy phụ kiện.' })
    res.json({ success: true, message: 'Đã xóa phụ kiện.' })
  } catch (error) { next(error) }
})

export default router

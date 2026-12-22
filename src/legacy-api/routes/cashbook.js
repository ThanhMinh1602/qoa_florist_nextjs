import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { CashEntry } from '../models/CashEntry.js'
import { CASH_CATEGORIES } from '../../lib/report-math.js'

const router = Router()

router.use(requireAuth)

function parseDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const cleanCategory = (value) => String(value ?? '').trim().slice(0, 60)

/** Danh mục gợi ý + các danh mục đã dùng. */
router.get('/categories', async (_req, res, next) => {
  try {
    const used = (await CashEntry.distinct('category')).map(cleanCategory).filter(Boolean)
    res.json({ success: true, data: [...new Set([...CASH_CATEGORIES, ...used])] })
  } catch (error) {
    next(error)
  }
})

router.get('/', async (req, res, next) => {
  try {
    const { type, from, to, month, year } = req.query
    const filter = {}

    if (type === 'income' || type === 'expense') {
      filter.type = type
    }

    if (month && year) {
      const y = Number(year)
      const m = Number(month)
      const start = new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00+07:00`)
      const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
      const end = new Date(`${next}T00:00:00+07:00`)
      filter.date = { $gte: start, $lt: end }
    } else if (from || to) {
      filter.date = {}
      const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(String(from)) ? new Date(`${from}T00:00:00+07:00`) : null
      const toDate = /^\d{4}-\d{2}-\d{2}$/.test(String(to)) ? new Date(`${to}T23:59:59.999+07:00`) : null
      if (fromDate) filter.date.$gte = fromDate
      if (toDate) filter.date.$lte = toDate
    }

    const entries = await CashEntry.find(filter).sort({ date: -1, createdAt: -1 }).lean()
    const data = entries.map((entry) => ({
      ...entry,
      date: entry.date?.toISOString?.() ?? entry.date,
      createdAt: entry.createdAt?.toISOString?.() ?? entry.createdAt,
    }))

    const totals = data.reduce(
      (acc, entry) => {
        if (entry.type === 'income') acc.income += entry.amount
        else acc.expense += entry.amount
        return acc
      },
      { income: 0, expense: 0 },
    )

    res.json({
      success: true,
      data,
      totals: {
        ...totals,
        balance: totals.income - totals.expense,
      },
    })
  } catch (error) {
    next(error)
  }
})

router.post('/', async (req, res, next) => {
  try {
    const {
      type,
      date,
      amount,
      content,
      note,
      counterparty,
      category,
      isDebt,
      orderId,
    } = req.body

    if (type !== 'income' && type !== 'expense') {
      return res.status(400).json({ success: false, message: 'Loại thu/chi không hợp lệ.' })
    }

    const parsedAmount = Number(amount)
    const trimmedContent = content?.trim()
    const parsedDate = parseDate(date) || new Date()

    if (!trimmedContent || !parsedAmount || parsedAmount < 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập nội dung và số tiền.' })
    }

    const entry = await CashEntry.create({
      id: randomUUID(),
      type,
      date: parsedDate,
      amount: parsedAmount,
      content: trimmedContent,
      note: note?.trim() ?? '',
      counterparty: counterparty?.trim() ?? '',
      category: cleanCategory(category),
      isDebt: Boolean(isDebt),
      orderId: orderId?.trim() ?? '',
      createdAt: new Date(),
    })

    res.status(201).json({ success: true, data: entry.toJSON() })
  } catch (error) {
    next(error)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const entry = await CashEntry.findOne({ id: req.params.id })
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bút toán.' })
    }

    const { type, date, amount, content, note, counterparty, category, isDebt, orderId } = req.body

    if (type !== undefined) {
      if (type !== 'income' && type !== 'expense') {
        return res.status(400).json({ success: false, message: 'Loại thu/chi không hợp lệ.' })
      }
      entry.type = type
    }
    if (date !== undefined) {
      const parsedDate = parseDate(date)
      if (!parsedDate) {
        return res.status(400).json({ success: false, message: 'Ngày không hợp lệ.' })
      }
      entry.date = parsedDate
    }
    if (amount !== undefined) entry.amount = Number(amount) || 0
    if (content !== undefined) entry.content = content.trim()
    if (note !== undefined) entry.note = note.trim()
    if (counterparty !== undefined) entry.counterparty = counterparty.trim()
    if (category !== undefined) entry.category = cleanCategory(category)
    if (isDebt !== undefined) entry.isDebt = Boolean(isDebt)
    if (orderId !== undefined) entry.orderId = orderId.trim()

    await entry.save()
    res.json({ success: true, data: entry.toJSON() })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    const entry = await CashEntry.findOneAndDelete({ id: req.params.id })
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bút toán.' })
    }
    res.json({ success: true, data: entry.toJSON() })
  } catch (error) {
    next(error)
  }
})

export default router

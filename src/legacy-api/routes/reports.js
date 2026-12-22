import { Router } from 'express'
import { buildReport, listMonths, MAX_REPORT_MONTHS, monthKey, reportRange } from '../../lib/report-math.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { CashEntry } from '../models/CashEntry.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'

const router = Router()
router.use(requireAuth)

/** GET /api/reports?from=YYYY-MM&to=YYYY-MM (mặc định 6 tháng gần nhất). */
router.get('/', async (req, res, next) => {
  try {
    const current = monthKey(new Date())
    let { from, to } = req.query
    to = to || current
    if (!from) {
      const [y, m] = to.split('-').map(Number)
      const start = new Date(Date.UTC(y, m - 6, 1))
      from = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`
    }
    if (!listMonths(from, to)) {
      return res.status(400).json({
        success: false,
        message: `Khoảng tháng không hợp lệ (định dạng YYYY-MM, from ≤ to, tối đa ${MAX_REPORT_MONTHS} tháng).`,
      })
    }
    const { start, end } = reportRange(from, to)
    const inRange = { $gte: start, $lt: end }
    const [orders, cashEntries] = await Promise.all([
      CustomerRequest.find({
        ...ACTIVE_ORDER_FILTER,
        $or: [{ orderDate: inRange }, { orderDate: null, createdAt: inRange }],
      })
        .select('id orderDate createdAt status shippingStatus items productsTotal addOnAmount deposit shippingFee actualShippingFee incidentalAmount codAmount customerName customerPhone')
        .lean(),
      CashEntry.find({ date: inRange }).select('type date amount category').lean(),
    ])
    res.json({ success: true, data: buildReport({ orders, cashEntries, from, to }) })
  } catch (error) {
    next(error)
  }
})

export default router

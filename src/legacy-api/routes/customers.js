import { Router } from 'express'
import { finalizeCustomer, normalizePhone, PHONE_STAGES, buildCustomerPipeline, summarizeCustomerOrders } from '../../lib/customers.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { serializeOrder } from '../utils/normalizeOrder.js'

const router = Router()
router.use(requireAuth)

// Khách tính trên đơn chưa xóa và chưa hủy.
const LIVE_ORDERS = { ...ACTIVE_ORDER_FILTER, status: { $ne: 'cancelled' }, shippingStatus: { $ne: 'cancelled' } }

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25))
    const now = new Date()
    const [result] = await CustomerRequest.aggregate(
      buildCustomerPipeline({ base: LIVE_ORDERS, q: req.query.q, sort: req.query.sort, page, limit }),
    ).allowDiskUse(true)
    const total = result?.total?.[0]?.n || 0
    res.json({
      success: true,
      data: (result?.rows || []).map((row) => finalizeCustomer(row, now)),
      pagination: { page, limit, total, hasMore: page * limit < total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    })
  } catch (error) {
    next(error)
  }
})

router.get('/:phone', async (req, res, next) => {
  try {
    const phone = normalizePhone(req.params.phone)
    if (!phone) return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ.' })
    const orders = await CustomerRequest.aggregate([
      { $match: { ...ACTIVE_ORDER_FILTER } },
      ...PHONE_STAGES,
      { $match: { phone } },
      { $addFields: { at: { $ifNull: ['$orderDate', '$createdAt'] } } },
      { $sort: { at: -1, createdAt: -1 } },
      { $limit: 500 },
      { $project: { phone: 0, at: 0 } },
    ]).allowDiskUse(true)
    if (!orders.length) return res.status(404).json({ success: false, message: 'Không tìm thấy khách hàng.' })
    const live = orders.filter((order) => order.status !== 'cancelled' && order.shippingStatus !== 'cancelled')
    const customer = summarizeCustomerOrders(phone, live)
    if (!customer.name) customer.name = orders[0].customerName || ''
    res.json({
      success: true,
      data: {
        customer,
        orders: orders.map((order) => serializeOrder(order)),
      },
    })
  } catch (error) {
    next(error)
  }
})

export default router

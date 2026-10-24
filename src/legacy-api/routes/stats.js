import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { CashEntry } from '../models/CashEntry.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { buildShipQueue } from '../../lib/today-ship-orders.js'
import { buildPendingWorkProducts } from '../../lib/pending-work-products.js'

const router = Router()

router.use(requireAuth)

function startOfDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function startOfYear(date = new Date()) {
  return new Date(date.getFullYear(), 0, 1)
}

function orderRevenue(order) {
  return Number(order.subtotal) || 0
}

function orderCost(order) {
  return (order.items || []).reduce(
    (sum, item) => sum + (Number(item.unitCost) || 0) * (Number(item.quantity) || 1),
    0,
  )
}

function summarizeOrders(orders) {
  const activeOrders = orders.filter((order) => order.status !== 'cancelled' && order.shippingStatus !== 'cancelled')
  const revenue = activeOrders.reduce((sum, order) => sum + orderRevenue(order), 0)
  const cost = activeOrders.reduce((sum, order) => sum + orderCost(order), 0)
  const deposit = activeOrders.reduce((sum, order) => sum + (Number(order.deposit) || 0), 0)
  const shippingFee = activeOrders.reduce((sum, order) => sum + (Number(order.shippingFee) || 0), 0)
  return {
    orderCount: activeOrders.length,
    revenue,
    cost,
    profit: revenue - cost,
    deposit,
    shippingFee,
  }
}

router.get('/overview', async (req, res, next) => {
  try {
    const now = new Date()
    const dayStart = startOfDay(now)
    const monthStart = startOfMonth(now)
    const yearStart = startOfYear(now)
    const [allOrders, dayOrders, monthOrders, yearOrders, monthCash, pendingOrderCount, pendingOrders] =
      await Promise.all([
        CustomerRequest.find(ACTIVE_ORDER_FILTER).lean(),
        CustomerRequest.find({ createdAt: { $gte: dayStart }, ...ACTIVE_ORDER_FILTER }).lean(),
        CustomerRequest.find({ createdAt: { $gte: monthStart }, ...ACTIVE_ORDER_FILTER }).lean(),
        CustomerRequest.find({ createdAt: { $gte: yearStart }, ...ACTIVE_ORDER_FILTER }).lean(),
        CashEntry.find({ date: { $gte: monthStart } }).lean(),
        CustomerRequest.countDocuments({ ...ACTIVE_ORDER_FILTER, status: { $ne: 'cancelled' }, shippingStatus: { $nin: ['delivered', 'returned', 'cancelled'] } }),
        CustomerRequest.find({ ...ACTIVE_ORDER_FILTER, status: { $ne: 'cancelled' }, shippingStatus: { $nin: ['delivered', 'returned', 'cancelled'] } })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
      ])

    const shipQueue = buildShipQueue(allOrders, now)
    const todayShipDate = shipQueue.todayShipDate
    const todayShip = shipQueue.today
    const pendingWork = buildPendingWorkProducts(allOrders)

    const monthCashTotals = monthCash.reduce(
      (acc, entry) => {
        if (entry.type === 'income') acc.income += entry.amount
        else acc.expense += entry.amount
        return acc
      },
      { income: 0, expense: 0 },
    )

    const productSales = new Map()
    for (const order of allOrders) {
      if (order.status === 'cancelled' || order.shippingStatus === 'cancelled') continue
      for (const item of order.items || []) {
        const key = item.productId || item.productName
        const prev = productSales.get(key) || {
          productId: item.productId || '',
          productName: item.productName,
          quantity: 0,
          revenue: 0,
        }
        prev.quantity += Number(item.quantity) || 0
        prev.revenue += (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0)
        productSales.set(key, prev)
      }
    }

    const topProducts = [...productSales.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)

    const recentCash = await CashEntry.find({})
      .sort({ date: -1, createdAt: -1 })
      .limit(8)
      .lean()

    const chartMonths = []
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
      const monthOrdersSlice = allOrders.filter((order) => {
        const created = new Date(order.createdAt)
        return created >= start && created < end
      })
      chartMonths.push({
        key: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
        label: `T${start.getMonth() + 1}/${start.getFullYear()}`,
        ...summarizeOrders(monthOrdersSlice),
      })
    }

    res.json({
      success: true,
      data: {
        today: summarizeOrders(dayOrders),
        month: {
          ...summarizeOrders(monthOrders),
          cashIncome: monthCashTotals.income,
          cashExpense: monthCashTotals.expense,
          cashBalance: monthCashTotals.income - monthCashTotals.expense,
        },
        year: summarizeOrders(yearOrders),
        pendingOrders,
        pendingOrderCount,
        todayShip,
        todayShipDate,
        tomorrowShipDate: shipQueue.tomorrowShipDate,
        shipQueue: {
          today: shipQueue.today,
          tomorrow: shipQueue.tomorrow,
          late: shipQueue.late,
          counts: shipQueue.counts,
        },
        pendingWork,
        topProducts,
        recentCash: recentCash.map((entry) => ({
          ...entry,
          date: entry.date?.toISOString?.() ?? entry.date,
          createdAt: entry.createdAt?.toISOString?.() ?? entry.createdAt,
        })),
        chartMonths,
      },
    })
  } catch (error) {
    next(error)
  }
})

export default router

// Báo cáo theo tháng (thuần, không DB). Tháng/ngày theo lịch VN.
import { isCancelledOrder, ledgerMoney, parseMonth } from './ledger.js'
import { normalizePhone } from './customers.js'
import { vnDate, vnParts } from '../legacy-api/utils/vnDate.js'

export const CASH_CATEGORIES = ['Tiền hàng', 'Nhập hàng', 'Ship', 'Lương', 'Mặt bằng', 'Marketing', 'Khác']
export const MAX_REPORT_MONTHS = 36

export function monthKey(date) {
  const p = vnParts(new Date(date))
  return `${p.y}-${String(p.m).padStart(2, '0')}`
}

/** ['2026-01', ..., '2026-03'] bao gồm 2 đầu; null nếu sai định dạng / from > to / quá dài. */
export function listMonths(from, to) {
  const a = parseMonth(from)
  const b = parseMonth(to)
  if (!a || !b) return null
  const months = []
  let { y, m } = a
  while (y < b.y || (y === b.y && m <= b.m)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`)
    if (months.length > MAX_REPORT_MONTHS) return null
    m += 1
    if (m > 12) { m = 1; y += 1 }
  }
  return months.length ? months : null
}

/** [start, end) của cả khoảng tháng. */
export function reportRange(from, to) {
  const a = parseMonth(from)
  const b = parseMonth(to)
  return { start: vnDate(a.y, a.m, 1), end: vnDate(b.y, b.m + 1, 1) }
}

const orderCost = (order) =>
  (order.items || []).reduce((sum, item) => sum + (Number(item.unitCost) || 0) * (Number(item.quantity) || 1), 0)

const emptyMonth = (month) => ({
  month,
  orderCount: 0,
  revenue: 0,
  cost: 0,
  grossProfit: 0,
  shippingCollected: 0,
  shippingActual: 0,
  shippingDiff: 0,
  cash: { income: 0, expense: 0, net: 0, byCategory: [] },
})

const byDesc = (key) => (a, b) => b[key] - a[key]

/**
 * @param orders  đơn chưa xóa (có orderDate/createdAt trong khoảng)
 * @param cashEntries bút toán sổ quỹ trong khoảng
 */
export function buildReport({ orders = [], cashEntries = [], from, to, topN = 10 }) {
  const months = listMonths(from, to)
  if (!months) return null
  const rows = new Map(months.map((month) => [month, emptyMonth(month)]))
  const products = new Map()
  const customers = new Map()

  for (const order of orders) {
    if (isCancelledOrder(order)) continue
    const month = rows.get(monthKey(order.orderDate || order.createdAt))
    if (!month) continue
    const money = ledgerMoney(order)
    const cost = orderCost(order)
    month.orderCount += 1
    month.revenue += money.orderTotal
    month.cost += cost
    month.shippingCollected += money.shippingFee
    month.shippingActual += money.actualShippingFee

    for (const item of order.items || []) {
      const quantity = Number(item.quantity) || 1
      const key = item.productId || `name:${item.productName}`
      const row = products.get(key) || { productId: item.productId || '', productName: item.productName || '', quantity: 0, revenue: 0 }
      row.quantity += quantity
      row.revenue += (Number(item.unitPrice) || 0) * quantity
      products.set(key, row)
    }

    const phone = normalizePhone(order.customerPhone)
    if (phone) {
      const row = customers.get(phone) || { phone, name: '', orderCount: 0, revenue: 0, lastAt: 0 }
      const at = new Date(order.orderDate || order.createdAt).getTime()
      if (at >= row.lastAt) { row.lastAt = at; row.name = order.customerName || row.name }
      row.orderCount += 1
      row.revenue += money.orderTotal
      customers.set(phone, row)
    }
  }

  const categories = new Map(months.map((month) => [month, new Map()]))
  for (const entry of cashEntries) {
    const key = monthKey(entry.date)
    const month = rows.get(key)
    if (!month) continue
    const amount = Number(entry.amount) || 0
    const category = String(entry.category || '').trim() || 'Khác'
    const bucket = categories.get(key)
    const row = bucket.get(category) || { category, income: 0, expense: 0 }
    if (entry.type === 'income') { row.income += amount; month.cash.income += amount }
    else { row.expense += amount; month.cash.expense += amount }
    bucket.set(category, row)
  }

  const list = months.map((key) => {
    const month = rows.get(key)
    month.grossProfit = month.revenue - month.cost
    month.shippingDiff = month.shippingCollected - month.shippingActual
    month.cash.net = month.cash.income - month.cash.expense
    month.cash.byCategory = [...categories.get(key).values()].sort((a, b) => b.income + b.expense - (a.income + a.expense))
    return month
  })

  const sum = (key) => list.reduce((total, month) => total + month[key], 0)
  const totals = {
    orderCount: sum('orderCount'),
    revenue: sum('revenue'),
    cost: sum('cost'),
    grossProfit: sum('grossProfit'),
    shippingCollected: sum('shippingCollected'),
    shippingActual: sum('shippingActual'),
    cashIncome: list.reduce((t, m) => t + m.cash.income, 0),
    cashExpense: list.reduce((t, m) => t + m.cash.expense, 0),
  }

  return {
    from: months[0],
    to: months[months.length - 1],
    months: list,
    totals,
    topProducts: [...products.values()].sort(byDesc('revenue')).slice(0, topN),
    topCustomers: [...customers.values()]
      .sort(byDesc('revenue'))
      .slice(0, topN)
      .map(({ lastAt, ...rest }) => rest),
  }
}

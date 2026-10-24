import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { CashEntry } from '../models/CashEntry.js'
import { Product } from '../models/Product.js'
import { Category } from '../models/Category.js'
import { Accessory } from '../models/Accessory.js'
import { Card } from '../models/Card.js'
import { ACTIVE_NOTIFICATION_FILTER, Notification } from '../models/Notification.js'
import { SiteSettings } from '../models/SiteSettings.js'
import { getIntegrationDoc, serializeIntegrationStatus } from '../services/googleCalendarService.js'
import { answerWithAi } from '../services/adminAssistantAi.js'
import { classifyQuestion, normalizeQuestion } from '../utils/adminAssistantIntent.js'
import { cashHref, orderHref } from '../utils/adminAssistantLinks.js'
import { buildDateRangeFilter } from '../utils/orderDateRange.js'

const router = Router()
router.use(requireAuth)

const money = (value) => `${new Intl.NumberFormat('vi-VN').format(value || 0)} đ`
const action = (href, label = 'Xem chi tiết') => ({ label, href })
const text = (value) => new Intl.NumberFormat('vi-VN').format(value || 0)
const RULE_FALLBACK_QUESTIONS = new Set([
  'hom nay co bao nhieu don can giao',
  'thang nay so quy thu chi the nao',
  'co bao nhieu san pham sap het hang',
])

function cashPeriod(intent) {
  if (intent.period) return intent.period
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit' }).formatToParts(new Date())
  const year = Number(parts.find((part) => part.type === 'year').value)
  const month = Number(parts.find((part) => part.type === 'month').value)
  return {
    from: `${year}-${String(month).padStart(2, '0')}-01`,
    to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
    label: `tháng ${month}/${year}`,
  }
}

async function answerOrders(intent) {
  const filter = { ...ACTIVE_ORDER_FILTER }
  if (intent.productionStatus === 'arranging') filter.status = { $in: ['arranging', 'reviewed'] }
  else if (intent.productionStatus) filter.status = intent.productionStatus
  if (intent.status === 'needs_delivery') {
    if (!intent.productionStatus) filter.status = { $ne: 'cancelled' }
    filter.shippingStatus = { $nin: ['delivered', 'delivery_failed', 'returned', 'cancelled'] }
  } else if (intent.status) filter.shippingStatus = intent.status
  if (intent.payment) filter.paymentStatus = intent.payment
  if (intent.period) Object.assign(filter, buildDateRangeFilter(intent.dateField || 'orderDate', intent.period.from, intent.period.to))
  const count = await CustomerRequest.countDocuments(filter)
  const scope = intent.period?.label || 'trong hệ thống'
  const statusName = {
    needs_delivery: 'cần giao', pending: 'chưa giao', booking: 'đang lên đơn', booked: 'đã lên đơn', shipping: 'đang giao',
    delivered: 'đã giao', delivery_failed: 'giao thất bại', returned: 'trả hàng',
    redelivery: 'giao lại', cancelled: 'bị hủy',
  }[intent.status] || ''
  const paymentName = { unpaid: 'chưa thanh toán', deposit: 'đã cọc', paid: 'đã thanh toán' }[intent.payment] || ''
  const productionName = { pending: 'mới', waiting_stock: 'đang đợi hàng', arranging: 'đang cắm', ready: 'sẵn sàng', done: 'hoàn thành' }[intent.productionStatus] || ''
  const qualifier = [productionName, statusName, paymentName].filter(Boolean).join(', ')
  if (intent.metric === 'revenue' || intent.metric === 'profit') {
    const activeFilter = { ...filter, status: filter.status || { $ne: 'cancelled' }, shippingStatus: filter.shippingStatus || { $ne: 'cancelled' } }
    const activeCount = await CustomerRequest.countDocuments(activeFilter)
    const rows = await CustomerRequest.aggregate([
      { $match: activeFilter },
      { $project: {
        subtotal: 1,
        cost: { $sum: { $map: {
          input: { $ifNull: ['$items', []] }, as: 'item',
          in: { $multiply: [{ $ifNull: ['$$item.unitCost', 0] }, { $ifNull: ['$$item.quantity', 1] }] },
        } } },
      } },
      { $group: { _id: null, revenue: { $sum: '$subtotal' }, cost: { $sum: '$cost' } } },
    ])
    if (intent.metric === 'profit') {
      return {
        title: 'Lợi nhuận gộp đơn hàng',
        message: `${scope.charAt(0).toUpperCase() + scope.slice(1)}: ${money((rows[0]?.revenue || 0) - (rows[0]?.cost || 0))} từ ${text(activeCount)} đơn chưa hủy. Chỉ lấy doanh thu đơn trừ giá vốn sản phẩm đã lưu, chưa trừ các chi phí khác.`,
        actions: [action(orderHref(intent))],
      }
    }
    return {
      title: 'Doanh thu đơn hàng',
      message: `Đơn hàng ${scope} có doanh thu ghi nhận ${money(rows[0]?.revenue)} từ ${text(activeCount)} đơn chưa hủy. Số này là tổng giá trị đơn, chưa phải tiền thực thu trong sổ quỹ.`,
      actions: [action(orderHref(intent))],
    }
  }
  return {
    title: 'Tình trạng đơn hàng',
    message: `${scope.charAt(0).toUpperCase() + scope.slice(1)} có ${text(count)} đơn hàng${qualifier ? ` ${qualifier}` : ''}.`,
    actions: [action(orderHref(intent))],
  }
}

async function answerCashbook(intent) {
  const period = cashPeriod(intent)
  const periodLabel = period.label.charAt(0).toUpperCase() + period.label.slice(1)
  const filter = {
    date: { $gte: new Date(`${period.from}T00:00:00+07:00`), $lte: new Date(`${period.to}T23:59:59.999+07:00`) },
  }
  if (intent.type !== 'all') filter.type = intent.type
  if (intent.debt) { filter.isDebt = true; filter.type = 'expense' }
  const rows = await CashEntry.aggregate([
    { $match: filter },
    { $group: { _id: '$type', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
  ])
  const income = rows.find((row) => row._id === 'income')
  const expense = rows.find((row) => row._id === 'expense')
  const totalCount = rows.reduce((sum, row) => sum + row.count, 0)
  const message = intent.debt
    ? `${periodLabel} có ${text(totalCount)} khoản cần đối soát, tổng ${money(expense?.amount)}.`
    : intent.type === 'income'
      ? `${periodLabel} có ${text(totalCount)} khoản thu, tổng ${money(income?.amount)}.`
      : intent.type === 'expense'
        ? `${periodLabel} có ${text(totalCount)} khoản chi, tổng ${money(expense?.amount)}.`
        : `${periodLabel}: thu ${money(income?.amount)}, chi ${money(expense?.amount)}. Thu trừ chi là ${money((income?.amount || 0) - (expense?.amount || 0))}; đây chưa gồm số dư đầu kỳ.`
  return { title: 'Sổ quỹ', message, actions: [action(cashHref(intent, period))] }
}

async function answerProducts(intent) {
  if (intent.topSelling) {
    const products = await Product.find({ deletedAt: null, soldCount: { $gt: 0 } })
      .sort({ soldCount: -1, name: 1 }).limit(5).select('id name soldCount').lean()
    return {
      title: 'Sản phẩm bán chạy',
      message: products.length
        ? `Theo số lượng đã bán được ghi nhận trên sản phẩm: ${products.map((product, index) => `${index + 1}. ${product.name} (${text(product.soldCount)})`).join('; ')}.`
        : 'Chưa có sản phẩm nào được ghi nhận số lượng đã bán.',
      actions: products.length ? products.map((product) => action(`/admin/products/${encodeURIComponent(product.id)}`, product.name)) : [action('/admin/products')],
    }
  }
  const filter = { deletedAt: null }
  if (intent.lowStock) Object.assign(filter, { active: true, stock: { $lte: 5 } })
  const count = await Product.countDocuments(filter)
  return {
    title: intent.lowStock ? 'Tồn kho cần chú ý' : 'Sản phẩm',
    message: intent.lowStock
      ? `Có ${text(count)} sản phẩm đang bán còn tối đa 5 sản phẩm trong kho.`
      : `Hệ thống có ${text(count)} sản phẩm chưa xóa.`,
    actions: [action(intent.lowStock ? '/admin/products?stock=low' : '/admin/products')],
  }
}

async function answerOverview(intent) {
  const periodFilter = intent.period ? buildDateRangeFilter('orderDate', intent.period.from, intent.period.to) : {}
  const deliveryFilter = intent.period ? buildDateRangeFilter('shipDate', intent.period.from, intent.period.to) : {}
  const [orders, needsDelivery, products, categories, accessories, cards] = await Promise.all([
    CustomerRequest.countDocuments({ ...periodFilter, ...ACTIVE_ORDER_FILTER }),
    CustomerRequest.countDocuments({ ...deliveryFilter, ...ACTIVE_ORDER_FILTER, status: { $ne: 'cancelled' }, shippingStatus: { $nin: ['delivered', 'delivery_failed', 'returned', 'cancelled'] } }),
    Product.countDocuments({ deletedAt: null }), Category.countDocuments({}),
    Accessory.countDocuments({}), Card.countDocuments({}),
  ])
  return {
    title: 'Tổng quan hệ thống',
    message: `${intent.period ? `Đơn đặt ${intent.period.label}` : 'Hiện có'}: ${text(orders)} đơn; ${text(needsDelivery)} đơn ${intent.period ? 'cần giao trong kỳ' : 'còn ở quy trình giao'}. Toàn bộ danh mục có ${text(products)} sản phẩm, ${text(categories)} nhóm, ${text(accessories)} phụ kiện và ${text(cards)} thiệp QR.`,
    actions: [
      action(orderHref({ period: intent.period, dateField: 'orderDate' }), 'Xem đơn hàng'),
      action(orderHref({ period: intent.period, dateField: 'shipDate', status: 'needs_delivery' }), 'Xem đơn cần giao'),
      action('/admin/products', 'Xem sản phẩm'), action('/admin/cashbook', 'Xem sổ quỹ'),
    ],
  }
}

router.post('/', async (req, res, next) => {
  try {
    const question = String(req.body?.question || '').trim()
    if (!question || question.length > 500) {
      return res.status(400).json({ success: false, message: 'Nhập câu hỏi từ 1 đến 500 ký tự.' })
    }
    const intent = classifyQuestion(question)
    if (process.env.GEMINI_API_KEY && !['calendarSettings', 'siteSettings', 'calendar'].includes(intent.kind)) {
      try {
        const answer = await answerWithAi(question)
        return res.json({ success: true, data: answer })
      } catch (error) {
        console.error('Admin assistant AI fallback:', error?.message || error)
        if (!RULE_FALLBACK_QUESTIONS.has(normalizeQuestion(question))) {
          return res.json({ success: true, data: {
            title: 'Chưa phân tích được câu hỏi',
            message: 'Mình chưa lấy được kết quả đủ chắc chắn từ dữ liệu hiện tại. Bạn thử hỏi lại rõ hơn về khoảng ngày, trạng thái hoặc tên cần tìm.',
            actions: [action('/admin', 'Xem tổng quan')],
          } })
        }
      }
    }
    let answer
    if (intent.kind === 'orders') answer = await answerOrders(intent)
    else if (intent.kind === 'cashbook') answer = await answerCashbook(intent)
    else if (intent.kind === 'products') answer = await answerProducts(intent)
    else if (intent.kind === 'overview') answer = await answerOverview(intent)
    else if (intent.kind === 'notifications') {
      const count = await Notification.countDocuments({ ...ACTIVE_NOTIFICATION_FILTER, ...(intent.unreadOnly ? { read: false } : {}) })
      answer = {
        title: 'Thông báo',
        message: intent.unreadOnly ? `Có ${text(count)} thông báo chưa đọc.` : `Hệ thống có ${text(count)} thông báo.`,
        actions: [action(`/admin?notifications=${intent.unreadOnly ? 'unread' : 'all'}`)],
      }
    } else if (intent.kind === 'calendarSettings') {
      const status = serializeIntegrationStatus(await getIntegrationDoc())
      answer = {
        title: 'Google Calendar',
        message: status.connected
          ? `Đã kết nối Google Calendar${status.connectedEmail ? ` với ${status.connectedEmail}` : ''}. Đồng bộ lịch đang ${status.enabled ? 'bật' : 'tắt'}.`
          : 'Google Calendar chưa được kết nối.',
        actions: [action('/admin/settings/google-calendar')],
      }
    } else if (intent.kind === 'siteSettings') {
      const settings = await SiteSettings.findOne({ key: 'landing' }).select('heroImages priceTiers').lean()
      answer = {
        title: 'Cài đặt web',
        message: `Trang chủ hiện có ${text(settings?.heroImages?.length)} ảnh banner và ${text(settings?.priceTiers?.length)} mức giá được cấu hình.`,
        actions: [action('/admin/settings')],
      }
    }
    else if (intent.kind === 'categories' || intent.kind === 'accessories' || intent.kind === 'cards') {
      const config = {
        categories: [Category, 'Danh mục', '/admin/categories'],
        accessories: [Accessory, 'Phụ kiện', '/admin/accessories'],
        cards: [Card, 'Thiệp QR', '/admin/qr'],
      }[intent.kind]
      const count = await config[0].countDocuments({})
      answer = { title: config[1], message: `Hiện có ${text(count)} ${config[1].toLowerCase()} trong hệ thống.`, actions: [action(config[2])] }
    } else if (intent.kind === 'calendar') {
      answer = { title: 'Lịch giao hàng', message: 'Mở lịch để xem các đơn theo ngày giao. Bạn cũng có thể hỏi “Hôm nay có bao nhiêu đơn cần giao?” để xem số lượng cụ thể.', actions: [action('/admin/calendar')] }
    } else {
      answer = {
        title: 'Mình chưa hiểu câu hỏi',
        message: 'Bạn có thể hỏi về đơn hàng theo ngày và trạng thái, sổ quỹ, tồn kho, sản phẩm, danh mục, phụ kiện, thiệp QR, thông báo hoặc cài đặt lịch. Ví dụ: “Hôm nay có bao nhiêu đơn cần giao?”',
        actions: [action('/admin', 'Xem tổng quan')],
      }
    }
    res.json({ success: true, data: answer })
  } catch (error) {
    next(error)
  }
})

export default router

import { CustomerRequest } from '../models/CustomerRequest.js'
import { CashEntry } from '../models/CashEntry.js'
import { Product } from '../models/Product.js'
import { Category } from '../models/Category.js'
import { Accessory } from '../models/Accessory.js'
import { Card } from '../models/Card.js'
import { Notification } from '../models/Notification.js'
import { normalizeQuestion, parsePeriod } from '../utils/adminAssistantIntent.js'
import { buildDateRangeFilter } from '../utils/orderDateRange.js'

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const numeric = new Set(['subtotal', 'productsTotal', 'addOnAmount', 'deposit', 'paidAmount', 'codAmount', 'shippingFee', 'actualShippingFee', 'incidentalAmount', 'quantity', 'unitPrice', 'unitCost', 'amount', 'stock', 'soldCount', 'sellPrice', 'costPrice', 'otherCost', 'price'])
const dates = new Set(['orderDate', 'shipDate', 'createdAt', 'date'])
const booleans = new Set(['monthEndChecked', 'active', 'isDebt', 'read'])
const sources = {
  orders: { model: CustomerRequest, href: '/admin/manage', fields: ['id', 'invoiceCode', 'customerName', 'customerPhone', 'deliveryRecipientName', 'deliveryPhone', 'deliveryAddress', 'orderDate', 'shipDate', 'deliveryDate', 'deliveryTimeSlot', 'deliveryNote', 'source', 'status', 'shippingStatus', 'paymentStatus', 'shippingProvider', 'shippingTrackingCode', 'productsTotal', 'addOnAmount', 'subtotal', 'deposit', 'paidAmount', 'codAmount', 'shippingFee', 'actualShippingFee', 'incidentalAmount', 'monthEndChecked', 'note', 'createdAt'], defaultFields: ['id', 'customerName', 'orderDate', 'shipDate', 'shippingStatus', 'subtotal'] },
  orderItems: { model: CustomerRequest, href: '/admin/manage', fields: ['id', 'customerName', 'orderDate', 'shipDate', 'shippingStatus', 'status', 'items.productId', 'items.productName', 'items.quantity', 'items.unitPrice', 'items.unitCost', 'items.color'], defaultFields: ['id', 'items.productName', 'items.quantity', 'items.unitPrice', 'orderDate'], unwind: 'items' },
  cashbook: { model: CashEntry, href: '/admin/cashbook', fields: ['id', 'type', 'date', 'amount', 'content', 'note', 'counterparty', 'isDebt', 'orderId', 'createdAt'], defaultFields: ['id', 'date', 'type', 'amount', 'content', 'counterparty'] },
  products: { model: Product, href: '/admin/products', fields: ['id', 'code', 'name', 'materials', 'description', 'stock', 'soldCount', 'sellPrice', 'costPrice', 'otherCost', 'active', 'categoryIds', 'createdAt'], defaultFields: ['id', 'name', 'stock', 'soldCount', 'sellPrice'] },
  categories: { model: Category, href: '/admin/categories', fields: ['id', 'name', 'active', 'sortOrder', 'createdAt'], defaultFields: ['id', 'name', 'active'] },
  accessories: { model: Accessory, href: '/admin/accessories', fields: ['id', 'name', 'price', 'active', 'createdAt'], defaultFields: ['id', 'name', 'price', 'active'] },
  cards: { model: Card, href: '/admin/qr', fields: ['id', 'code', 'label', 'senderName', 'recipientName', 'phone', 'message', 'createdAt'], defaultFields: ['id', 'code', 'label', 'recipientName', 'createdAt'] },
  notifications: { model: Notification, href: '/admin', fields: ['id', 'type', 'title', 'body', 'read', 'referenceId', 'createdAt'], defaultFields: ['id', 'title', 'read', 'createdAt'] },
}

const labels = { orders: 'đơn hàng', orderItems: 'sản phẩm trong đơn', cashbook: 'sổ quỹ', products: 'sản phẩm', categories: 'danh mục', accessories: 'phụ kiện', cards: 'thiệp QR', notifications: 'thông báo' }
const fieldLabels = { id: 'mã', code: 'mã sản phẩm', invoiceCode: 'mã hóa đơn', customerName: 'khách hàng', customerPhone: 'số điện thoại', deliveryRecipientName: 'người nhận', deliveryPhone: 'điện thoại nhận', deliveryAddress: 'địa chỉ', orderDate: 'ngày đặt', shipDate: 'ngày ship', subtotal: 'tổng giá trị đơn', productsTotal: 'tiền sản phẩm', deposit: 'tiền cọc', paidAmount: 'đã thanh toán', codAmount: 'COD', amount: 'số tiền', quantity: 'số lượng', stock: 'tồn kho', soldCount: 'số lượng đã bán', sellPrice: 'giá bán', price: 'giá', name: 'tên', 'items.productName': 'sản phẩm', 'items.quantity': 'số lượng', 'items.unitPrice': 'đơn giá', date: 'ngày', type: 'loại', shippingStatus: 'trạng thái giao', paymentStatus: 'thanh toán' }

const planSchema = {
  type: 'object', properties: { queries: { type: 'array', items: { type: 'object', properties: {
    source: { type: 'string' }, operation: { type: 'string' }, valueField: { type: 'string' }, groupBy: { type: 'string' },
    fields: { type: 'array', items: { type: 'string' } }, sortField: { type: 'string' }, sortDirection: { type: 'string' },
    limit: { type: 'integer' }, periodField: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
    filters: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, op: { type: 'string' }, value: { type: 'string' } }, required: ['field', 'op', 'value'] } },
  }, required: ['source', 'operation'] } } }, required: ['queries'],
}

function vietnamToday() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const part = (type) => parts.find((item) => item.type === type).value
  return `${part('year')}-${part('month')}-${part('day')}`
}

async function callGemini(system, user, schema) {
  const response = await fetch(`${GEMINI_BASE_URL}/${encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite')}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 2200, responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } } },
    }),
    cache: 'no-store', signal: AbortSignal.timeout(25000),
  })
  if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`)
  const payload = await response.json()
  const raw = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || ''
  return JSON.parse(raw)
}

function planPrompt() {
  const schema = Object.fromEntries(Object.entries(sources).map(([name, config]) => [name, config.fields]))
  return `Bạn lập kế hoạch TRUY VẤN CHỈ ĐỌC cho chatbot quản trị cửa hàng hoa. Ngày hiện tại tại Việt Nam: ${vietnamToday()}.
Chỉ trả JSON đúng schema. Nếu câu hỏi không thể trả lời bằng các dữ liệu trong danh sách, trả queries rỗng. Tối đa 4 queries, mỗi query dùng source và field trong danh sách: ${JSON.stringify(schema)}.
operation: count, sum, average, group, list. Với group, groupBy bắt buộc; valueField là số cần tính tổng, bỏ trống để đếm. Với sum/average, valueField bắt buộc. list dùng fields và sortField; limit tối đa 20. Sắp xếp sortDirection asc/desc.
filters có op eq, contains, gt, gte, lt, lte, ne, notin. Với notin, value là các giá trị cách nhau bằng dấu phẩy. value luôn là chuỗi. Chỉ dùng field hợp lệ. Ngày dùng periodField + from/to YYYY-MM-DD (tại Việt Nam); không dùng filters cho ngày. Nếu hỏi hôm nay/ngày mai/tháng này, tự tính ngày chính xác. Ngày giao dùng shipDate, ngày đặt dùng orderDate; deliveryDate là chuỗi nhập tay, không dùng làm periodField. Nếu hỏi "cần giao", loại đơn status cancelled và shippingStatus delivered, delivery_failed, returned, cancelled. Nếu hỏi sản phẩm đã bán từ các đơn, dùng orderItems; nếu hỏi thông tin catalog/tồn kho dùng products. Doanh thu đơn là subtotal (loại đơn hủy); tiền thực thu/chi dùng cashbook. Chỉ đưa vào kế hoạch điều kiện người dùng thực sự yêu cầu; tuyệt đối không tự bịa tên, ngày, số liệu. Không truy vấn dữ liệu ngoài schema.`
}

function valueFor(field, raw) {
  if (numeric.has(field) || numeric.has(field.split('.').at(-1))) {
    const value = Number(raw)
    if (!Number.isFinite(value)) throw new Error('Giá trị số không hợp lệ')
    return value
  }
  if (booleans.has(field)) {
    if (!['true', 'false'].includes(raw)) throw new Error('Giá trị đúng/sai không hợp lệ')
    return raw === 'true'
  }
  return raw
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
function validIso(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateQuery(query) {
  const config = sources[query?.source]
  if (!config || !['count', 'sum', 'average', 'group', 'list'].includes(query.operation)) throw new Error('Truy vấn không được hỗ trợ')
  const allowed = new Set(config.fields)
  const field = (value) => !value || allowed.has(value)
  if (!field(query.valueField) || !field(query.groupBy) || !field(query.sortField) || !field(query.periodField)) throw new Error('Trường dữ liệu không được hỗ trợ')
  if (['sum', 'average'].includes(query.operation) && !numeric.has(query.valueField) && !numeric.has(query.valueField?.split('.').at(-1))) throw new Error('Phép tính cần trường số')
  if (query.operation === 'group' && !query.groupBy) throw new Error('Thiếu trường nhóm')
  if (query.operation === 'group' && query.valueField && !numeric.has(query.valueField) && !numeric.has(query.valueField?.split('.').at(-1))) throw new Error('Phép tính cần trường số')
  if (query.periodField && (!dates.has(query.periodField) || !validIso(query.from) || !validIso(query.to) || query.from > query.to)) throw new Error('Khoảng ngày không hợp lệ')
  if (query.fields && (!Array.isArray(query.fields) || query.fields.some((item) => !allowed.has(item)))) throw new Error('Trường hiển thị không hợp lệ')
  if (query.filters && (!Array.isArray(query.filters) || query.filters.length > 8 || query.filters.some((item) => !allowed.has(item.field) || !['eq', 'contains', 'gt', 'gte', 'lt', 'lte', 'ne', 'notin'].includes(item.op) || typeof item.value !== 'string' || item.value.length > 120))) throw new Error('Bộ lọc không hợp lệ')
  if (query.filters?.some((item) => item.op === 'contains' && (numeric.has(item.field) || numeric.has(item.field.split('.').at(-1)) || booleans.has(item.field)))) throw new Error('Không thể tìm chuỗi trong trường số')
  return { ...query, limit: Math.min(20, Math.max(1, Number(query.limit) || 10)) }
}

export function normalizePlanQuery(question, query) {
  const q = normalizeQuestion(question)
  const normalized = { ...query }
  normalized.filters = [...(Array.isArray(query.filters) ? query.filters : [])]
  if (normalized.periodField === 'deliveryDate') normalized.periodField = 'shipDate'
  const inferredPeriod = parsePeriod(q)
  if (normalized.periodField && (!validIso(normalized.from) || !validIso(normalized.to)) && inferredPeriod) {
    normalized.from = inferredPeriod.from
    normalized.to = inferredPeriod.to
  }
  if (normalized.source === 'products' && /ton kho/.test(q) && /it nhat|thap nhat|nhieu nhat|cao nhat/.test(q)) {
    normalized.operation = 'list'
    normalized.sortField = 'stock'
    normalized.sortDirection = /it nhat|thap nhat/.test(q) ? 'asc' : 'desc'
    normalized.fields = ['id', 'code', 'name', 'stock']
    normalized.limit = 20
    normalized.extremeField = 'stock'
  }
  if (normalized.source === 'products' && /ban chay nhat|ban nhieu nhat/.test(q)) {
    normalized.operation = 'list'
    normalized.sortField = 'soldCount'
    normalized.sortDirection = 'desc'
    normalized.fields = ['id', 'code', 'name', 'soldCount']
    normalized.limit = 5
    normalized.extremeField = 'soldCount'
  }
  if (normalized.source === 'orderItems' && /ban chay nhat|ban nhieu nhat/.test(q)) {
    normalized.operation = 'group'
    normalized.groupBy = 'items.productName'
    normalized.valueField = 'items.quantity'
    normalized.sortDirection = 'desc'
    normalized.limit = 20
    normalized.extremeField = 'value'
  }
  if (normalized.source === 'orders' && /gan nhat|moi nhat|cu nhat/.test(q)) {
    normalized.operation = 'list'
    normalized.sortField = 'orderDate'
    normalized.sortDirection = /cu nhat/.test(q) ? 'asc' : 'desc'
    normalized.fields = ['id', 'invoiceCode', 'customerName', 'orderDate', 'subtotal']
    normalized.limit = 1
  }
  if (normalized.source === 'orders' && /can giao/.test(q)) {
    normalized.filters = normalized.filters.filter((item) => !['status', 'shippingStatus'].includes(item.field))
    normalized.filters.push(
      { field: 'status', op: 'ne', value: 'cancelled' },
      { field: 'shippingStatus', op: 'notin', value: 'delivered,delivery_failed,returned,cancelled' },
    )
    if (inferredPeriod) {
      normalized.periodField = 'shipDate'
      normalized.from = inferredPeriod.from
      normalized.to = inferredPeriod.to
    }
  }
  if (normalized.source === 'cashbook') {
    const asksIncome = /\bthu\b/.test(q)
    const asksExpense = /\bchi\b|chi phi/.test(q)
    if (asksIncome || asksExpense) {
      normalized.filters = normalized.filters.filter((item) => item.field !== 'type')
      if (asksIncome && asksExpense) {
        normalized.operation = 'group'
        normalized.groupBy = 'type'
        normalized.valueField = 'amount'
      } else {
        normalized.filters.push({ field: 'type', op: 'eq', value: asksExpense ? 'expense' : 'income' })
        if (/lon nhat|nhieu nhat|cao nhat|nho nhat|it nhat/.test(q)) {
          normalized.operation = 'list'
          normalized.sortField = 'amount'
          normalized.sortDirection = /nho nhat|it nhat/.test(q) ? 'asc' : 'desc'
          normalized.fields = ['id', 'date', 'content', 'amount', 'counterparty']
          normalized.limit = 1
        } else if (/liet ke|chi tiet|nhung khoan|cac khoan/.test(q)) {
          normalized.operation = 'list'
          normalized.fields = ['id', 'date', 'content', 'amount', 'counterparty']
        } else if (/bao nhieu khoan|may khoan/.test(q)) {
          normalized.operation = 'count'
        } else {
          normalized.operation = 'sum'
          normalized.valueField = 'amount'
        }
      }
    }
    if (inferredPeriod) {
      normalized.periodField = 'date'
      normalized.from = inferredPeriod.from
      normalized.to = inferredPeriod.to
    }
  }
  return normalized
}

function buildMatch(query) {
  const match = ['products', 'orders', 'orderItems', 'notifications'].includes(query.source)
    ? { deletedAt: null }
    : {}
  const conditions = []
  if (query.periodField) conditions.push(buildDateRangeFilter(query.periodField, query.from, query.to))
  for (const filter of query.filters || []) {
    if (filter.op === 'notin') {
      conditions.push({ [filter.field]: { $nin: filter.value.split(',').map((item) => valueFor(filter.field, item.trim())).slice(0, 10) } })
      continue
    }
    const value = valueFor(filter.field, filter.value)
    if (filter.op === 'contains' && typeof value === 'string') {
      conditions.push({ [filter.field]: { $regex: escapeRegex(value), $options: 'i' } })
    } else if (filter.op === 'eq' && typeof value === 'string') {
      conditions.push({ [filter.field]: { $regex: `^${escapeRegex(value)}$`, $options: 'i' } })
    } else if (filter.op === 'eq') conditions.push({ [filter.field]: value })
    else conditions.push({ [filter.field]: { [`$${filter.op}`]: value } })
  }
  if ((query.source === 'orders' && ['sum', 'average'].includes(query.operation) && query.valueField === 'subtotal') || query.source === 'orderItems') {
    if (!query.filters?.some((item) => ['status', 'shippingStatus'].includes(item.field))) {
      conditions.push({ status: { $ne: 'cancelled' } }, { shippingStatus: { $ne: 'cancelled' } })
    }
  }
  if (query.source === 'products' && ['stock', 'soldCount'].includes(query.sortField)) conditions.push({ [query.sortField]: { $type: 'number' } })
  if (conditions.length) match.$and = conditions
  return match
}

async function runQuery(query) {
  const config = sources[query.source]
  const pipeline = [{ $match: buildMatch(query) }]
  if (config.unwind) pipeline.push({ $unwind: `$${config.unwind}` })
  if (query.operation === 'count') pipeline.push({ $count: 'value' })
  else if (query.operation === 'sum' || query.operation === 'average') {
    pipeline.push({ $group: { _id: null, value: { [query.operation === 'sum' ? '$sum' : '$avg']: `$${query.valueField}` }, count: { $sum: 1 } } })
  } else if (query.operation === 'group') {
    pipeline.push({ $group: { _id: `$${query.groupBy}`, count: { $sum: 1 }, value: query.valueField ? { $sum: `$${query.valueField}` } : { $sum: 1 } } })
    pipeline.push({ $sort: { value: query.sortDirection === 'asc' ? 1 : -1, _id: 1 } }, { $limit: query.limit })
  } else {
    const fields = (query.fields?.length ? query.fields : config.defaultFields).slice(0, 10)
    const sortField = config.fields.includes(query.sortField) ? query.sortField : config.fields.includes('createdAt') ? 'createdAt' : 'name'
    pipeline.push({ $sort: { [sortField]: query.sortDirection === 'asc' ? 1 : -1 } })
    pipeline.push({ $limit: query.limit })
    pipeline.push({ $project: Object.fromEntries([['_id', 0], ...fields.map((field) => [field.replace('.', '_'), `$${field}`])]) })
  }
  const rows = await config.model.aggregate(pipeline)
  const selectedRows = query.extremeField && rows.length ? rows.filter((row) => row[query.extremeField] === rows[0][query.extremeField]) : rows
  return { source: query.source, operation: query.operation, valueField: query.valueField || '', groupBy: query.groupBy || '', filters: query.filters || [], period: query.periodField ? { field: query.periodField, from: query.from, to: query.to } : null, rows: selectedRows, truncated: !query.extremeField && (query.operation === 'list' || query.operation === 'group') ? rows.length === query.limit : false }
}

function resultHref(query, result) {
  const base = sources[query.source].href
  if (query.source === 'orders' || query.source === 'orderItems') {
    const params = new URLSearchParams()
    for (const filter of query.filters || []) {
      if (filter.op === 'eq' && ['status', 'shippingStatus', 'paymentStatus'].includes(filter.field)) params.set(filter.field, filter.value)
      if (filter.field === 'shippingStatus' && filter.op === 'notin' && ['delivered', 'delivery_failed', 'returned', 'cancelled'].every((status) => filter.value.split(',').map((item) => item.trim()).includes(status))) params.set('shippingStatus', 'needs_delivery')
      if (['customerName', 'customerPhone', 'invoiceCode', 'id', 'items.productName'].includes(filter.field)) params.set('q', filter.value)
    }
    if (['shipDate', 'orderDate'].includes(query.periodField)) {
      params.set('from', query.from); params.set('to', query.to)
      if (query.periodField !== 'shipDate') params.set('dateField', query.periodField)
    }
    if (result.rows.length === 1 && result.rows[0]?.id && query.operation === 'list') return `/admin/orders/${encodeURIComponent(result.rows[0].id)}`
    return `${base}${params.size ? `?${params}` : ''}`
  }
  if (query.source === 'cashbook' && query.periodField) {
    const params = new URLSearchParams({ month: String(Number(query.from.slice(5, 7))), year: query.from.slice(0, 4), from: query.from, to: query.to })
    const type = query.filters?.find((item) => item.field === 'type' && item.op === 'eq')
    if (type) params.set('type', type.value)
    return `${base}?${params}`
  }
  if (query.source === 'products' && result.rows.length === 1 && result.rows[0]?.id && query.operation === 'list') return `/admin/products/${encodeURIComponent(result.rows[0].id)}`
  return base
}

const moneyFields = new Set(['subtotal', 'productsTotal', 'addOnAmount', 'deposit', 'paidAmount', 'codAmount', 'shippingFee', 'actualShippingFee', 'incidentalAmount', 'amount', 'unitPrice', 'unitCost', 'sellPrice', 'costPrice', 'otherCost', 'price', 'items.unitPrice', 'items.unitCost'])
function displayValue(field, value) {
  if (value == null || value === '') return '—'
  if (field === 'type' && value === 'income') return 'Khoản thu'
  if (field === 'type' && value === 'expense') return 'Khoản chi'
  if (value instanceof Date || dates.has(field)) {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(parsed)
  }
  if (typeof value === 'number') return `${new Intl.NumberFormat('vi-VN').format(value)}${moneyFields.has(field) ? ' đ' : ''}`
  if (typeof value === 'boolean') return value ? 'có' : 'không'
  if (Array.isArray(value)) return value.join(', ')
  return String(value)
}

function formatRow(row) {
  return Object.entries(row).filter(([key]) => key !== '_id' && !(key === 'id' && (row.invoiceCode || row.code || row.name))).map(([key, value]) => {
    const sourceField = key.replace('_', '.')
    return `${fieldLabels[key] || fieldLabels[sourceField] || key}: ${displayValue(sourceField, value)}`
  }).join(' · ')
}

export function answerFromResults(results) {
  return results.map((result) => {
    const name = labels[result.source]
    const field = fieldLabels[result.valueField] || result.valueField
    const asVietnameseDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
    const period = result.period
      ? result.period.from === result.period.to
        ? ` ngày ${asVietnameseDate(result.period.from)}`
        : ` từ ${asVietnameseDate(result.period.from)} đến ${asVietnameseDate(result.period.to)}`
      : ''
    const cashType = result.source === 'cashbook' ? result.filters?.find((item) => item.field === 'type' && item.op === 'eq')?.value : ''
    const needsDelivery = result.source === 'orders' && result.filters?.some((item) => item.field === 'shippingStatus' && item.op === 'notin' && item.value.includes('delivered'))
    if (result.operation === 'count') return `Có ${displayValue('', result.rows[0]?.value || 0)} ${name}${needsDelivery ? ' cần giao' : ''}${period}.`
    if (result.operation === 'sum' || result.operation === 'average') {
      const verb = result.operation === 'sum' ? 'Tổng' : 'Trung bình'
      const subject = cashType === 'expense' ? 'khoản chi' : cashType === 'income' ? 'khoản thu' : name
      return `${verb} ${field} của ${subject}${period}: ${displayValue(result.valueField, result.rows[0]?.value || 0)} (${result.rows[0]?.count || 0} bản ghi).`
    }
    if (!result.rows.length) return `Không tìm thấy ${name} phù hợp${period}.`
    if (result.operation === 'group') {
      const groups = result.rows.map((row, index) => `${index + 1}. ${displayValue(result.groupBy, row._id)}: ${displayValue(result.valueField, row.value)}${result.valueField ? ` (${row.count} bản ghi)` : ''}`)
      const income = result.source === 'cashbook' && result.groupBy === 'type' ? result.rows.find((row) => row._id === 'income')?.value || 0 : null
      const expense = result.source === 'cashbook' && result.groupBy === 'type' ? result.rows.find((row) => row._id === 'expense')?.value || 0 : null
      const balance = income !== null ? `\nThu trừ chi: ${displayValue('amount', income - expense)} (chưa gồm số dư đầu kỳ).` : ''
      return `${name.charAt(0).toUpperCase() + name.slice(1)} theo ${fieldLabels[result.groupBy] || result.groupBy}${period}:\n${groups.join('\n')}${balance}${result.truncated ? '\nChỉ hiển thị các nhóm đầu tiên.' : ''}`
    }
    const rows = result.rows.map((row, index) => `${index + 1}. ${formatRow(row)}`)
    return `${name.charAt(0).toUpperCase() + name.slice(1)}${period}:\n${rows.join('\n')}${result.truncated ? '\nChỉ hiển thị các mục đầu tiên.' : ''}`
  }).join('\n\n')
}

export async function answerWithAi(question) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is missing')
  const plan = await callGemini(planPrompt(), question, planSchema)
  const queries = (Array.isArray(plan?.queries) ? plan.queries : []).slice(0, 4).map((query) => validateQuery(normalizePlanQuery(question, query)))
  if (!queries.length) throw new Error('AI did not return a supported query')
  const results = await Promise.all(queries.map(runQuery))
  const q = normalizeQuestion(question)
  const title = queries.length === 1 && queries[0].source === 'products' && queries[0].extremeField === 'stock'
    ? `Sản phẩm tồn kho ${queries[0].sortDirection === 'asc' ? 'thấp nhất' : 'cao nhất'}`
    : queries.length === 1 && queries[0].source === 'orderItems' && queries[0].extremeField === 'value'
      ? 'Sản phẩm bán nhiều nhất trong đơn'
    : queries.length === 1 && queries[0].source === 'orders' && /gan nhat|moi nhat/.test(q)
      ? 'Đơn hàng gần nhất'
      : queries.length === 1 ? `${labels[queries[0].source].charAt(0).toUpperCase()}${labels[queries[0].source].slice(1)}` : 'Phân tích dữ liệu'
  const message = answerFromResults(results)
  const actions = queries.flatMap((query, index) => {
    const result = results[index]
    if (query.source === 'orderItems' && query.operation === 'group' && query.groupBy === 'items.productName') {
      return result.rows.slice(0, 5).filter((row) => row._id).map((row) => ({ label: `Xem đơn có ${row._id}`, href: `/admin/manage?q=${encodeURIComponent(row._id)}` }))
    }
    if (query.operation === 'list' && result.rows.length > 0 && result.rows.length <= 5 && ['orders', 'products'].includes(query.source)) {
      return result.rows.filter((row) => row.id).map((row) => ({
        label: query.source === 'orders' ? `Xem đơn ${row.invoiceCode || row.id}` : `Xem ${row.name || row.code || 'sản phẩm'}`,
        href: query.source === 'orders' ? `/admin/orders/${encodeURIComponent(row.id)}` : `/admin/products/${encodeURIComponent(row.id)}`,
      }))
    }
    return [{ label: `Xem ${labels[query.source]}`, href: resultHref(query, result) }]
  })
    .filter((item, index, all) => all.findIndex((other) => other.href === item.href) === index)
  return { title, message, actions }
}

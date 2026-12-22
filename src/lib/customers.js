// Khách hàng gộp theo SĐT (chỉ chữ số). Pipeline Mongo + hàm thuần cho hậu xử lý.

/** '+84 912.345.678' / '84912345678' / '0912345678' → '0912345678'. Rỗng nếu không có chữ số. */
export function normalizePhone(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '')
  return /^84\d{9}$/.test(digits) ? `0${digits.slice(2)}` : digits
}

/** Cùng phép chuẩn hóa ở trên nhưng chạy trong aggregation → trường `phone`. */
export const PHONE_STAGES = [
  {
    $addFields: {
      phone: {
        $reduce: {
          input: { $regexFindAll: { input: { $ifNull: ['$customerPhone', ''] }, regex: '\\d' } },
          initialValue: '',
          in: { $concat: ['$$value', '$$this.match'] },
        },
      },
    },
  },
  {
    $addFields: {
      phone: {
        $cond: [
          { $regexMatch: { input: '$phone', regex: '^84\\d{9}$' } },
          { $concat: ['0', { $substrCP: ['$phone', 2, 9] }] },
          '$phone',
        ],
      },
    },
  },
]

const SORTS = {
  recent: { lastOrderAt: -1, _id: 1 },
  spend: { totalSpend: -1, _id: 1 },
  orders: { orderCount: -1, totalSpend: -1, _id: 1 },
}

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Pipeline danh sách khách. `base` = filter đơn đang hoạt động (chưa xóa, chưa hủy).
 * Kết quả: [{ rows: [...], total: [{ n }] }]
 */
export function buildCustomerPipeline({ base, q = '', sort = 'recent', page = 1, limit = 25 } = {}) {
  const sortKey = SORTS[sort] ? sort : 'recent'
  const keyword = String(q || '').trim()
  const digits = keyword.replace(/\D/g, '')
  const after = []
  if (keyword) {
    after.push({
      $match: {
        $or: [
          { name: { $regex: escapeRegex(keyword), $options: 'i' } },
          ...(digits.length >= 3 ? [{ _id: { $regex: escapeRegex(digits) } }] : []),
        ],
      },
    })
  }
  return [
    { $match: base || {} },
    ...PHONE_STAGES,
    { $match: { phone: { $ne: '' } } },
    { $addFields: { at: { $ifNull: ['$orderDate', '$createdAt'] } } },
    { $sort: { at: -1, createdAt: -1 } }, // $first / $push theo thứ tự mới → cũ
    {
      $group: {
        _id: '$phone',
        name: { $first: '$customerName' },
        orderCount: { $sum: 1 },
        totalSpend: { $sum: { $ifNull: ['$subtotal', 0] } },
        lastOrderAt: { $max: '$at' },
        firstOrderAt: { $min: '$at' },
        addresses: { $push: '$deliveryAddress' },
      },
    },
    ...after,
    {
      $facet: {
        rows: [
          { $sort: SORTS[sortKey] },
          { $skip: (Math.max(1, Number(page) || 1) - 1) * limit },
          { $limit: limit },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ]
}

const DAY_MS = 24 * 60 * 60 * 1000

export function customerTags({ orderCount = 0, totalSpend = 0, lastOrderAt = null }, now = new Date()) {
  const tags = []
  if (orderCount >= 10 || totalSpend >= 10_000_000) tags.push('VIP')
  if (orderCount >= 3) tags.push('Khách quen')
  if (orderCount === 1) tags.push('Khách mới')
  const last = lastOrderAt ? new Date(lastOrderAt).getTime() : NaN
  if (orderCount >= 2 && Number.isFinite(last) && now.getTime() - last > 90 * DAY_MS) tags.push('Lâu chưa quay lại')
  return tags
}

/** Địa chỉ khác nhau, mới nhất trước (đầu vào đã sắp mới → cũ), tối đa n. */
export function distinctAddresses(addresses = [], n = 3) {
  const seen = new Set()
  const out = []
  for (const raw of addresses) {
    const address = String(raw || '').trim()
    const key = address.toLowerCase()
    if (!address || seen.has(key)) continue
    seen.add(key)
    out.push(address)
    if (out.length >= n) break
  }
  return out
}

const iso = (value) => (value ? new Date(value).toISOString() : null)

/** Dòng $group → khách trả về client. */
export function finalizeCustomer(row, now = new Date()) {
  return {
    phone: row._id,
    name: row.name || '',
    orderCount: row.orderCount || 0,
    totalSpend: row.totalSpend || 0,
    lastOrderAt: iso(row.lastOrderAt),
    firstOrderAt: iso(row.firstOrderAt),
    addresses: distinctAddresses(row.addresses),
    tags: customerTags(row, now),
  }
}

/** Tóm tắt từ danh sách đơn của 1 khách (mới → cũ, đã loại đơn hủy) — dùng cho trang chi tiết. */
export function summarizeCustomerOrders(phone, orders, now = new Date()) {
  const when = (order) => order.orderDate || order.createdAt
  const sorted = [...orders].sort((a, b) => new Date(when(b)) - new Date(when(a)))
  return finalizeCustomer(
    {
      _id: phone,
      name: sorted[0]?.customerName || '',
      orderCount: sorted.length,
      totalSpend: sorted.reduce((sum, order) => sum + (Number(order.subtotal) || 0), 0),
      lastOrderAt: sorted.length ? when(sorted[0]) : null,
      firstOrderAt: sorted.length ? when(sorted[sorted.length - 1]) : null,
      addresses: sorted.map((order) => order.deliveryAddress),
    },
    now,
  )
}

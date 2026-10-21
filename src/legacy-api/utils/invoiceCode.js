import { Counter } from '../models/Counter.js'
import { CustomerRequest } from '../models/CustomerRequest.js'

const VN_TZ = 'Asia/Ho_Chi_Minh'

function coerceDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  const parsed = new Date(value)
  if (!Number.isNaN(parsed.getTime())) return parsed
  return new Date()
}

function vnYmd(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const map = Object.fromEntries(
    parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]),
  )
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
  }
}

function invoicePrefix(day, month, year) {
  return `${String(day).padStart(2, '0')}${String(month).padStart(2, '0')}${year}-`
}

function legacyInvoicePrefix(day, month, year) {
  return `${day}T${month}.${String(year).slice(-2)}.`
}

export function invoiceCodePrefix(orderDate) {
  const { year, month, day } = vnYmd(coerceDate(orderDate))
  return invoicePrefix(day, month, year)
}

async function maxExistingSeq(prefixes) {
  const escaped = prefixes.map((prefix) => prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const rows = await CustomerRequest.find(
    { $or: escaped.map((prefix) => ({ invoiceCode: new RegExp(`^${prefix}\\d+$`, 'i') })) },
    { invoiceCode: 1, _id: 0 },
  ).lean()

  let max = 0
  for (const row of rows) {
    const match = String(row.invoiceCode).match(/(?:\.|-)(\d+)$/)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max
}

async function nextDaySeq(year, month, day) {
  const prefix = invoicePrefix(day, month, year)
  const key = `invoice:${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  const existing = await Counter.findById(key).lean()
  if (!existing) {
    try {
      await Counter.create({ _id: key, seq: await maxExistingSeq([prefix, legacyInvoicePrefix(day, month, year)]) })
    } catch (error) {
      if (error?.code !== 11000) throw error
    }
  }

  const doc = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  )
  return { seq: doc.seq, prefix }
}

async function invoiceExists(code) {
  return Boolean(await CustomerRequest.exists({ invoiceCode: String(code).toUpperCase() }))
}

export function isInvoiceCodeConflict(error) {
  if (error?.code !== 11000) return false
  const haystack = JSON.stringify(error.keyPattern || error.keyValue || error.message || '')
  return /invoicecode/i.test(haystack)
}

/**
 * Mã đơn theo ngày đặt (giờ VN), luôn có năm → không trùng giữa các năm.
 * Đơn thứ 5 ngày 12/8/2026 → 12082026-5
 *
 * Seq lấy atomic (Counter) + unique index invoiceCode.
 */
export async function createUniqueInvoiceCode(orderDate = new Date()) {
  const { year, month, day } = vnYmd(coerceDate(orderDate))

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const { seq, prefix } = await nextDaySeq(year, month, day)
    const code = `${prefix}${seq}`
    if (!(await invoiceExists(code))) return code
  }

  throw new Error('Không thể tạo mã hóa đơn.')
}

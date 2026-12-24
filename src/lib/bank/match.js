// Khớp nội dung chuyển khoản với mã đơn + quy tắc số tiền. Thuần, không DB.
import { timingSafeEqual } from 'node:crypto'

/** So sánh bí mật chống timing attack (độ dài khác cũng trả false). */
export function safeEqual(given, expected) {
  const a = Buffer.from(String(given ?? ''))
  const b = Buffer.from(String(expected ?? ''))
  return b.length > 0 && a.length === b.length && timingSafeEqual(a, b)
}

/** SePay: header `Authorization: Apikey <key>`. */
export function verifySepay(headers, key) {
  const auth = String(headers.get?.('authorization') ?? headers.authorization ?? '')
  const m = auth.match(/^apikey\s+(.+)$/i)
  return Boolean(m) && safeEqual(m[1].trim(), key)
}

/** Casso: header `secure-token`. */
export function verifyCasso(headers, token) {
  return safeEqual(headers.get?.('secure-token') ?? headers['secure-token'], token)
}

const toDate = (value) => {
  // Giờ ngân hàng dạng "2026-12-22 10:30:00" là giờ VN.
  const text = String(value ?? '').trim()
  const d = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ? new Date(`${text.replace(' ', 'T')}+07:00`) : new Date(text)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

/** SePay body → giao dịch chuẩn; null nếu thiếu id/amount. direction: 'in' | 'out'. */
export function normalizeSepay(body) {
  const txId = String(body?.id ?? '').trim()
  const amount = Math.trunc(Number(body?.transferAmount))
  if (!txId || !Number.isFinite(amount) || amount <= 0) return null
  return {
    provider: 'sepay', txId, amount,
    direction: body.transferType === 'out' ? 'out' : 'in',
    content: String(body.content || body.description || '').slice(0, 500),
    at: toDate(body.transactionDate),
    accountNumber: String(body.accountNumber || ''),
    reference: String(body.referenceCode || ''),
  }
}

/** Casso body → danh sách giao dịch chuẩn (bỏ dòng hỏng). Số âm = tiền ra. */
export function normalizeCasso(body) {
  const rows = Array.isArray(body?.data) ? body.data : []
  return rows.flatMap((row) => {
    const txId = String(row?.id ?? row?.tid ?? '').trim()
    const raw = Math.trunc(Number(row?.amount))
    if (!txId || !Number.isFinite(raw) || raw === 0) return []
    return [{
      provider: 'casso', txId, amount: Math.abs(raw), direction: raw < 0 ? 'out' : 'in',
      content: String(row.description || '').slice(0, 500),
      at: toDate(row.when),
      accountNumber: String(row.bank_sub_acc_id || ''),
      reference: String(row.tid || ''),
    }]
  })
}

/**
 * Ứng viên mã đơn từ nội dung CK: mỗi lần xuất hiện trong nội dung cho 1 nhóm phương án (ưu tiên cao → thấp).
 * - Mã mới DDMMYYYY-seq: "22122026-31", "22122026 31", "2212202631" (seq 1-4 chữ số).
 *   Dính liền với số khác ("2212202631500000") thì thử seq từ dài tới ngắn.
 * - Mã cũ / dạng khác: từng token chữ-số-chấm-gạch (vd "5T8.26.3").
 * @returns {string[][]}
 */
export function extractOrderCodes(content) {
  const text = String(content ?? '').toUpperCase()
  const groups = []
  const validDate = (d, mo) => +d >= 1 && +d <= 31 && +mo >= 1 && +mo <= 12
  for (const m of text.matchAll(/(?<!\d)(\d{2})(\d{2})(20\d{2})\s*-?\s*(\d{1,4})(?!\d)/g)) {
    if (validDate(m[1], m[2])) groups.push([`${m[1]}${m[2]}${m[3]}-${Number(m[4])}`])
  }
  for (const m of text.matchAll(/(?<!\d)(\d{2})(\d{2})(20\d{2})(\d{5,})/g)) {
    if (!validDate(m[1], m[2])) continue
    const group = []
    for (let len = 4; len >= 1; len -= 1) group.push(`${m[1]}${m[2]}${m[3]}-${Number(m[4].slice(0, len))}`)
    groups.push(group)
  }
  for (const token of text.split(/[^A-Z0-9.\-]+/)) {
    const code = token.replace(/^[.\-]+|[.\-]+$/g, '')
    if (code.length >= 4) groups.push([code])
  }
  return groups
}

/**
 * Chọn đơn khớp. orders: đơn đã truy vấn theo mọi ứng viên (cần invoiceCode, id).
 * @returns {{order: object|null, reason: 'ok'|'none'|'ambiguous'}}
 */
export function pickOrder(groups, orders) {
  const byCode = new Map(orders.map((o) => [String(o.invoiceCode || '').toUpperCase(), o]))
  const found = new Map()
  for (const group of groups) {
    const hit = group.map((c) => byCode.get(c)).find(Boolean)
    if (hit) found.set(hit.id, hit)
  }
  if (found.size === 0) return { order: null, reason: 'none' }
  if (found.size > 1) return { order: null, reason: 'ambiguous' }
  return { order: [...found.values()][0], reason: 'ok' }
}

/** Số tiền còn phải cọc của đơn (cọc đã hứa − đã thu). */
export function expectedDeposit(order) {
  return Math.max(0, (Number(order?.deposit) || 0) - (Number(order?.paidAmount) || 0))
}

/**
 * Quy tắc tự khớp: có đơn + còn khoản cọc phải thu + tiền ≥ khoản đó.
 * @returns {{ok: boolean, reason: string}}
 */
export function amountRule(order, amount) {
  const expected = expectedDeposit(order)
  if (expected <= 0) return { ok: false, reason: 'Đơn không còn khoản cọc cần thu (đã thu đủ hoặc chưa đặt cọc).' }
  if (amount < expected) return { ok: false, reason: `Thiếu tiền: nhận ${amount.toLocaleString('vi-VN')}đ, cần ${expected.toLocaleString('vi-VN')}đ.` }
  return { ok: true, reason: '' }
}

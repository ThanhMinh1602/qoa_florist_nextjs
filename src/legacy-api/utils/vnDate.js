// Ngày lịch theo giờ Việt Nam (UTC+7, không DST), độc lập TZ của process.
const OFFSET_MS = 7 * 3600 * 1000

/** {y, m (1-12), d} của một instant theo lịch VN. */
export function vnParts(date = new Date()) {
  const s = new Date(date.getTime() + OFFSET_MS)
  return { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1, d: s.getUTCDate() }
}

/** 00:00 VN của ngày y-m-d (m 1-12; tràn tháng/năm tự chuẩn hóa). */
export function vnDate(y, m, d = 1) {
  return new Date(Date.UTC(y, m - 1, d) - OFFSET_MS)
}

/** Như vnDate nhưng null nếu ngày không có thật (vd 31/02). */
export function vnDateStrict(y, m, d) {
  const date = vnDate(y, m, d)
  const p = vnParts(date)
  return p.y === y && p.m === m && p.d === d ? date : null
}

export const vnStartOfDay = (date = new Date()) => { const p = vnParts(date); return vnDate(p.y, p.m, p.d) }
export const vnStartOfMonth = (date = new Date()) => { const p = vnParts(date); return vnDate(p.y, p.m, 1) }
export const vnStartOfYear = (date = new Date()) => vnDate(vnParts(date).y, 1, 1)

/** 'YYYY-MM-DD' theo lịch VN. */
export function vnIsoDate(date = new Date()) {
  const { y, m, d } = vnParts(date)
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

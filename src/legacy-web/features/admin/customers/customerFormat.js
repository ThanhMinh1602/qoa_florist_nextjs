const dateFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })

/** ISO → dd/mm/yyyy theo lịch VN; rỗng → '—'. */
export function fmtDate(iso) {
  const time = iso ? new Date(iso) : null
  return time && !Number.isNaN(time.getTime()) ? dateFmt.format(time) : '—'
}

/** "Hôm nay" / "5 ngày trước" / "3 tháng trước" / "2 năm trước". */
export function sinceLabel(iso, now = Date.now()) {
  const time = iso ? new Date(iso).getTime() : NaN
  if (!Number.isFinite(time)) return ''
  const days = Math.floor((now - time) / 86_400_000)
  if (days < 1) return 'Hôm nay'
  if (days < 31) return `${days} ngày trước`
  if (days < 365) return `${Math.floor(days / 30)} tháng trước`
  return `${Math.floor(days / 365)} năm trước`
}

export const TAG_TONES = { VIP: 'brand', 'Khách quen': 'success', 'Khách mới': 'info', 'Lâu chưa quay lại': 'warning' }

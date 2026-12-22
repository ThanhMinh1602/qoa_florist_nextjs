// Preset ngày theo lịch Việt Nam, không phụ thuộc TZ trình duyệt.
const VN_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Ngày lịch VN của `date`, trả về Date UTC-midnight để cộng trừ ngày không lệch theo TZ trình duyệt. */
function vnCalendarDay(date = new Date()) {
  return new Date(`${VN_DATE_FORMAT.format(date)}T00:00:00Z`)
}

function toIsoDate(utcDate) {
  return utcDate.toISOString().slice(0, 10)
}

function addDays(utcDate, days) {
  return new Date(utcDate.getTime() + days * 86400000)
}

export function getOrderDatePresetRange(preset, now = new Date()) {
  const today = vnCalendarDay(now)

  if (preset === 'today') {
    const iso = toIsoDate(today)
    return { from: iso, to: iso }
  }

  if (preset === 'tomorrow') {
    const iso = toIsoDate(addDays(today, 1))
    return { from: iso, to: iso }
  }

  if (preset === 'week') {
    const weekday = today.getUTCDay()
    const start = addDays(today, weekday === 0 ? -6 : 1 - weekday)
    return { from: toIsoDate(start), to: toIsoDate(addDays(start, 6)) }
  }

  if (preset === 'month') {
    const y = today.getUTCFullYear()
    const m = today.getUTCMonth()
    return { from: toIsoDate(new Date(Date.UTC(y, m, 1))), to: toIsoDate(new Date(Date.UTC(y, m + 1, 0))) }
  }

  return { from: '', to: '' }
}

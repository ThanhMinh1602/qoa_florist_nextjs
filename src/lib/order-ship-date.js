export function vietnamDateOnly(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(value)
    const part = (type) => parts.find((entry) => entry.type === type)?.value
    return `${part('year')}-${part('month')}-${part('day')}`
  }
  const raw = String(value || '').trim()
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return iso[0]
  const dmy = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  return ''
}

/** Trả YYYY-MM-DD: có ngày cần thì trước 5 ngày, nếu không thì sau ngày đặt 2 ngày. */
export function suggestOrderShipDate(orderDate, deliveryDate) {
  const needed = vietnamDateOnly(deliveryDate)
  const base = needed || vietnamDateOnly(orderDate)
  if (!base) return ''
  const [year, month, day] = base.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.toISOString().slice(0, 10) !== base) return ''
  date.setUTCDate(date.getUTCDate() + (needed ? -5 : 2))
  return date.toISOString().slice(0, 10)
}

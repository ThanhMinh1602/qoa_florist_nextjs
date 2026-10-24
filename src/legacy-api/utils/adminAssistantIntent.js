export function normalizeQuestion(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').replace(/\s+/g, ' ').trim()
}

function isoInVietnam(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const get = (type) => parts.find((part) => part.type === type).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

function shiftIso(iso, days) {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

export function parsePeriod(question, now = new Date()) {
  const today = isoInVietnam(now)
  const explicit = question.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/)
  if (explicit) {
    const year = Number(explicit[3] || today.slice(0, 4))
    const month = Number(explicit[2])
    const day = Number(explicit[1])
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const parsed = new Date(`${iso}T12:00:00Z`)
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso) {
      return { from: iso, to: iso, label: `${day}/${month}/${year}` }
    }
  }
  if (/hom nay|trong ngay/.test(question)) return { from: today, to: today, label: 'hôm nay' }
  if (/ngay mai/.test(question)) {
    const iso = shiftIso(today, 1)
    return { from: iso, to: iso, label: 'ngày mai' }
  }
  if (/hom qua/.test(question)) {
    const iso = shiftIso(today, -1)
    return { from: iso, to: iso, label: 'hôm qua' }
  }
  const monthMatch = question.match(/thang\s+(\d{1,2})(?:\s+nam\s+(\d{4}))?/)
  if (monthMatch || /thang nay/.test(question)) {
    const month = Number(monthMatch?.[1] || today.slice(5, 7))
    const year = Number(monthMatch?.[2] || today.slice(0, 4))
    if (month >= 1 && month <= 12) {
      const from = `${year}-${String(month).padStart(2, '0')}-01`
      const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
      return { from, to, label: `tháng ${month}/${year}` }
    }
  }
  if (/tuan nay/.test(question)) {
    const day = new Date(`${today}T12:00:00Z`).getUTCDay()
    const from = shiftIso(today, -(day === 0 ? 6 : day - 1))
    return { from, to: shiftIso(from, 6), label: 'tuần này' }
  }
  return null
}

export function classifyQuestion(raw, now = new Date()) {
  const q = normalizeQuestion(raw)
  const period = parsePeriod(q, now)
  if (/tong quan|tinh hinh chung|bao cao chung|tinh trang (?:toan bo )?he thong|^he thong$/.test(q)) return { kind: 'overview', period }
  if (/thong bao/.test(q)) return { kind: 'notifications', unreadOnly: /chua doc/.test(q) }
  if (/google calendar|dong bo lich|ket noi lich/.test(q)) return { kind: 'calendarSettings' }
  if (/cai dat web|cau hinh web|banner|trang chu/.test(q)) return { kind: 'siteSettings' }
  if (/loi nhuan/.test(q)) return { kind: 'orders', period, metric: 'profit', dateField: 'orderDate' }
  if (/so quy|quy tien|but toan|khoan thu|khoan chi|thu chi|dong tien|can doi soat|cong no|doanh thu|loi nhuan|chi phi/.test(q)) {
    if (/doanh thu|loi nhuan/.test(q) && /don|ban hang/.test(q)) return { kind: 'orders', period, metric: 'revenue', dateField: 'orderDate' }
    return { kind: 'cashbook', period, type: /chi|chi phi/.test(q) && !/thu chi/.test(q) ? 'expense' : /thu|doanh thu/.test(q) && !/thu chi/.test(q) ? 'income' : 'all', debt: /doi soat|cong no/.test(q) }
  }
  if (/san pham|ton kho|sap het hang|het hang|ban chay/.test(q)) return { kind: 'products', lowStock: /ton kho|sap het|het hang/.test(q), topSelling: /ban chay/.test(q) }
  if (/danh muc/.test(q)) return { kind: 'categories' }
  if (/phu kien/.test(q)) return { kind: 'accessories' }
  if (/thiep|ma qr|the qr| qr\b/.test(q)) return { kind: 'cards' }
  if (/lich/.test(q) && !/don/.test(q)) return { kind: 'calendar', period }

  const status = /giao that bai/.test(q) ? 'delivery_failed'
    : /tra hang|hoan hang/.test(q) ? 'returned'
      : /giao lai/.test(q) ? 'redelivery'
        : /huy/.test(q) ? 'cancelled'
          : /can giao/.test(q) ? 'needs_delivery'
            : /chua giao/.test(q) ? 'pending'
              : /dang len don/.test(q) ? 'booking'
                : /dang giao/.test(q) ? 'shipping'
                  : /da giao/.test(q) ? 'delivered'
                    : /da len don/.test(q) ? 'booked' : ''
  const payment = /chua thanh toan/.test(q) ? 'unpaid'
    : /da coc|tien coc/.test(q) ? 'deposit'
      : /da thanh toan/.test(q) ? 'paid' : ''
  const productionStatus = /dang doi hang/.test(q) ? 'waiting_stock'
    : /dang cam/.test(q) ? 'arranging'
      : /san sang/.test(q) ? 'ready'
        : /hoan thanh/.test(q) ? 'done'
          : /don moi/.test(q) ? 'pending' : ''
  if (/don|giao|ship|khach hang|thanh toan/.test(q) || status || payment) {
    return { kind: 'orders', period, status, productionStatus, payment, metric: 'count', dateField: /giao|ship/.test(q) || status ? 'shipDate' : 'orderDate' }
  }
  return { kind: 'help' }
}

import ExcelJS from 'exceljs'

const MONEY_FMT = '#,##0'

/** Chống formula injection khi mở bằng Excel. */
const safeText = (value) => {
  const text = String(value ?? '')
  return /^\s*[=+\-@]/.test(text) ? `'${text}` : text
}

const vnDay = (date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date))

/**
 * Sổ quỹ 1 tháng → workbook: sheet "Sổ quỹ" (có cột Danh mục + tổng) và "Theo danh mục".
 * @param entries bút toán (đã sắp ngày tăng dần)
 */
export function buildCashbookWorkbook(entries = [], label = '') {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Sổ quỹ')
  sheet.columns = [
    { header: 'Ngày', key: 'date', width: 12 },
    { header: 'Loại', key: 'type', width: 8 },
    { header: 'Danh mục', key: 'category', width: 16 },
    { header: 'Nội dung', key: 'content', width: 36 },
    { header: 'Đối tác', key: 'counterparty', width: 20 },
    { header: 'Ghi chú', key: 'note', width: 24 },
    { header: 'Công nợ', key: 'debt', width: 9 },
    { header: 'Thu', key: 'income', width: 14, style: { numFmt: MONEY_FMT } },
    { header: 'Chi', key: 'expense', width: 14, style: { numFmt: MONEY_FMT } },
  ]
  sheet.getRow(1).font = { bold: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]

  let income = 0
  let expense = 0
  const byCategory = new Map()
  for (const entry of entries) {
    const amount = Number(entry.amount) || 0
    const isIncome = entry.type === 'income'
    const category = String(entry.category || '').trim() || 'Khác'
    if (isIncome) income += amount
    else expense += amount
    const row = byCategory.get(category) || { income: 0, expense: 0 }
    row[isIncome ? 'income' : 'expense'] += amount
    byCategory.set(category, row)
    sheet.addRow({
      date: vnDay(entry.date),
      type: isIncome ? 'Thu' : 'Chi',
      category: safeText(category),
      content: safeText(entry.content),
      counterparty: safeText(entry.counterparty),
      note: safeText(entry.note),
      debt: entry.isDebt ? 'Có' : '',
      income: isIncome ? amount : null,
      expense: isIncome ? null : amount,
    })
  }

  const total = (name, value) => {
    const row = sheet.addRow({ content: name })
    row.getCell('income').value = value
    row.font = { bold: true }
    return row
  }
  sheet.addRow({})
  const totalRow = sheet.addRow({ content: `Tổng ${label}`.trim(), income, expense })
  totalRow.font = { bold: true }
  total('Chênh lệch (thu - chi)', income - expense)

  const summary = workbook.addWorksheet('Theo danh mục')
  summary.columns = [
    { header: 'Danh mục', key: 'category', width: 20 },
    { header: 'Thu', key: 'income', width: 16, style: { numFmt: MONEY_FMT } },
    { header: 'Chi', key: 'expense', width: 16, style: { numFmt: MONEY_FMT } },
  ]
  summary.getRow(1).font = { bold: true }
  for (const [category, row] of [...byCategory].sort((a, b) => b[1].income + b[1].expense - (a[1].income + a[1].expense))) {
    summary.addRow({ category: safeText(category), ...row })
  }
  summary.addRow({ category: 'Tổng', income, expense }).font = { bold: true }

  return { workbook, totals: { income, expense, balance: income - expense } }
}

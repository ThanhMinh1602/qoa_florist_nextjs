// CSV báo cáo (thuần, chạy ở client). Nhiều khối cách nhau 1 dòng trống; Excel cần BOM để đọc tiếng Việt.
const cell = (value) => {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
const line = (cells) => cells.map(cell).join(',')

/** Gộp byCategory của mọi tháng thành 1 bảng thu/chi theo hạng mục, hạng mục lớn nhất trước. */
export function sumCashByCategory(months = []) {
  const map = new Map()
  for (const month of months) {
    for (const row of month.cash?.byCategory || []) {
      const prev = map.get(row.category) || { category: row.category, income: 0, expense: 0 }
      prev.income += row.income
      prev.expense += row.expense
      map.set(row.category, prev)
    }
  }
  return [...map.values()].sort((a, b) => b.income + b.expense - (a.income + a.expense))
}

/** Số thuần (không đơn vị) để Excel tính được. */
export function buildReportCsv(report) {
  const rows = [[`Báo cáo QOA Florist ${report.from} → ${report.to}`], []]
  rows.push(['Theo tháng'])
  rows.push(['Tháng', 'Số đơn', 'Doanh thu', 'Giá vốn', 'Lãi gộp', 'Ship thu khách', 'Ship thực tế', 'Chênh ship', 'Thu sổ quỹ', 'Chi sổ quỹ', 'Thu - chi'])
  for (const m of report.months) {
    rows.push([m.month, m.orderCount, m.revenue, m.cost, m.grossProfit, m.shippingCollected, m.shippingActual, m.shippingDiff, m.cash.income, m.cash.expense, m.cash.net])
  }
  const t = report.totals
  rows.push(['Tổng', t.orderCount, t.revenue, t.cost, t.grossProfit, t.shippingCollected, t.shippingActual, t.shippingCollected - t.shippingActual, t.cashIncome, t.cashExpense, t.cashIncome - t.cashExpense], [])
  rows.push(['Thu chi theo hạng mục'], ['Hạng mục', 'Thu', 'Chi', 'Ròng'])
  for (const c of sumCashByCategory(report.months)) rows.push([c.category, c.income, c.expense, c.income - c.expense])
  rows.push([], ['Sản phẩm bán chạy'], ['Sản phẩm', 'Số lượng', 'Doanh thu'])
  for (const p of report.topProducts) rows.push([p.productName, p.quantity, p.revenue])
  rows.push([], ['Khách mua nhiều'], ['Khách', 'SĐT', 'Số đơn', 'Doanh thu'])
  for (const c of report.topCustomers) rows.push([c.name, c.phone, c.orderCount, c.revenue])
  return `\uFEFF${rows.map(line).join('\r\n')}`
}

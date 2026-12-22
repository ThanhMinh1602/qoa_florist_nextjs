import { isCancelledOrder, ledgerMoney } from '../../../../lib/ledger'
import { LEDGER_HEADERS, fmtDay, orderItems, shipTimeText } from './format'

const BORDER = Object.fromEntries(['top', 'left', 'bottom', 'right'].map((k) => [k, { style: 'thin', color: { argb: 'FFD6D3D1' } }]))
const MONEY_FMT = '#,##0;[Red]-#,##0'
// Cột theo dòng sản phẩm (không merge): Sản phẩm, SL, Màu (index 7..9)
const ITEM_COLS = new Set([7, 8, 9])
const MONEY_COLS = new Set([10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21])

/** Xuất sổ tháng ra .xlsx cùng bố cục cột như màn hình; đơn nhiều SP gộp ô; hàng tổng cuối. */
export async function exportLedgerExcel(orders, totals, month) {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(`Tháng ${month}`)
  sheet.columns = LEDGER_HEADERS.map((header, i) => ({
    header,
    width: i === 6 ? 40 : i === 13 ? 28 : MONEY_COLS.has(i) ? 16 : i === 7 || i === 4 || i === 22 ? 22 : 13,
  }))
  const head = sheet.getRow(1)
  head.height = 34
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4A3020' } }
    cell.border = BORDER
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  })

  let rowNo = 2
  orders.forEach((order, index) => {
    const m = ledgerMoney(order)
    const items = orderItems(order)
    const cancelled = isCancelledOrder(order)
    const orderValues = [
      index + 1, fmtDay(order.orderDate, true), fmtDay(order.deliveryDate, true), shipTimeText(order, true),
      order.customerName + (cancelled ? ' (đã huỷ)' : ''), order.customerPhone, order.deliveryAddress,
      null, null, null,
      m.productsTotal, m.addOnAmount, m.orderTotal, order.note || '',
      m.deposit, m.shippingFee, m.actualShippingFee, m.shipDiff, m.incidentalAmount, m.netDeposit, m.codAmount, m.appReceive,
      order.shippingTrackingCode || '', order.shippingStatus || '', order.monthEndChecked ? 'Đã check' : '',
    ]
    const start = rowNo
    items.forEach((item, i) => {
      const row = sheet.getRow(rowNo)
      orderValues.forEach((value, c) => {
        const cell = row.getCell(c + 1)
        const v = ITEM_COLS.has(c) ? [item.name, item.qty, item.color][c - 7] : i === 0 ? value : null
        if (v !== null && v !== '') cell.value = v
        if (MONEY_COLS.has(c)) cell.numFmt = MONEY_FMT
        if (c === 5 || c === 22) cell.numFmt = '@'
        cell.border = BORDER
        cell.alignment = { vertical: 'middle', wrapText: true, horizontal: MONEY_COLS.has(c) ? 'right' : c === 0 || c === 8 ? 'center' : 'left' }
        if (cancelled) cell.font = { color: { argb: 'FF9CA3AF' } }
      })
      rowNo += 1
    })
    if (items.length > 1) {
      for (let c = 0; c < LEDGER_HEADERS.length; c += 1) if (!ITEM_COLS.has(c)) sheet.mergeCells(start, c + 1, rowNo - 1, c + 1)
    }
  })

  const foot = sheet.getRow(rowNo)
  foot.getCell(1).value = `Tổng ${totals.count} đơn`
  const sums = { 10: totals.productsTotal, 11: totals.addOnAmount, 12: totals.orderTotal, 14: totals.deposit, 15: totals.shippingFee, 16: totals.actualShippingFee, 17: totals.shipDiff, 18: totals.incidentalAmount, 19: totals.netDeposit, 20: totals.cod, 21: totals.appReceive }
  for (let c = 0; c < LEDGER_HEADERS.length; c += 1) {
    const cell = foot.getCell(c + 1)
    if (sums[c] !== undefined) {
      cell.value = sums[c]
      cell.numFmt = MONEY_FMT
    }
    cell.font = { bold: true }
    cell.border = BORDER
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1ECE8' } }
  }
  sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }]

  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `so-don-${month}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

import assert from 'node:assert/strict'
import test from 'node:test'
import ExcelJS from 'exceljs'
import { buildCashbookWorkbook } from '../src/lib/cashbook-export.js'

test('xuất sổ quỹ: cột Danh mục, tổng thu/chi, sheet theo danh mục, chặn formula', async () => {
  const { workbook, totals } = buildCashbookWorkbook(
    [
      { type: 'income', date: '2026-12-01T03:00:00Z', amount: 500000, content: 'Thu đơn A', category: 'Tiền hàng' },
      { type: 'expense', date: '2026-12-02T03:00:00Z', amount: 120000, content: '=HYPERLINK("x")', category: 'Nhập hàng' },
      { type: 'expense', date: '2026-12-03T03:00:00Z', amount: 30000, content: 'Ship' },
    ],
    '2026-12',
  )
  assert.deepEqual(totals, { income: 500000, expense: 150000, balance: 350000 })
  const read = new ExcelJS.Workbook()
  await read.xlsx.load(await workbook.xlsx.writeBuffer())
  const sheet = read.getWorksheet('Sổ quỹ')
  assert.equal(sheet.getRow(1).getCell(3).value, 'Danh mục')
  assert.equal(sheet.getRow(2).getCell(3).value, 'Tiền hàng')
  assert.equal(sheet.getRow(3).getCell(4).value, `'=HYPERLINK("x")`)
  assert.equal(sheet.getRow(4).getCell(3).value, 'Khác')
  const totalRow = sheet.getRow(6)
  assert.equal(totalRow.getCell(8).value, 500000)
  assert.equal(totalRow.getCell(9).value, 150000)
  const summary = read.getWorksheet('Theo danh mục')
  assert.equal(summary.rowCount, 5) // header + 3 danh mục + tổng
})

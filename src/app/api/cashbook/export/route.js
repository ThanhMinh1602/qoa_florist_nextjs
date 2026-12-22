import { buildCashbookWorkbook } from '../../../../lib/cashbook-export.js'
import { parseMonth, monthRange } from '../../../../lib/ledger.js'
import { requireAdmin } from '../../../../lib/vtp/adminRoute.js'
import { CashEntry } from '../../../../legacy-api/models/CashEntry.js'

export const runtime = 'nodejs'

/** GET /api/cashbook/export?month=YYYY-MM → sổ quỹ tháng dạng .xlsx (có cột Danh mục + tổng). */
export async function GET(request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const month = new URL(request.url).searchParams.get('month') || ''
  const range = parseMonth(month) && monthRange(month)
  if (!range) {
    return Response.json({ success: false, message: 'Tháng không hợp lệ (định dạng YYYY-MM).' }, { status: 400 })
  }
  const entries = await CashEntry.find({ date: { $gte: range.start, $lt: range.end } }).sort({ date: 1, createdAt: 1 }).lean()
  const { workbook } = buildCashbookWorkbook(entries, month)
  const buffer = await workbook.xlsx.writeBuffer()
  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="so-quy-${month}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  })
}

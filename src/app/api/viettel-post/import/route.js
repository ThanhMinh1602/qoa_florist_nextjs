import { connectDB } from '../../../../lib/db/mongoose.js'
import { verifyTokenCurrent } from '../../../../legacy-api/services/authService.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../../../../legacy-api/models/CustomerRequest.js'
import { VtpEvent } from '../../../../legacy-api/models/VtpEvent.js'
import { applyVtpEvent } from '../../../../lib/vtp/processEvent.js'
import { previewImportRows } from '../../../../lib/vtp/importRows.js'
import { parseVtpDate } from '../../../../lib/vtp/status.js'

export const runtime = 'nodejs'

const MAX_ROWS = 5000

/**
 * POST { rows: dòng chuẩn hóa từ file Xuất Excel của VTP, apply?: boolean }
 * apply=false: xem trước thay đổi. apply=true: ghi thành event VTP rồi áp như webhook (idempotent).
 */
export async function POST(request) {
  const auth = request.headers.get('authorization') || ''
  try {
    if (!auth.startsWith('Bearer ')) throw new Error('missing')
    await connectDB()
    await verifyTokenCurrent(auth.slice(7))
  } catch {
    return Response.json({ success: false, message: 'Cần đăng nhập quản trị QOA.' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const rows = Array.isArray(body?.rows) ? body.rows.slice(0, MAX_ROWS) : []
  if (!rows.length) return Response.json({ success: false, message: 'File không có vận đơn nào.' }, { status: 400 })

  const codes = [...new Set(rows.map((r) => String(r.orderNumber || '').trim()).filter(Boolean))]
  const orders = await CustomerRequest.find({ shippingTrackingCode: { $in: codes }, ...ACTIVE_ORDER_FILTER })
    .select('id invoiceCode customerName shippingTrackingCode shippingStatus actualShippingFee codAmount')
    .lean()
  const byTracking = new Map(orders.map((o) => [o.shippingTrackingCode, o]))
  const preview = previewImportRows(rows, byTracking)

  if (!body.apply) return Response.json({ success: true, data: { preview } })

  let applied = 0
  let duplicates = 0
  for (const [index, item] of preview.entries()) {
    if (!item.matched || item.statusCode == null) continue
    const row = rows[index]
    const statusDate = parseVtpDate(row.statusDate) || new Date()
    let event
    try {
      event = await VtpEvent.create({
        orderNumber: item.orderNumber,
        statusCode: item.statusCode,
        statusDate,
        statusName: String(row.statusName || ''),
        note: String(row.reason || ''),
        moneyCollection: Number(row.codCollected) || 0,
        totalFee: Number(row.totalFee) || 0,
        raw: { source: 'excel', codReconcile: String(row.codReconcile || '') },
      })
    } catch (error) {
      if (error?.code === 11000) { duplicates += 1; continue } // đã nhập file này trước đó
      throw error
    }
    const result = await applyVtpEvent(event)
    if (result.applied) applied += 1
  }
  return Response.json({ success: true, data: { preview, applied, duplicates } })
}

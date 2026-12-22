import { timingSafeEqual } from 'node:crypto'
import { connectDB } from '../../../../lib/db/mongoose.js'
import { verifyTokenCurrent } from '../../../../legacy-api/services/authService.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../../../../legacy-api/models/CustomerRequest.js'
import { VtpEvent } from '../../../../legacy-api/models/VtpEvent.js'
import { applyVtpEvent } from '../../../../lib/vtp/processEvent.js'
import { previewImportRows } from '../../../../lib/vtp/importRows.js'
import { parseVtpDate } from '../../../../lib/vtp/status.js'

export const runtime = 'nodejs'

const MAX_ROWS = 5000

/** Extension «QOA VTP Sync» gửi header x-qoa-extension-key = QOA_EXTENSION_KEY (không dùng mật khẩu admin). */
function extensionKeyMatches(given) {
  const expected = process.env.QOA_EXTENSION_KEY
  if (!expected || !given) return false
  const a = Buffer.from(expected)
  const b = Buffer.from(String(given))
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * POST { rows: dòng chuẩn hóa (file Xuất Excel hoặc extension), apply?: boolean }
 * apply=false: xem trước thay đổi. apply=true: ghi thành event VTP rồi áp như webhook (idempotent).
 */
export async function POST(request) {
  const auth = request.headers.get('authorization') || ''
  const fromExtension = extensionKeyMatches(request.headers.get('x-qoa-extension-key'))
  try {
    await connectDB()
    if (!fromExtension) {
      if (!auth.startsWith('Bearer ')) throw new Error('missing')
      await verifyTokenCurrent(auth.slice(7))
    }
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
  let failed = 0
  for (const [index, item] of preview.entries()) {
    if (!item.matched || item.statusCode == null) continue
    const row = rows[index]
    const statusDate = parseVtpDate(row.statusDate)
    try {
      // Không có ngày chuyển trạng thái (extension): cùng mã trạng thái coi là một event.
      let event = await VtpEvent.findOne(
        statusDate
          ? { orderNumber: item.orderNumber, statusCode: item.statusCode, statusDate }
          : { orderNumber: item.orderNumber, statusCode: item.statusCode },
      )
      // Event đã xử lý xong (có orderId) -> bỏ qua; event lưu nhưng xử lý lỗi lần trước -> xử lý lại.
      if (event?.orderId) { duplicates += 1; continue }
      event ??= await VtpEvent.create({
        orderNumber: item.orderNumber,
        statusCode: item.statusCode,
        statusDate: statusDate || new Date(),
        statusName: String(row.statusName || ''),
        note: String(row.reason || ''),
        moneyCollection: Number(row.codCollected) || 0,
        totalFee: Number(row.totalFee) || 0,
        raw: { source: fromExtension ? 'extension' : 'excel', codReconcile: String(row.codReconcile || '') },
      })
      const result = await applyVtpEvent(event)
      if (result.applied) applied += 1
    } catch (error) {
      if (error?.code === 11000) { duplicates += 1; continue } // hai lần gửi đồng thời
      failed += 1 // một đơn lỗi không chặn cả lô
      console.error('[vtp import]', item.orderNumber, error?.message)
    }
  }
  // Extension chỉ cần số liệu tóm tắt, không trả lại tên khách.
  if (fromExtension) {
    return Response.json({ success: true, data: { received: rows.length, matched: preview.filter((p) => p.matched).length, applied, duplicates, failed, codMismatch: preview.filter((p) => p.codMismatch).length } })
  }
  return Response.json({ success: true, data: { preview, applied, duplicates, failed } })
}

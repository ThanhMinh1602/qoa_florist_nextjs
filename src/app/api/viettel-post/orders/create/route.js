import { createOrders } from '../../../../../lib/vtp/booking.js'
import { parseIds, requireAdmin } from '../../../../../lib/vtp/adminRoute.js'

export const runtime = 'nodejs'

/** { orderIds, mode: 'confirm'|'draft', senderId?, validateOnly? } — validateOnly chỉ đọc VTP (báo giá); mode 'draft' chỉ lưu web, 'confirm' tạo đơn thật. */
export async function POST(request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  const orderIds = parseIds(body)
  if (!orderIds) return Response.json({ success: false, message: 'Chọn 1–50 đơn.' }, { status: 400 })
  const mode = body.mode === 'draft' ? 'draft' : 'confirm'
  const data = await createOrders({ orderIds, mode, senderId: body.senderId, validateOnly: body.validateOnly === true })
  return Response.json({ success: true, data })
}

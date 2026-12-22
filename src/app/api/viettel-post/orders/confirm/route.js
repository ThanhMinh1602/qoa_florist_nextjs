import { confirmOrders } from '../../../../../lib/vtp/booking.js'
import { parseIds, requireAdmin } from '../../../../../lib/vtp/adminRoute.js'

export const runtime = 'nodejs'

export async function POST(request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  const orderIds = parseIds(body)
  if (!orderIds) return Response.json({ success: false, message: 'Chọn 1–50 đơn.' }, { status: 400 })
  return Response.json({ success: true, data: await confirmOrders({ orderIds, note: body.note }) })
}

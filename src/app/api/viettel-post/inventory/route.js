import { requireAdmin } from '../../../../lib/vtp/adminRoute.js'
import { vtpListInventory } from '../../../../lib/vtp/orders.js'

export const runtime = 'nodejs'

/** Kho gửi của tài khoản VTP (đọc). Có SĐT vì cần cho SENDER_PHONE; chỉ admin. */
export async function GET(request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  try {
    return Response.json({ success: true, data: await vtpListInventory() })
  } catch (err) {
    return Response.json({ success: false, message: err?.message || 'Không tải được kho từ VTP.' }, { status: 502 })
  }
}

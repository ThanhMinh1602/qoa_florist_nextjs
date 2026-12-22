import 'server-only'
import { connectDB } from '../db/mongoose.js'
import { verifyTokenCurrent } from '../../legacy-api/services/authService.js'

/** Trả Response 401 nếu chưa đăng nhập admin, ngược lại null. */
export async function requireAdmin(request) {
  try {
    await connectDB()
    const auth = request.headers.get('authorization') || ''
    if (!auth.startsWith('Bearer ')) throw new Error('missing')
    await verifyTokenCurrent(auth.slice(7))
    return null
  } catch {
    return Response.json({ success: false, message: 'Cần đăng nhập quản trị QOA.' }, { status: 401 })
  }
}

export const MAX_ORDERS = 50
export function parseIds(body) {
  const ids = Array.isArray(body?.orderIds) ? [...new Set(body.orderIds.map(String))] : []
  return ids.length && ids.length <= MAX_ORDERS ? ids : null
}

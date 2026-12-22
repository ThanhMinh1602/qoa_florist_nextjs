import 'server-only'
import { verifyTokenCurrent } from '../legacy-api/services/authService'
import { User } from '../legacy-api/models/User'
import { connectDB } from './db/mongoose'

/** Trả Response lỗi nếu chưa đăng nhập admin; null nếu hợp lệ. Đã connectDB. */
export async function ledgerAuthError(request) {
  const header = request.headers.get('authorization') || ''
  if (!header.startsWith('Bearer ')) {
    return Response.json({ success: false, message: 'Vui lòng đăng nhập.' }, { status: 401 })
  }
  await connectDB()
  let payload
  try {
    payload = await verifyTokenCurrent(header.slice(7))
  } catch {
    return Response.json({ success: false, message: 'Phiên đăng nhập đã hết hạn.' }, { status: 401 })
  }
  const user = await User.findById(payload.sub).select('username').lean()
  if (!user || user.username !== payload.username) {
    return Response.json({ success: false, message: 'Tài khoản không còn hợp lệ.' }, { status: 401 })
  }
  return null
}

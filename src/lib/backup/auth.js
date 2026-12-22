import { verifyToken } from '../../legacy-api/services/authService'
import { User } from '../../legacy-api/models/User'
import { sourceDatabase } from './connections'

export async function backupAuthorizationError(request) {
  const authorization = request.headers.get('authorization') || ''
  if (!authorization.startsWith('Bearer ')) {
    return Response.json({ success: false, message: 'Vui lòng đăng nhập.' }, { status: 401 })
  }
  let payload
  try {
    payload = verifyToken(authorization.slice(7))
  } catch {
    return Response.json({ success: false, message: 'Phiên đăng nhập đã hết hạn.' }, { status: 401 })
  }
  await sourceDatabase()
  const user = await User.findById(payload.sub).select('username tokenVersion').lean()
  if (!user || user.username !== payload.username || (user.tokenVersion || 0) !== (payload.tv || 0)) {
    return Response.json({ success: false, message: 'Tài khoản không còn hợp lệ.' }, { status: 401 })
  }
  return null
}

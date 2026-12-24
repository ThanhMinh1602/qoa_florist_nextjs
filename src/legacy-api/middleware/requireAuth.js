import { can } from '../../lib/permissions.js'
import { verifyTokenCurrent } from '../services/authService.js'

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization

  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập.' })
  }

  const token = header.slice(7)

  try {
    const payload = await verifyTokenCurrent(token)
    req.user = payload
    next()
  } catch {
    return res.status(401).json({ success: false, message: 'Phiên đăng nhập đã hết hạn.' })
  }
}

/** Có Bearer token hợp lệ không (không chặn request) — dùng cho route public có nhánh admin. */
export async function getOptionalUser(req) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  try {
    return await verifyTokenCurrent(header.slice(7))
  } catch {
    return null
  }
}

/** Cổng quyền thuần (không I/O): req.user.role đã được requireAuth điền từ DB. */
export function permissionGate(permission, req, res, next) {
  if (can(req.user?.role, permission)) return next()
  return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này.' })
}

/** requireAuth + kiểm tra quyền. Dùng thay requireAuth cho route nhạy cảm. */
export function requirePermission(permission) {
  return (req, res, next) => requireAuth(req, res, () => permissionGate(permission, req, res, next))
}

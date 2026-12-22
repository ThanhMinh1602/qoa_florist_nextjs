import { verifyToken } from '../services/authService.js'

export function requireAuth(req, res, next) {
  const header = req.headers.authorization

  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập.' })
  }

  const token = header.slice(7)

  try {
    const payload = verifyToken(token)
    req.user = payload
    next()
  } catch {
    return res.status(401).json({ success: false, message: 'Phiên đăng nhập đã hết hạn.' })
  }
}

/** Có Bearer token hợp lệ không (không chặn request) — dùng cho route public có nhánh admin. */
export function getOptionalUser(req) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  try {
    return verifyToken(header.slice(7))
  } catch {
    return null
  }
}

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

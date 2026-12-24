import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { normalizeRole } from '../../lib/permissions.js'
import { User } from '../models/User.js'
import { logger } from '../utils/logger.js'

/** Production bắt buộc có JWT_SECRET; dev mới dùng secret mặc định. */
export function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Thiếu JWT_SECRET trong môi trường production.')
  }
  return 'qoa-florist-dev-secret'
}
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), username: user.username, role: normalizeRole(user.role), tv: user.tokenVersion || 0 }, getJwtSecret(), {
    expiresIn: JWT_EXPIRES_IN,
  })
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret())
}

/**
 * Token còn hiệu lực, chưa bị thu hồi (tokenVersion) và tài khoản chưa bị khóa. Ném lỗi nếu không.
 * Role lấy từ DB (không tin role trong JWT) → đổi vai trò có hiệu lực ngay.
 */
export async function verifyTokenCurrent(token) {
  const payload = verifyToken(token)
  const user = await User.findById(payload.sub).select('tokenVersion role active').lean()
  if (!user || user.active === false || (user.tokenVersion || 0) !== (payload.tv || 0)) throw new Error('Token đã bị thu hồi.')
  return { ...payload, role: normalizeRole(user.role) }
}

export async function findUserByUsername(username) {
  return User.findOne({ username: username.trim().toLowerCase() })
}

export async function validatePassword(user, password) {
  return bcrypt.compare(password, user.passwordHash)
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10)
}

export async function seedDefaultAdmin() {
  const count = await User.countDocuments()

  if (count > 0) return

  const defaultUsername = process.env.ADMIN_DEFAULT_USERNAME || 'admin'
  const defaultPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'admin'

  if (process.env.NODE_ENV === 'production' && (!process.env.ADMIN_DEFAULT_PASSWORD || defaultPassword === 'admin')) {
    logger.warn('Production: bỏ qua seed admin mặc định — đặt ADMIN_DEFAULT_PASSWORD (khác "admin") để tạo admin đầu tiên.')
    return
  }

  await User.create({
    username: defaultUsername.toLowerCase(),
    passwordHash: await hashPassword(defaultPassword),
  })

  logger.info({ username: defaultUsername }, 'Default admin created')
}

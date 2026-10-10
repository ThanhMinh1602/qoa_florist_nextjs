import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { User } from '../models/User.js'
import { logger } from '../utils/logger.js'

const JWT_SECRET = process.env.JWT_SECRET || 'qoa-florist-dev-secret'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), username: user.username }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  })
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET)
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

  await User.create({
    username: defaultUsername.toLowerCase(),
    passwordHash: await hashPassword(defaultPassword),
  })

  logger.info({ username: defaultUsername }, 'Default admin created')
}

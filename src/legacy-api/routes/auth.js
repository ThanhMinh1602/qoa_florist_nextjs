import { Router } from 'express'
import { User } from '../models/User.js'
import { requireAuth } from '../middleware/requireAuth.js'
import {
  findUserByUsername,
  hashPassword,
  signToken,
  validatePassword,
} from '../services/authService.js'

import { clearLoginFailures, loginKey, loginRetryAfter, recordLoginFailure } from '../utils/loginRateLimit.js'

const router = Router()

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body

    if (!username?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập tên đăng nhập và mật khẩu.',
      })
    }

    const key = loginKey(req, username)
    const retryAfter = loginRetryAfter(key)
    if (retryAfter) {
      res.set('Retry-After', String(retryAfter))
      return res.status(429).json({
        success: false,
        message: `Đăng nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(retryAfter / 60)} phút.`,
      })
    }

    const user = await findUserByUsername(username)

    if (!user || !(await validatePassword(user, password))) {
      recordLoginFailure(key)
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không đúng.',
      })
    }

    clearLoginFailures(key)
    const token = signToken(user)

    res.json({
      success: true,
      data: {
        token,
        username: user.username,
      },
    })
  } catch (error) {
    next(error)
  }
})

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub).lean()

    if (!user) {
      return res.status(401).json({ success: false, message: 'Tài khoản không tồn tại.' })
    }

    res.json({
      success: true,
      data: {
        username: user.username,
      },
    })
  } catch (error) {
    next(error)
  }
})

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ các trường mật khẩu.',
      })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải có ít nhất 6 ký tự.',
      })
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới và xác nhận không khớp.',
      })
    }

    const user = await User.findById(req.user.sub)

    if (!user) {
      return res.status(401).json({ success: false, message: 'Tài khoản không tồn tại.' })
    }

    if (!(await validatePassword(user, currentPassword))) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu hiện tại không đúng.',
      })
    }

    user.passwordHash = await hashPassword(newPassword)
    user.tokenVersion = (user.tokenVersion || 0) + 1 // vô hiệu hóa mọi token cũ
    await user.save()

    res.json({
      success: true,
      message: 'Đổi mật khẩu thành công.',
      data: { token: signToken(user) }, // phiên hiện tại tiếp tục dùng token mới
    })
  } catch (error) {
    next(error)
  }
})

export default router

import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { Notification } from '../models/Notification.js'

const router = Router()

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 50)
    const notifications = await Notification.find().sort({ createdAt: -1 }).limit(limit).lean()
    res.json({ success: true, data: notifications })
  } catch (error) {
    next(error)
  }
})

router.get('/unread-count', requireAuth, async (req, res, next) => {
  try {
    const count = await Notification.countDocuments({ read: false })
    res.json({ success: true, data: { count } })
  } catch (error) {
    next(error)
  }
})

router.patch('/read-all', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateMany({ read: false }, { read: true })
    res.json({ success: true, message: 'Đã đánh dấu tất cả là đã đọc.' })
  } catch (error) {
    next(error)
  }
})

router.patch('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { id: req.params.id },
      { read: true },
      { new: true },
    ).lean()

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông báo.' })
    }

    res.json({ success: true, data: notification })
  } catch (error) {
    next(error)
  }
})

export default router

import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { ACTIVE_NOTIFICATION_FILTER, Notification } from '../models/Notification.js'
import { maybeRunAlertSweep } from '../services/alertSweep.js'

const router = Router()

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 50)
    const notifications = await Notification.find(ACTIVE_NOTIFICATION_FILTER).sort({ createdAt: -1 }).limit(limit).lean()
    res.json({ success: true, data: notifications })
  } catch (error) {
    next(error)
  }
})

router.get('/unread-count', requireAuth, async (req, res, next) => {
  try {
    // Polling 30s của admin kéo theo quét cảnh báo (tối đa 10 phút/lần), không cần cron.
    await maybeRunAlertSweep()
    const count = await Notification.countDocuments({ read: false, ...ACTIVE_NOTIFICATION_FILTER })
    res.json({ success: true, data: { count } })
  } catch (error) {
    next(error)
  }
})

router.patch('/read-all', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateMany({ read: false, ...ACTIVE_NOTIFICATION_FILTER }, { read: true })
    res.json({ success: true, message: 'Đã đánh dấu tất cả là đã đọc.' })
  } catch (error) {
    next(error)
  }
})

/** Dọn thông báo đã đọc cũ hơn 30 ngày. */
router.delete('/read', requireAuth, async (req, res, next) => {
  try {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const result = await Notification.deleteMany({ read: true, createdAt: { $lt: cutoff } })
    res.json({ success: true, message: `Đã dọn ${result.deletedCount || 0} thông báo cũ.`, data: { deletedCount: result.deletedCount || 0 } })
  } catch (error) {
    next(error)
  }
})

router.patch('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { id: req.params.id, ...ACTIVE_NOTIFICATION_FILTER },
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

import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { requireAuth } from '../middleware/requireAuth.js'
import { getJwtSecret } from '../services/authService.js'
import {
  buildAuthUrl,
  disconnectGoogle,
  getFrontendRedirectBase,
  getIntegrationDoc,
  handleOAuthCallback,
  isGoogleCalendarConfigured,
  serializeIntegrationStatus,
  backfillOpenOrdersToCalendar,
  syncCalendarShares,
  updateCalendarSettings,
} from '../services/googleCalendarService.js'

const router = Router()

function signOAuthState(userId) {
  return jwt.sign(
    { purpose: 'google_calendar_connect', sub: userId },
    getJwtSecret(),
    { expiresIn: '10m' },
  )
}

function verifyOAuthState(state) {
  const payload = jwt.verify(state, getJwtSecret())
  if (payload.purpose !== 'google_calendar_connect' || !payload.sub) {
    throw new Error('Invalid OAuth state')
  }
  return payload
}

router.get('/status', requireAuth, async (_req, res, next) => {
  try {
    const doc = await getIntegrationDoc()
    res.json({
      success: true,
      data: serializeIntegrationStatus(doc),
    })
  } catch (error) {
    next(error)
  }
})

router.get('/connect', requireAuth, async (req, res, next) => {
  try {
    if (!isGoogleCalendarConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          'Chưa cấu hình GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / API_PUBLIC_URL trên server.',
      })
    }

    const state = signOAuthState(req.user.sub)
    const authUrl = buildAuthUrl(state)
    res.json({ success: true, data: { authUrl } })
  } catch (error) {
    next(error)
  }
})

router.get('/callback', async (req, res) => {
  const frontend = getFrontendRedirectBase()
  const settingsPath = `${frontend}/admin/settings`

  try {
    const { code, state, error } = req.query
    if (error) {
      return res.redirect(
        `${settingsPath}?google=error&message=${encodeURIComponent(String(error))}`,
      )
    }
    if (!code || !state) {
      return res.redirect(
        `${settingsPath}?google=error&message=${encodeURIComponent('Thiếu mã xác thực Google.')}`,
      )
    }

    verifyOAuthState(String(state))
    await handleOAuthCallback(String(code))
    return res.redirect(`${settingsPath}?google=connected`)
  } catch (error) {
    return res.redirect(
      `${settingsPath}?google=error&message=${encodeURIComponent(error.message || 'Kết nối thất bại.')}`,
    )
  }
})

router.post('/disconnect', requireAuth, async (_req, res, next) => {
  try {
    const data = await disconnectGoogle()
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
})

router.put('/settings', requireAuth, async (req, res, next) => {
  try {
    const data = await updateCalendarSettings({
      calendarId: req.body?.calendarId,
      notifyEmails: req.body?.notifyEmails,
      notifyTimes: req.body?.notifyTimes,
      enabled: req.body?.enabled,
      syncShares: req.body?.syncShares !== false,
    })
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
})

router.post('/sync-shares', requireAuth, async (_req, res, next) => {
  try {
    const doc = await getIntegrationDoc()
    if (!doc.refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Hãy Connect Google trước khi share lịch.',
      })
    }
    if (!doc.calendarId) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu Calendar ID.',
      })
    }
    const shareResult = await syncCalendarShares()
    res.json({
      success: true,
      data: {
        ...serializeIntegrationStatus(doc),
        shareResult,
      },
    })
  } catch (error) {
    next(error)
  }
})


router.post('/sync-orders', requireAuth, async (req, res, next) => {
  try {
    const doc = await getIntegrationDoc()
    if (!doc.refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Hãy Connect Google trước khi đồng bộ đơn.',
      })
    }
    if (!doc.calendarId) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu Calendar ID.',
      })
    }
    if (!doc.enabled) {
      return res.status(400).json({
        success: false,
        message: 'Hãy bật đồng bộ đơn hàng → Calendar trước.',
      })
    }

    const result = await backfillOpenOrdersToCalendar({
      daysAhead: req.body?.daysAhead,
      onlyMissing: req.body?.onlyMissing !== false,
      limit: req.body?.limit,
    })

    res.json({
      success: true,
      data: {
        ...serializeIntegrationStatus(doc),
        syncOrdersResult: result,
      },
    })
  } catch (error) {
    next(error)
  }
})

export default router

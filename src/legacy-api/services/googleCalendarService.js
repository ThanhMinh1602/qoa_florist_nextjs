import { google } from 'googleapis'
import { GoogleCalendarIntegration } from '../models/GoogleCalendarIntegration.js'
import { ACTIVE_ORDER_FILTER, CustomerRequest } from '../models/CustomerRequest.js'
import { parseFlexibleDate } from '../utils/normalizeOrder.js'
import { logger } from '../utils/logger.js'

const TIMEZONE = 'Asia/Ho_Chi_Minh'
const MAX_NOTIFY_EMAILS = 3
const MAX_NOTIFY_TIMES = 10
const DEFAULT_NOTIFY_TIMES = ['08:00', '13:00', '17:00']
const SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/userinfo.email',
]

function getEnvConfig() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim()
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim()
  const apiPublicUrl = String(process.env.API_PUBLIC_URL || '').replace(/\/$/, '')
  const frontendUrl = String(process.env.FRONTEND_URL || 'http://localhost:5173').replace(
    /\/$/,
    '',
  )
  const redirectUri =
    String(process.env.GOOGLE_REDIRECT_URI || '').trim() ||
    (apiPublicUrl ? `${apiPublicUrl}/api/google-calendar/callback` : '')

  return { clientId, clientSecret, redirectUri, frontendUrl, apiPublicUrl }
}

export function isGoogleCalendarConfigured() {
  const { clientId, clientSecret, redirectUri } = getEnvConfig()
  return Boolean(clientId && clientSecret && redirectUri)
}

export function getFrontendRedirectBase() {
  return getEnvConfig().frontendUrl
}

function createOAuthClient() {
  const { clientId, clientSecret, redirectUri } = getEnvConfig()
  if (!clientId || !clientSecret || !redirectUri) {
    throw Object.assign(new Error('Chưa cấu hình Google Calendar (CLIENT_ID/SECRET/REDIRECT).'), {
      status: 503,
    })
  }
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri)
}

export function normalizeNotifyEmails(emails) {
  const list = Array.isArray(emails) ? emails : String(emails || '').split(/[\n,;]+/)
  const cleaned = [
    ...new Set(
      list
        .map((email) => String(email || '').trim().toLowerCase())
        .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),
    ),
  ]
  return cleaned.slice(0, MAX_NOTIFY_EMAILS)
}

/** Chuẩn hóa khung giờ HH:mm, tối đa 10, mặc định 08:00 / 13:00 / 17:00 */
export function normalizeNotifyTimes(times) {
  const list = Array.isArray(times) ? times : String(times || '').split(/[\n,;]+/)
  const cleaned = [
    ...new Set(
      list
        .map((item) => String(item || '').trim())
        .map((item) => {
          const match = item.match(/^([01]?\d|2[0-3])[:hH]?([0-5]\d)?$/)
          if (!match) return ''
          const hours = Number(match[1])
          const minutes = match[2] != null && match[2] !== '' ? Number(match[2]) : 0
          if (!Number.isFinite(hours) || hours < 0 || hours > 23) return ''
          if (!Number.isFinite(minutes) || minutes < 0 || minutes > 59) return ''
          return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
        })
        .filter(Boolean),
    ),
  ].sort()

  if (cleaned.length === 0) return [...DEFAULT_NOTIFY_TIMES]
  return cleaned.slice(0, MAX_NOTIFY_TIMES)
}

export async function getIntegrationDoc() {
  let doc = await GoogleCalendarIntegration.findOne({ key: 'default' })
  if (!doc) {
    doc = await GoogleCalendarIntegration.create({
      key: 'default',
      notifyTimes: [...DEFAULT_NOTIFY_TIMES],
    })
  }
  if (!Array.isArray(doc.notifyTimes) || doc.notifyTimes.length === 0) {
    doc.notifyTimes = [...DEFAULT_NOTIFY_TIMES]
    await doc.save()
  }
  return doc
}

export function serializeIntegrationStatus(doc) {
  return {
    configured: isGoogleCalendarConfigured(),
    connected: Boolean(doc?.refreshToken),
    enabled: Boolean(doc?.enabled),
    calendarId: doc?.calendarId || '',
    notifyEmails: Array.isArray(doc?.notifyEmails) ? doc.notifyEmails : [],
    notifyTimes: normalizeNotifyTimes(doc?.notifyTimes),
    connectedEmail: doc?.connectedEmail || '',
    connectedAt: doc?.connectedAt ? doc.connectedAt.toISOString() : null,
    maxNotifyEmails: MAX_NOTIFY_EMAILS,
    maxNotifyTimes: MAX_NOTIFY_TIMES,
    defaultNotifyTimes: [...DEFAULT_NOTIFY_TIMES],
  }
}

export function buildAuthUrl(state) {
  const client = createOAuthClient()
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
  })
}

export async function handleOAuthCallback(code) {
  const client = createOAuthClient()
  const { tokens } = await client.getToken(code)
  if (!tokens.access_token && !tokens.refresh_token) {
    throw Object.assign(new Error('Google không trả về token. Thử Disconnect rồi Connect lại.'), {
      status: 400,
    })
  }

  client.setCredentials(tokens)

  let connectedEmail = ''
  try {
    const oauth2 = google.oauth2({ version: 'v2', auth: client })
    const profile = await oauth2.userinfo.get()
    connectedEmail = profile.data?.email || ''
  } catch (error) {
    logger.warn({ err: error }, 'Google userinfo skipped — calendar token vẫn dùng được')
  }

  const doc = await getIntegrationDoc()
  if (tokens.refresh_token) doc.refreshToken = tokens.refresh_token
  if (tokens.access_token) doc.accessToken = tokens.access_token
  if (tokens.expiry_date) doc.tokenExpiryDate = tokens.expiry_date
  // Không có refresh_token lần sau (Google chỉ trả lần consent đầu) thì giữ token cũ
  if (!doc.refreshToken && !tokens.refresh_token) {
    throw Object.assign(
      new Error(
        'Thiếu refresh token. Vào Google Account → Security → Third-party access, gỡ app rồi Connect lại.',
      ),
      { status: 400 },
    )
  }
  doc.connectedEmail = connectedEmail || doc.connectedEmail || ''
  doc.connectedAt = new Date()
  if (!doc.calendarId) doc.calendarId = 'primary'
  await doc.save()

  return serializeIntegrationStatus(doc)
}

export async function disconnectGoogle() {
  const doc = await getIntegrationDoc()
  doc.refreshToken = ''
  doc.accessToken = ''
  doc.tokenExpiryDate = 0
  doc.connectedEmail = ''
  doc.connectedAt = null
  doc.enabled = false
  await doc.save()
  return serializeIntegrationStatus(doc)
}

export async function updateCalendarSettings({
  calendarId,
  notifyEmails,
  notifyTimes,
  enabled,
  syncShares,
}) {
  const doc = await getIntegrationDoc()
  const prevTimes = normalizeNotifyTimes(doc.notifyTimes).join(',')

  if (calendarId !== undefined) {
    doc.calendarId = String(calendarId || '').trim()
  }
  if (notifyEmails !== undefined) {
    doc.notifyEmails = normalizeNotifyEmails(notifyEmails)
  }
  if (notifyTimes !== undefined) {
    doc.notifyTimes = normalizeNotifyTimes(notifyTimes)
  }
  if (enabled !== undefined) {
    doc.enabled = Boolean(enabled)
  }
  await doc.save()

  let shareResult = null
  if (syncShares !== false && doc.refreshToken && doc.calendarId) {
    shareResult = await syncCalendarShares().catch((error) => {
      logger.warn({ err: error }, 'Google Calendar ACL sync failed')
      return { ok: false, message: error.message || 'Không sync được quyền share.' }
    })
  }

  const nextTimes = normalizeNotifyTimes(doc.notifyTimes).join(',')
  let alarmSync = null
  if (doc.enabled && doc.refreshToken && doc.calendarId) {
    // Luôn resync khi lưu settings (đổi giờ / bật sync) để tạo event nhắc trên Calendar
    if (prevTimes !== nextTimes || notifyTimes !== undefined || enabled === true) {
      try {
        alarmSync = await resyncUpcomingDayAlarms()
      } catch (error) {
        logger.warn({ err: error }, 'Resync day alarms after settings save failed')
        alarmSync = { ok: false, message: error.message || 'Không sync được báo thức.' }
      }
    }
  }

  return {
    ...serializeIntegrationStatus(doc),
    shareResult,
    alarmSync,
  }
}

async function getAuthedCalendar() {
  const doc = await getIntegrationDoc()
  if (!doc.refreshToken) {
    throw Object.assign(new Error('Chưa kết nối Google Calendar.'), { status: 400 })
  }

  const client = createOAuthClient()
  client.setCredentials({
    refresh_token: doc.refreshToken,
    access_token: doc.accessToken || undefined,
    expiry_date: doc.tokenExpiryDate || undefined,
  })

  client.on('tokens', async (tokens) => {
    try {
      const current = await getIntegrationDoc()
      if (tokens.refresh_token) current.refreshToken = tokens.refresh_token
      if (tokens.access_token) current.accessToken = tokens.access_token
      if (tokens.expiry_date) current.tokenExpiryDate = tokens.expiry_date
      await current.save()
    } catch (error) {
      logger.warn({ err: error }, 'Failed to persist refreshed Google tokens')
    }
  })

  return {
    doc,
    calendar: google.calendar({ version: 'v3', auth: client }),
  }
}

function formatDateKey(date) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return formatter.format(date)
}

function addDaysToDateKey(dateKey, days) {
  const base = new Date(`${dateKey}T12:00:00+07:00`)
  base.setDate(base.getDate() + days)
  return formatDateKey(base)
}

function extractTimeHm(value) {
  const raw = String(value || '')
  const match = raw.match(/\b([01]?\d|2[0-3])[:hH]([0-5]\d)\b/)
  if (!match) return null
  return {
    hours: Number(match[1]),
    minutes: Number(match[2]),
  }
}

function resolveEventSchedule(order) {
  const shipDate = parseFlexibleDate(order.shipDate) || parseFlexibleDate(order.deliveryDate)
  if (!shipDate) return null

  const dateKey = formatDateKey(shipDate)
  const time = extractTimeHm(order.deliveryTimeSlot)

  if (time) {
    const start = new Date(
      `${dateKey}T${String(time.hours).padStart(2, '0')}:${String(time.minutes).padStart(2, '0')}:00+07:00`,
    )
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000)
    return {
      start: { dateTime: start.toISOString(), timeZone: TIMEZONE },
      end: { dateTime: end.toISOString(), timeZone: TIMEZONE },
    }
  }

  return {
    start: { date: dateKey },
    end: { date: addDaysToDateKey(dateKey, 1) },
  }
}

function buildEventPayload(order, notifyTimes = DEFAULT_NOTIFY_TIMES) {
  const schedule = resolveEventSchedule(order)
  if (!schedule) return null

  const invoice = order.invoiceCode || order.id
  const recipient = order.deliveryRecipientName || order.customerName || 'Khách'
  const items = Array.isArray(order.items)
    ? order.items.map((item) => `${item.productName}×${item.quantity}`).join(', ')
    : ''

  const lines = [
    `Mã đơn: ${invoice}`,
    `Khách: ${order.customerName || ''} (${order.customerPhone || ''})`,
    `Người nhận: ${recipient} (${order.deliveryPhone || ''})`,
    `Địa chỉ: ${order.deliveryAddress || ''}`,
    order.deliveryTimeSlot ? `Khung giờ / ship: ${order.deliveryTimeSlot}` : '',
    items ? `Sản phẩm: ${items}` : '',
    order.note ? `Ghi chú: ${order.note}` : '',
    order.deliveryNote ? `Ghi chú giao: ${order.deliveryNote}` : '',
    `Trạng thái: ${order.status || ''} / Ship: ${order.shippingStatus || ''}`,
  ].filter(Boolean)

  const reminderOverrides = buildOrderReminderOverrides(schedule, notifyTimes)

  return {
    summary: `QOA ${invoice} · ${recipient}`,
    description: lines.join('\n'),
    location: String(order.deliveryAddress || '').trim() || undefined,
    start: schedule.start,
    end: schedule.end,
    reminders: {
      useDefault: false,
      // All-day: không gắn reminder sớm (tránh báo nhầm ngày trước).
      // Nhắc đúng ngày giao = event “Nhắc giao hàng QOA” theo khung giờ Settings.
      overrides: reminderOverrides,
    },
  }
}

/**
 * Reminder gắn trên event đơn.
 * All-day Google tính “phút trước 0h ngày giao” → minutes=12*60 sẽ báo vào ~12h ngày trước.
 * Vì vậy all-day không set reminder; chỉ event có giờ mới map theo khung notifyTimes.
 */
function buildOrderReminderOverrides(schedule, notifyTimes) {
  if (!schedule?.start?.dateTime) {
    return []
  }

  const start = new Date(schedule.start.dateTime)
  const dateKey = formatDateKey(start)
  const overrides = []
  const seen = new Set()

  for (const time of normalizeNotifyTimes(notifyTimes)) {
    const [hh, mm] = time.split(':').map(Number)
    const alarmAt = new Date(
      `${dateKey}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`,
    )
    const minutesBefore = Math.round((start.getTime() - alarmAt.getTime()) / 60000)
    if (minutesBefore < 0 || minutesBefore > 14 * 24 * 60) continue
    if (seen.has(minutesBefore)) continue
    seen.add(minutesBefore)
    overrides.push({ method: 'popup', minutes: minutesBefore })
  }

  return overrides.slice(0, 5)
}

function isOpenDeliveryOrder(order) {
  if (!order) return false
  if (order.deletedAt) return false
  if (order.status === 'cancelled') return false
  if (['delivered', 'returned', 'delivery_failed', 'cancelled'].includes(order.shippingStatus)) return false
  if (order.status === 'done' && order.shippingStatus !== 'redelivery') return false
  return true
}

function alarmMapKey(dateKey, time) {
  return `${dateKey}_${time}`
}

function getAlarmEventIdsObject(doc) {
  if (!doc.alarmEventIds) return {}
  if (doc.alarmEventIds instanceof Map) {
    return Object.fromEntries(doc.alarmEventIds.entries())
  }
  return { ...doc.alarmEventIds }
}

async function listOpenOrdersForDate(dateKey) {
  const dayStart = new Date(`${dateKey}T00:00:00+07:00`)
  const dayEnd = new Date(`${dateKey}T23:59:59.999+07:00`)
  const dmy = dateKey.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
  const dmyDash = dmy.replace(/\//g, '-')

  const candidates = await CustomerRequest.find({
    ...ACTIVE_ORDER_FILTER,
    $or: [
      { shipDate: { $gte: dayStart, $lte: dayEnd } },
      { deliveryDate: dateKey },
      { deliveryDate: dmy },
      { deliveryDate: dmyDash },
      { deliveryDate: new RegExp(`^${dateKey}`) },
    ],
  }).lean()

  return candidates.filter((order) => {
    const key = formatDateKey(
      parseFlexibleDate(order.shipDate) ||
        parseFlexibleDate(order.deliveryDate) ||
        parseFlexibleDate(order.deliveryTimeSlot),
    )
    return key === dateKey && isOpenDeliveryOrder(order)
  })
}

async function deleteAlarmEvent(calendar, calendarId, eventId) {
  if (!eventId) return
  await calendar.events.delete({ calendarId, eventId }).catch(() => null)
}

/** Báo thức trong ngày khi còn đơn chưa giao — 1 event / khung giờ */
export async function syncDayAlarms(dateKeyInput) {
  const dateKey = String(dateKeyInput || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null

  try {
    const doc = await getIntegrationDoc()
    if (!doc.enabled || !doc.refreshToken || !doc.calendarId) return null

    const { calendar } = await getAuthedCalendar()
    const calendarId = doc.calendarId
    const times = normalizeNotifyTimes(doc.notifyTimes)
    const openOrders = await listOpenOrdersForDate(dateKey)
    const alarmIds = getAlarmEventIdsObject(doc)
    const keysForDay = Object.keys(alarmIds).filter((key) => key.startsWith(`${dateKey}_`))

    if (openOrders.length === 0) {
      for (const key of keysForDay) {
        await deleteAlarmEvent(calendar, calendarId, alarmIds[key])
        delete alarmIds[key]
      }
      doc.alarmEventIds = alarmIds
      doc.markModified('alarmEventIds')
      await doc.save()
      return { dateKey, cleared: true }
    }

    const codes = openOrders
      .map((order) => order.invoiceCode || order.id)
      .filter(Boolean)
      .slice(0, 20)
    const summary = `Nhắc giao hàng QOA · ${openOrders.length} đơn`
    const description = [
      `Ngày ${dateKey.split('-').reverse().join('/')}`,
      `Còn ${openOrders.length} đơn chưa giao.`,
      codes.length ? `Mã: ${codes.join(', ')}` : '',
      'Báo thức theo cấu hình trong Cài đặt web.',
    ]
      .filter(Boolean)
      .join('\n')

    const desiredKeys = new Set()

    for (const time of times) {
      const key = alarmMapKey(dateKey, time)
      desiredKeys.add(key)
      const [hh, mm] = time.split(':').map(Number)
      const start = new Date(
        `${dateKey}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`,
      )
      const end = new Date(start.getTime() + 15 * 60 * 1000)
      const payload = {
        summary,
        description,
        start: { dateTime: start.toISOString(), timeZone: TIMEZONE },
        end: { dateTime: end.toISOString(), timeZone: TIMEZONE },
        status: 'confirmed',
        transparency: 'opaque',
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 0 },
            { method: 'email', minutes: 0 },
          ],
        },
        extendedProperties: {
          private: {
            qoaAlarm: key,
          },
        },
      }

      const existingId = alarmIds[key]
      if (existingId) {
        try {
          await calendar.events.patch({
            calendarId,
            eventId: existingId,
            requestBody: payload,
          })
          continue
        } catch (error) {
          if (error?.code !== 404 && error?.response?.status !== 404) throw error
          delete alarmIds[key]
        }
      }

      const created = await calendar.events.insert({
        calendarId,
        requestBody: payload,
      })
      if (created.data?.id) alarmIds[key] = created.data.id
    }

    for (const key of keysForDay) {
      if (desiredKeys.has(key)) continue
      await deleteAlarmEvent(calendar, calendarId, alarmIds[key])
      delete alarmIds[key]
    }

    doc.alarmEventIds = alarmIds
    doc.markModified('alarmEventIds')
    await doc.save()
    return { dateKey, orderCount: openOrders.length, times }
  } catch (error) {
    logger.warn({ err: error, dateKey }, 'syncDayAlarms failed')
    return null
  }
}

export async function resyncUpcomingDayAlarms() {
  const doc = await getIntegrationDoc()
  if (!doc.enabled || !doc.refreshToken || !doc.calendarId) {
    return { ok: false, message: 'Chưa bật đồng bộ / Connect Google / Calendar ID.' }
  }

  const from = new Date()
  from.setHours(0, 0, 0, 0)
  const to = new Date(from)
  to.setDate(to.getDate() + 60)

  const orders = await CustomerRequest.find({
    ...ACTIVE_ORDER_FILTER,
    $or: [
      { shipDate: { $gte: from, $lte: to } },
      {
        deliveryDate: {
          $gte: formatDateKey(from),
          $lte: formatDateKey(to),
        },
      },
    ],
  })
    .select('shipDate deliveryDate deliveryTimeSlot shippingStatus status')
    .lean()

  const dates = new Set()
  for (const order of orders) {
    if (!isOpenDeliveryOrder(order)) continue
    const key = formatDateKey(
      parseFlexibleDate(order.shipDate) ||
        parseFlexibleDate(order.deliveryDate) ||
        parseFlexibleDate(order.deliveryTimeSlot),
    )
    if (key) dates.add(key)
  }

  const alarmIds = getAlarmEventIdsObject(doc)
  for (const key of Object.keys(alarmIds)) {
    const dateKey = key.split('_')[0]
    if (dateKey) dates.add(dateKey)
  }

  let synced = 0
  for (const dateKey of dates) {
    const result = await syncDayAlarms(dateKey)
    if (result && !result.cleared) synced += 1
  }

  return {
    ok: true,
    dayCount: dates.size,
    alarmDays: synced,
    notifyTimes: normalizeNotifyTimes(doc.notifyTimes),
  }
}

export function resolveOrderDateKey(order) {
  const shipDate = parseFlexibleDate(order?.shipDate) || parseFlexibleDate(order?.deliveryDate)
  return shipDate ? formatDateKey(shipDate) : ''
}

export async function syncCalendarShares() {
  const { doc, calendar } = await getAuthedCalendar()
  const calendarId = doc.calendarId || 'primary'
  const desired = new Set(normalizeNotifyEmails(doc.notifyEmails))

  const existing = await calendar.acl.list({ calendarId })
  const rules = existing.data.items || []

  const results = { added: [], removed: [], kept: [], errors: [] }

  for (const rule of rules) {
    if (rule.role === 'owner') continue
    const scope = rule.scope || {}
    if (scope.type !== 'user' || !scope.value) continue
    const email = String(scope.value).toLowerCase()
    if (desired.has(email)) {
      results.kept.push(email)
      desired.delete(email)
      continue
    }
    try {
      await calendar.acl.delete({ calendarId, ruleId: rule.id })
      results.removed.push(email)
    } catch (error) {
      results.errors.push({ email, message: error.message })
    }
  }

  for (const email of desired) {
    try {
      await calendar.acl.insert({
        calendarId,
        sendNotifications: true,
        requestBody: {
          role: 'reader',
          scope: { type: 'user', value: email },
        },
      })
      results.added.push(email)
    } catch (error) {
      results.errors.push({ email, message: error.message })
    }
  }

  return { ok: results.errors.length === 0, ...results }
}

export async function upsertOrderCalendarEvent(orderInput, options = {}) {
  try {
    const doc = await getIntegrationDoc()
    if (!doc.enabled || !doc.refreshToken || !doc.calendarId) return null

    const order =
      typeof orderInput?.toJSON === 'function' ? orderInput.toJSON() : orderInput
    if (!order?.id) return null

    const previousDateKey = String(options.previousDateKey || '').trim()
    const payload = buildEventPayload(order, doc.notifyTimes)
    const { calendar } = await getAuthedCalendar()
    const calendarId = doc.calendarId
    const dateKey = resolveOrderDateKey(order)

    // Gắn orderId để tránh tạo trùng khi patch fail / sync lại
    if (payload) {
      payload.extendedProperties = {
        private: {
          qoaOrderId: String(order.id),
          qoaInvoice: String(order.invoiceCode || ''),
        },
      }
    }

    if (!payload) {
      if (order.googleCalendarEventId) {
        await calendar.events.delete({
          calendarId,
          eventId: order.googleCalendarEventId,
        }).catch(() => null)
        await CustomerRequest.updateOne(
          { id: order.id },
          { $set: { googleCalendarEventId: '' } },
        )
      }
      const daysToSync = new Set([dateKey, previousDateKey].filter(Boolean))
      for (const key of daysToSync) await syncDayAlarms(key)
      return null
    }

    let eventId = ''
    if (order.googleCalendarEventId) {
      try {
        const updated = await calendar.events.patch({
          calendarId,
          eventId: order.googleCalendarEventId,
          requestBody: payload,
        })
        eventId = updated.data.id || order.googleCalendarEventId
      } catch (error) {
        if (error?.code !== 404 && error?.response?.status !== 404) throw error
      }
    }

    if (!eventId) {
      const created = await calendar.events.insert({
        calendarId,
        requestBody: payload,
      })
      eventId = created.data.id || ''
    }

    if (eventId && eventId !== order.googleCalendarEventId) {
      await CustomerRequest.updateOne(
        { id: order.id },
        { $set: { googleCalendarEventId: eventId } },
      )
    }

    const daysToSync = new Set([dateKey, previousDateKey].filter(Boolean))
    for (const key of daysToSync) await syncDayAlarms(key)
    return eventId
  } catch (error) {
    logger.warn(
      { err: error, orderId: orderInput?.id },
      'Google Calendar upsert skipped',
    )
    return null
  }
}

export async function removeOrderCalendarEvent(orderInput) {
  try {
    const doc = await getIntegrationDoc()
    if (!doc.refreshToken || !doc.calendarId) return

    const order =
      typeof orderInput?.toObject === 'function' ? orderInput.toObject() : orderInput
    const eventId = order?.googleCalendarEventId
    const dateKey = resolveOrderDateKey(order)

    if (eventId) {
      const { calendar } = await getAuthedCalendar()
      await calendar.events
        .delete({ calendarId: doc.calendarId, eventId })
        .catch(() => null)
    }

    if (order?.id) {
      await CustomerRequest.updateOne(
        { id: order.id },
        { $set: { googleCalendarEventId: '' } },
      ).catch(() => null)
    }

    if (dateKey) await syncDayAlarms(dateKey)
  } catch (error) {
    logger.warn(
      { err: error, orderId: orderInput?.id },
      'Google Calendar delete skipped',
    )
  }
}

/** Không chặn response API nếu Calendar lỗi */

/**
 * Đồng bộ event Calendar cho đơn còn mở trong cửa sổ ngày (mặc định 60 ngày).
 * onlyMissing=true: chỉ đơn chưa có googleCalendarEventId.
 */
export async function backfillOpenOrdersToCalendar({
  daysAhead = 60,
  onlyMissing = false,
  limit = 300,
} = {}) {
  const doc = await getIntegrationDoc()
  if (!doc.enabled || !doc.refreshToken || !doc.calendarId) {
    return {
      ok: false,
      message: 'Chưa bật đồng bộ / Connect Google / Calendar ID.',
      scanned: 0,
      synced: 0,
      failed: 0,
      skipped: 0,
    }
  }

  const windowDays = Math.min(180, Math.max(1, Number(daysAhead) || 60))
  const maxRows = Math.min(500, Math.max(1, Number(limit) || 300))

  const from = new Date()
  from.setHours(0, 0, 0, 0)
  const to = new Date(from)
  to.setDate(to.getDate() + windowDays)

  const fromKey = formatDateKey(from)
  const toKey = formatDateKey(to)

  const query = {
    ...ACTIVE_ORDER_FILTER,
    $or: [
      { shipDate: { $gte: from, $lte: to } },
      {
        deliveryDate: {
          $gte: fromKey,
          $lte: toKey,
        },
      },
    ],
  }
  if (onlyMissing) {
    query.$and = [
      {
        $or: [
          { googleCalendarEventId: { $exists: false } },
          { googleCalendarEventId: '' },
          { googleCalendarEventId: null },
        ],
      },
    ]
  }

  const orders = await CustomerRequest.find(query)
    .sort({ shipDate: 1, createdAt: 1 })
    .limit(maxRows)
    .lean()

  let synced = 0
  let failed = 0
  let skipped = 0
  const dateKeys = new Set()

  for (const order of orders) {
    if (!isOpenDeliveryOrder(order)) {
      skipped += 1
      continue
    }
    const dateKey = resolveOrderDateKey(order)
    if (!dateKey) {
      skipped += 1
      continue
    }
    dateKeys.add(dateKey)
    try {
      const eventId = await upsertOrderCalendarEvent(order)
      if (eventId) synced += 1
      else failed += 1
    } catch (error) {
      failed += 1
      logger.warn({ err: error, orderId: order.id }, 'Calendar backfill order failed')
    }
  }

  // Resync day alarms cho các ngày đã đụng tới
  let alarmDays = 0
  for (const dateKey of dateKeys) {
    const result = await syncDayAlarms(dateKey)
    if (result && !result.cleared) alarmDays += 1
  }

  return {
    ok: true,
    scanned: orders.length,
    synced,
    failed,
    skipped,
    dayCount: dateKeys.size,
    alarmDays,
    daysAhead: windowDays,
    onlyMissing: Boolean(onlyMissing),
  }
}

export function queueOrderCalendarSync(order, options = {}) {
  void upsertOrderCalendarEvent(order, options)
}

export function queueOrderCalendarRemove(order) {
  void removeOrderCalendarEvent(order)
}

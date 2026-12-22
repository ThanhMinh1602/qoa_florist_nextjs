import { ImeInput } from '../../../components/common/ImeTextField'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  disconnectGoogleCalendarApi,
  fetchGoogleCalendarConnectUrlApi,
  fetchGoogleCalendarStatusApi,
  syncGoogleCalendarOrdersApi,
  syncGoogleCalendarSharesApi,
  updateGoogleCalendarSettingsApi,
} from '../../../api/googleCalendarApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, Button, Card, IconButton, Skeleton, useToast } from '../../../components/ui'
import { IME_CONTROL } from './ImeField'
import { useDialog } from '../../../context/DialogContext'
import NotifyTimePickerModal, { periodMetaForTime } from './NotifyTimePickerModal'

const DEFAULT_TIMES = ['08:00', '13:00', '17:00']

/** Gợi ý việc cần làm ở từng khung mặc định */
const TIME_PURPOSE = {
  '08:00': 'Xem đơn trong ngày + giờ ship',
  '13:00': 'Check đơn chiều',
  '17:00': 'Chụp ảnh (shot) + đóng đơn',
}

function purposeForTime(time) {
  return TIME_PURPOSE[time] || ''
}

const MAX_TIMES = 10

function emailsToText(emails = []) {
  return (emails || []).join(', ')
}

function textToEmails(text) {
  return String(text || '')
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3)
}

function normalizeTimeValue(value) {
  const raw = String(value || '').trim()
  const match = raw.match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
  if (!match) return ''
  return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`
}

function GoogleCalendarSettingsSection({ bindActions }) {
  const { confirm } = useDialog()
  const toast = useToast()
  // Giữ chữ ký alert({ title, message, variant }) của các chỗ gọi, nhưng hiện bằng toast
  const alert = useCallback(({ title, message, variant }) => {
    if (variant === 'error') toast.error(title, { description: message })
    else toast.success(title, { description: message })
    return Promise.resolve()
  }, [toast])
  const [searchParams, setSearchParams] = useSearchParams()
  const [status, setStatus] = useState(null)
  const [calendarId, setCalendarId] = useState('')
  const [emailsText, setEmailsText] = useState('')
  const [notifyTimes, setNotifyTimes] = useState(() => [...DEFAULT_TIMES])
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [syncingOrders, setSyncingOrders] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const [timeModal, setTimeModal] = useState(null)
  // Kết quả OAuth từ ?google=connected|error&message=… (API redirect về /admin/settings → chuyển sang trang này)
  const [oauthResult, setOauthResult] = useState(null)

  const maxTimes = status?.maxNotifyTimes || MAX_TIMES

  const loadStatus = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await fetchGoogleCalendarStatusApi()
      const data = result.data
      setStatus(data)
      setCalendarId(data.calendarId || '')
      setEmailsText(emailsToText(data.notifyEmails))
      setNotifyTimes(
        Array.isArray(data.notifyTimes) && data.notifyTimes.length > 0
          ? data.notifyTimes
          : [...(data.defaultNotifyTimes || DEFAULT_TIMES)],
      )
      setEnabled(Boolean(data.enabled))
    } catch (err) {
      setError(err.message || 'Không tải được trạng thái Google Calendar.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  useEffect(() => {
    const google = searchParams.get('google')
    if (!google) return

    const message = searchParams.get('message') || ''
    const next = new URLSearchParams(searchParams)
    next.delete('google')
    next.delete('message')
    setSearchParams(next, { replace: true })

    if (google === 'connected') {
      void loadStatus()
      setOauthResult({
        ok: true,
        message: 'Đã kết nối tài khoản Google. Hãy điền Calendar ID, Gmail và khung giờ nhắc rồi bấm Lưu.',
      })
      return
    }

    setOauthResult({ ok: false, message: message || 'Không kết nối được Google Calendar.' })
  }, [loadStatus, searchParams, setSearchParams])

  function openAddTimeModal() {
    if (notifyTimes.length >= maxTimes) return
    setTimeModal({ mode: 'add', index: -1, time: '08:00' })
  }

  function openEditTimeModal(index) {
    setTimeModal({
      mode: 'edit',
      index,
      time: notifyTimes[index] || '08:00',
    })
  }

  function handleConfirmTime(nextTime) {
    const cleaned = normalizeTimeValue(nextTime)
    if (!cleaned) return

    setNotifyTimes((previous) => {
      if (timeModal?.mode === 'edit' && timeModal.index >= 0) {
        const next = [...previous]
        next[timeModal.index] = cleaned
        return [...new Set(next.map(normalizeTimeValue).filter(Boolean))].sort()
      }
      if (previous.includes(cleaned) || previous.length >= maxTimes) return previous
      return [...previous, cleaned].sort()
    })
    setTimeModal(null)
  }

  function removeTimeSlot(index) {
    setNotifyTimes((previous) => {
      if (previous.length <= 1) return previous
      return previous.filter((_, i) => i !== index)
    })
  }

  function resetDefaultTimes() {
    setNotifyTimes([...(status?.defaultNotifyTimes || DEFAULT_TIMES)])
  }

  async function handleConnect() {
    setConnecting(true)
    try {
      const result = await fetchGoogleCalendarConnectUrlApi()
      const authUrl = result.data?.authUrl
      if (!authUrl) throw new Error('Không nhận được URL đăng nhập Google.')
      window.location.href = authUrl
    } catch (err) {
      setConnecting(false)
      await alert({
        title: 'Không mở được Google',
        message: err.message || 'Kiểm tra GOOGLE_CLIENT_ID trên API.',
        variant: 'error',
      })
    }
  }

  async function handleDisconnect() {
    const ok = await confirm({
      title: 'Ngắt kết nối Google?',
      message: 'Đơn mới sẽ không còn đồng bộ lên Calendar cho đến khi Connect lại.',
      confirmLabel: 'Ngắt kết nối',
      variant: 'danger',
    })
    if (!ok) return

    setSaving(true)
    try {
      const result = await disconnectGoogleCalendarApi()
      setStatus(result.data)
      setEnabled(false)
      await alert({
        title: 'Đã ngắt kết nối',
        message: 'Google Calendar đã được disconnect.',
        variant: 'success',
      })
    } catch (err) {
      await alert({
        title: 'Lỗi',
        message: err.message || 'Không ngắt được kết nối.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleSave = useCallback(async () => {
    const cleanedTimes = [
      ...new Set(notifyTimes.map(normalizeTimeValue).filter(Boolean)),
    ]
      .sort()
      .slice(0, maxTimes)

    if (cleanedTimes.length === 0) {
      await alert({
        title: 'Thiếu khung giờ',
        message: 'Hãy thêm ít nhất 1 khung giờ nhắc hợp lệ (vd. 08:00).',
        variant: 'error',
      })
      return
    }

    setSaving(true)
    try {
      const result = await updateGoogleCalendarSettingsApi({
        calendarId: calendarId.trim(),
        notifyEmails: textToEmails(emailsText),
        notifyTimes: cleanedTimes,
        enabled,
        syncShares: true,
      })
      setStatus(result.data)
      setCalendarId(result.data.calendarId || '')
      setEmailsText(emailsToText(result.data.notifyEmails))
      setNotifyTimes(
        Array.isArray(result.data.notifyTimes) && result.data.notifyTimes.length > 0
          ? result.data.notifyTimes
          : cleanedTimes,
      )
      setEnabled(Boolean(result.data.enabled))

      const share = result.data.shareResult
      const shareMsg = share
        ? `Share: +${(share.added || []).length} / −${(share.removed || []).length}`
        : 'Chưa sync share'
      await alert({
        title: 'Đã lưu Google Calendar',
        message: `${cleanedTimes.length} khung giờ nhắc · ${shareMsg}`,
        variant: 'success',
      })
    } catch (err) {
      await alert({
        title: 'Lưu thất bại',
        message: err.message || 'Không lưu được cài đặt Calendar.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }, [alert, calendarId, emailsText, enabled, maxTimes, notifyTimes])

  useEffect(() => {
    if (!bindActions) return undefined
    bindActions(
      <Button onClick={handleSave} loading={saving} disabled={loading}>
        {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
      </Button>,
    )
    return () => bindActions(null)
  }, [bindActions, handleSave, loading, saving])

  
  async function handleSyncOrders() {
    const ok = await confirm({
      title: 'Đồng bộ đơn lên Calendar?',
      message:
        'Hệ thống sẽ tạo/cập nhật event cho các đơn còn mở trong 60 ngày tới (ưu tiên đơn chưa có trên Calendar). Có thể mất vài phút.',
      confirmLabel: 'Đồng bộ',
    })
    if (!ok) return

    setSyncingOrders(true)
    try {
      const result = await syncGoogleCalendarOrdersApi({
        daysAhead: 60,
        onlyMissing: true,
        limit: 300,
      })
      const sync = result.data?.syncOrdersResult || result.data
      setStatus(result.data)
      await alert({
        title: sync?.ok === false ? 'Không đồng bộ được' : 'Đã đồng bộ đơn',
        message: sync?.ok === false
          ? sync?.message || 'Thất bại.'
          : `Đã quét ${sync.scanned || 0} đơn · sync ${sync.synced || 0} · bỏ qua ${sync.skipped || 0} · lỗi ${sync.failed || 0}.`,
        variant: sync?.ok === false ? 'error' : 'success',
      })
    } catch (err) {
      await alert({
        title: 'Đồng bộ thất bại',
        message: err.message || 'Không đồng bộ được đơn lên Calendar.',
        variant: 'error',
      })
    } finally {
      setSyncingOrders(false)
    }
  }

async function handleSyncShares() {
    setSaving(true)
    try {
      const result = await syncGoogleCalendarSharesApi()
      setStatus(result.data)
      const share = result.data.shareResult
      await alert({
        title: 'Đã sync share',
        message: share?.ok
          ? `Đã cập nhật quyền cho ${(result.data.notifyEmails || []).length} Gmail.`
          : share?.message || 'Sync xong nhưng có lỗi.',
        variant: share?.ok === false ? 'error' : 'success',
      })
    } catch (err) {
      await alert({
        title: 'Sync thất bại',
        message: err.message || 'Không sync được quyền share.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const connected = Boolean(status?.connected)

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-5">
      {oauthResult ? (
        <div
          role={oauthResult.ok ? 'status' : 'alert'}
          className={`flex items-start gap-2 rounded-field px-4 py-3 text-body ${oauthResult.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}
        >
          <MaterialIcon name={oauthResult.ok ? 'check_circle' : 'error'} className="mt-0.5 shrink-0 text-lg" />
          <p className="min-w-0 flex-1">
            <strong>{oauthResult.ok ? 'Kết nối Google thành công. ' : 'Kết nối Google thất bại. '}</strong>
            {oauthResult.message}
          </p>
          <IconButton icon="close" label="Đóng thông báo" size="sm" onClick={() => setOauthResult(null)} className="-my-1 -mr-1.5" />
        </div>
      ) : null}

      {error ? (
        <p className="rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Đang tải">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="grid flex-1 gap-6 xl:grid-cols-2 xl:gap-8">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-field border border-line bg-warm-50 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-outline">Kết nối</p>
                <p className="mt-0.5 text-sm text-on-surface-variant">
                  {!status?.configured ? (
                    <Badge tone="danger">Thiếu env API</Badge>
                  ) : connected ? (
                    <>
                      <Badge tone="success" dot>Đã kết nối</Badge>
                      {status?.connectedEmail ? (
                        <span className="ml-1.5 break-all text-outline">{status.connectedEmail}</span>
                      ) : null}
                    </>
                  ) : (
                    <Badge tone="neutral">Chưa kết nối Google</Badge>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={handleConnect} disabled={!status?.configured || saving} loading={connecting}>
                  {connected ? 'Connect lại' : 'Connect'}
                </Button>
                {connected ? (
                  <Button size="sm" variant="secondary" onClick={handleDisconnect} disabled={saving}>
                    Ngắt
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" onClick={handleSyncShares} disabled={!connected || saving || syncingOrders}>
                  Sync share
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleSyncOrders()}
                  disabled={!connected || !enabled || saving}
                  loading={syncingOrders}
                  title="Tạo/cập nhật event cho đơn còn mở trong 60 ngày"
                >
                  {syncingOrders ? 'Đang sync đơn…' : 'Sync đơn → Calendar'}
                </Button>
              </div>
            </div>

            <label className="flex min-h-12 items-center gap-3 rounded-field border border-line px-4 py-3">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(event) => setEnabled(event.target.checked)}
                disabled={!connected}
                className="h-5 w-5 accent-primary"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-on-surface">Bật đồng bộ đơn hàng → Calendar</span>
                <span className="mt-0.5 block text-xs text-on-surface-variant">
                  Đơn mới/sửa sẽ upsert event. Bấm “Sync đơn → Calendar” để kéo các đơn mở hiện có.
                </span>
              </span>
            </label>

            <div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <label className="block min-w-0 flex-1">
                  <span className="text-[13px] font-medium text-on-surface-variant">Calendar ID</span>
                  <ImeInput
                    type="text"
                    value={calendarId}
                    onChange={(event) => setCalendarId(event.target.value)}
                    placeholder="primary hoặc xxx@group.calendar.google.com"
                    className={`${IME_CONTROL} mt-1.5 h-10 px-3`}
                  />
                </label>
                <Button
                  variant="secondary"
                  disabled={!connected || saving}
                  onClick={() => setCalendarId('primary')}
                  title="Dùng lịch chính của tài khoản Google đã Connect"
                  className="!h-11"
                >
                  Dùng primary
                </Button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
                ID lịch Google của shop (chung). Gmail trong danh sách chỉ được share xem lịch này — không phải
                calendar riêng từng người. Để trống rủi ro; nên dùng <code className="text-primary">primary</code>{' '}
                hoặc ID lịch phụ copy từ Google Calendar → Cài đặt lịch.
              </p>
            </div>

            <label className="block">
              <span className="text-[13px] font-medium text-on-surface-variant">
                Gmail share (tối đa 3, cách nhau bởi dấu phẩy)
              </span>
              <ImeInput
                type="text"
                value={emailsText}
                onChange={(event) => setEmailsText(event.target.value)}
                placeholder="a@gmail.com, b@gmail.com"
                className={`${IME_CONTROL} mt-1.5 h-10 px-3`}
              />
              <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
                Gỡ Gmail chỉ thu hồi quyền xem lịch shop; event đơn vẫn giữ trên Calendar ID ở trên.
              </p>
            </label>
          </div>

          <Card className="flex min-h-0 flex-col bg-warm-50">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[15px] font-semibold text-on-surface">Giờ nhắc trong ngày</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Gợi ý: 08:00 · 13:00 · 17:00 · bấm thẻ để sửa
                </p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={resetDefaultTimes}>Mặc định 08/13/17</Button>
                <Button size="sm" variant="secondary" icon="add" onClick={openAddTimeModal} disabled={notifyTimes.length >= maxTimes}>
                  Thêm
                </Button>
              </div>
            </div>

            <ul className="grid gap-2 md:grid-cols-2">
              {notifyTimes.map((time, index) => {
                const period = periodMetaForTime(time)
                return (
                  <li key={`notify-time-${index}`}>
                    <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-container-lowest p-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTimeModal(index)}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-surface-container-low/70"
                      >
                        <span
                          className={[
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1',
                            period.accent,
                          ].join(' ')}
                        >
                          <MaterialIcon
                            name={period.icon}
                            className={`text-lg ${period.iconIdle}`}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-display text-lg leading-none text-primary tabular-nums">
                            {time}
                          </span>
                          <span className="mt-0.5 block text-xs text-on-surface-variant">
                            {period.shortLabel}
                            {purposeForTime(time) ? ` · ${purposeForTime(time)}` : ' · sửa'}
                          </span>
                        </span>
                      </button>
                      <IconButton
                        icon="delete"
                        variant="danger"
                        label={`Xóa khung giờ ${time}`}
                        onClick={() => removeTimeSlot(index)}
                        disabled={notifyTimes.length <= 1}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
      )}

      <NotifyTimePickerModal
        open={Boolean(timeModal)}
        mode={timeModal?.mode || 'add'}
        initialTime={timeModal?.time || '08:00'}
        existingTimes={notifyTimes}
        onClose={() => setTimeModal(null)}
        onConfirm={handleConfirmTime}
      />
    </div>
  )
}

export default GoogleCalendarSettingsSection

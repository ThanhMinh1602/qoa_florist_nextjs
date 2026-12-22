import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { fetchCustomRequestsApi } from '../../../api/notificationsApi'
import { fetchGoogleCalendarStatusApi } from '../../../api/googleCalendarApi'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, Card, EmptyState, IconButton, Skeleton } from '../../../components/ui'
import ViDatePicker from '../../../components/common/ViDatePicker'
import { formatDeliverySlotDisplay, formatViDate } from '../../../utils/dateFormat'
import { durations, easings, springs } from '../../../lib/motion'

const WEEKDAY_LABELS = [
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
  'Chủ Nhật',
]

const MONTH_LABELS = [
  'Tháng Một',
  'Tháng Hai',
  'Tháng Ba',
  'Tháng Tư',
  'Tháng Năm',
  'Tháng Sáu',
  'Tháng Bảy',
  'Tháng Tám',
  'Tháng Chín',
  'Tháng Mười',
  'Tháng Mười Một',
  'Tháng Mười Hai',
]

/** Màu theo lịch giao và kết quả giao hàng (token trạng thái trong globals.css). */
const TONE = {
  upcoming: {
    key: 'upcoming',
    label: 'Sắp tới',
    cell: 'border-info/25 bg-info-soft',
    cellHover: 'hover:border-info/50',
    dayBadge: 'bg-info text-white',
    chip: 'bg-info-soft text-info ring-info/30',
    legend: 'bg-info-soft border-info/25',
  },
  today: {
    key: 'today',
    label: 'Hôm nay',
    cell: 'border-primary/30 bg-primary/8',
    cellHover: 'hover:border-primary/50',
    dayBadge: 'bg-primary text-on-primary',
    chip: 'bg-primary/10 text-primary ring-primary/30',
    legend: 'bg-primary/8 border-primary/30',
  },
  overdue: {
    key: 'overdue',
    label: 'Quá hạn',
    cell: 'border-danger/25 bg-danger-soft',
    cellHover: 'hover:border-danger/50',
    dayBadge: 'bg-danger text-white',
    chip: 'bg-danger-soft text-danger ring-danger/30',
    legend: 'bg-danger-soft border-danger/25',
  },
  failed: {
    key: 'failed',
    label: 'Giao thất bại',
    cell: 'border-danger/25 bg-danger-soft',
    cellHover: 'hover:border-danger/50',
    dayBadge: 'bg-danger text-white',
    chip: 'bg-danger-soft text-danger ring-danger/30',
    legend: 'bg-danger-soft border-danger/25',
  },
  redelivery: {
    key: 'redelivery',
    label: 'Giao lại',
    cell: 'border-rose/25 bg-rose-soft',
    cellHover: 'hover:border-rose/50',
    dayBadge: 'bg-rose text-white',
    chip: 'bg-rose-soft text-rose ring-rose/30',
    legend: 'bg-rose-soft border-rose/25',
  },
  returned: {
    key: 'returned',
    label: 'Trả hàng',
    cell: 'border-line-strong bg-surface-container',
    cellHover: 'hover:border-outline',
    dayBadge: 'bg-on-surface-variant text-white',
    chip: 'bg-surface-container text-on-surface-variant ring-line-strong',
    legend: 'bg-surface-container border-line-strong',
  },
  cancelled: {
    key: 'cancelled',
    label: 'Đơn bị hủy',
    cell: 'border-line-strong bg-surface-container',
    cellHover: 'hover:border-outline',
    dayBadge: 'bg-outline text-white',
    chip: 'bg-surface-container text-outline ring-line-strong',
    legend: 'bg-surface-container border-line-strong',
  },
  done: {
    key: 'done',
    label: 'Hoàn thành',
    cell: 'border-success/25 bg-success-soft',
    cellHover: 'hover:border-success/50',
    dayBadge: 'bg-success text-white',
    chip: 'bg-success-soft text-success ring-success/30',
    legend: 'bg-success-soft border-success/25',
  },
  empty: {
    key: 'empty',
    label: '',
    cell: 'border-line bg-surface-container-lowest',
    cellHover: 'hover:border-line-strong hover:bg-surface-container-low',
    dayBadge: 'text-on-surface-variant',
    chip: '',
    legend: '',
  },
}

function toIsoDay(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    const raw = String(value).trim()
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
    return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : ''
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function todayIso() {
  return toIsoDay(new Date())
}

function monthBounds(year, month) {
  const from = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { from, to }
}

function buildOpenUrl(calendarId) {
  return `https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(calendarId)}`
}

function isOrderDelivered(order) {
  return order?.shippingStatus === 'delivered' || order?.status === 'done'
}

/** Tone từng đơn: quá hạn chỉ khi chưa giao */
function getOrderTone(order, today) {
  if (order?.shippingStatus === 'cancelled' || order?.status === 'cancelled') return 'cancelled'
  if (order?.shippingStatus === 'returned') return 'returned'
  if (order?.shippingStatus === 'delivery_failed') return 'failed'
  if (order?.shippingStatus === 'redelivery') return 'redelivery'
  if (isOrderDelivered(order)) return 'done'
  const iso = toIsoDay(order.shipDate || order.deliveryDate)
  if (!iso) return 'upcoming'
  if (iso < today) return 'overdue'
  if (iso === today) return 'today'
  return 'upcoming'
}

/** Tone ô ngày ưu tiên sự cố và lần giao lại trước lịch thông thường. */
function getDayTone(dayOrders, iso, today) {
  if (!dayOrders.length) {
    return iso === today ? 'today' : 'empty'
  }
  const tones = dayOrders.map((order) => getOrderTone(order, today))
  if (tones.includes('failed')) return 'failed'
  if (tones.includes('overdue')) return 'overdue'
  if (tones.includes('redelivery')) return 'redelivery'
  if (tones.includes('today')) return 'today'
  if (tones.includes('upcoming') || tones.includes('today')) return 'upcoming'
  if (tones.includes('returned')) return 'returned'
  if (tones.includes('cancelled')) return 'cancelled'
  return 'done'
}

function buildMonthCells(year, month) {
  const first = new Date(year, month - 1, 1)
  const daysInMonth = new Date(year, month, 0).getDate()
  const mondayIndex = (first.getDay() + 6) % 7
  const cells = []

  for (let i = 0; i < mondayIndex; i += 1) {
    const date = new Date(year, month - 1, 1 - (mondayIndex - i))
    cells.push({
      key: `pad-prev-${i}`,
      day: date.getDate(),
      iso: toIsoDay(date),
      inMonth: false,
    })
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    cells.push({ key: iso, day, iso, inMonth: true })
  }

  let nextDay = 1
  while (cells.length % 7 !== 0) {
    const date = new Date(year, month, nextDay)
    cells.push({
      key: `pad-next-${nextDay}`,
      day: date.getDate(),
      iso: toIsoDay(date),
      inMonth: false,
    })
    nextDay += 1
  }

  const weeks = []
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7))
  }
  return weeks
}

function formatVietnameseDate(iso) {
  if (!iso) return ''
  const date = new Date(`${iso}T12:00:00+07:00`)
  const weekday = WEEKDAY_LABELS[(date.getDay() + 6) % 7]
  const day = date.getDate()
  const month = MONTH_LABELS[date.getMonth()]
  const year = date.getFullYear()
  return `${weekday}, ngày ${day} ${month} năm ${year}`
}

function orderChipText(order) {
  const code = order.invoiceCode || 'Đơn'
  const slot = formatDeliverySlotDisplay(order.deliveryTimeSlot)
  const name = String(order.deliveryRecipientName || order.customerName || '').trim()
  if (slot) return `${code} · ${slot}`
  if (name) return `${code} · ${name}`
  return code
}

function orderDetailMeta(order) {
  const parts = [
    formatDeliverySlotDisplay(order.deliveryTimeSlot),
    String(order.deliveryAddress || '').trim(),
    String(order.customerPhone || order.deliveryPhone || '').trim(),
  ].filter(Boolean)
  return parts.join(' · ') || 'Không có địa chỉ / số điện thoại'
}

function AdminCalendarPage() {
  const now = new Date()
  const [status, setStatus] = useState(null)
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState('')
  const [ordersTruncated, setOrdersTruncated] = useState(false)
  const [selectedIso, setSelectedIso] = useState(() => todayIso())

  const calendarId = status?.calendarId || ''
  const googleReady = Boolean(status?.connected && calendarId)

  const loadStatus = useCallback(async () => {
    try {
      const result = await fetchGoogleCalendarStatusApi()
      setStatus(result.data)
    } catch {
      setStatus(null)
    }
  }, [])

  const loadSeqRef = useRef(0)
  const loadOrders = useCallback(async () => {
    const seq = ++loadSeqRef.current
    setOrdersLoading(true)
    setOrdersError('')
    setOrdersTruncated(false)
    try {
      const { from, to } = monthBounds(year, month)
      // Duyệt hết các trang (tối đa 10) để không cắt đơn thầm lặng.
      const all = []
      let totalPages = 1
      for (let page = 1; page <= Math.min(totalPages, 10); page += 1) {
        const result = await fetchCustomRequestsApi({
          page,
          limit: 300,
          dateField: 'shipDate',
          from,
          to,
        })
        if (seq !== loadSeqRef.current) return
        all.push(...(Array.isArray(result.data) ? result.data : []))
        totalPages = Number(result.pagination?.totalPages) || 1
      }
      setOrders(all)
      setOrdersTruncated(totalPages > 10)
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      setOrdersError(err.message || 'Không tải được đơn theo tháng.')
      setOrders([])
    } finally {
      if (seq === loadSeqRef.current) setOrdersLoading(false)
    }
  }, [month, year])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  const monthLabel = `${MONTH_LABELS[month - 1]} năm ${year}`
  const weeks = useMemo(() => buildMonthCells(year, month), [month, year])
  const today = todayIso()

  const ordersByDay = useMemo(() => {
    const map = new Map()
    for (const order of orders) {
      const iso = toIsoDay(order.shipDate || order.deliveryDate)
      if (!iso) continue
      if (!map.has(iso)) map.set(iso, [])
      map.get(iso).push(order)
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const sa = formatDeliverySlotDisplay(a.deliveryTimeSlot)
        const sb = formatDeliverySlotDisplay(b.deliveryTimeSlot)
        if (sa && sb) return sa.localeCompare(sb)
        return String(a.invoiceCode || '').localeCompare(String(b.invoiceCode || ''))
      })
    }
    return map
  }, [orders])

  const selectedOrders = selectedIso ? ordersByDay.get(selectedIso) || [] : []
  const selectedDayToneKey = selectedIso
    ? getDayTone(selectedOrders, selectedIso, today)
    : 'empty'
  const selectedDayTone = TONE[selectedDayToneKey] || TONE.empty

  function goToToday() {
    const iso = todayIso()
    const date = new Date()
    setYear(date.getFullYear())
    setMonth(date.getMonth() + 1)
    setSelectedIso(iso)
  }

  function jumpToDay(iso) {
    setSelectedIso(iso)
    if (!iso) return
    const [nextYear, nextMonth] = iso.split('-').map(Number)
    setYear(nextYear)
    setMonth(nextMonth)
  }

  function shiftMonth(delta) {
    const date = new Date(year, month - 1 + delta, 1)
    const nextYear = date.getFullYear()
    const nextMonth = date.getMonth() + 1
    setYear(nextYear)
    setMonth(nextMonth)
    setSelectedIso((prev) => {
      if (prev) {
        const [y, m] = prev.split('-').map(Number)
        if (y === nextYear && m === nextMonth) return prev
      }
      return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 pb-4 lg:flex-row lg:gap-4 lg:p-6 lg:pb-6">
        <Card as="section" padding="none" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h1 className="text-title font-semibold text-on-surface">{monthLabel}</h1>
              <p className="text-dense text-warm-600">
                {ordersLoading ? 'Đang tải đơn...' : `${orders.length} đơn trong tháng`}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <div className="w-40" title="Nhập ngày hoặc chọn từ lịch">
                <ViDatePicker label="Chọn ngày xem" value={selectedIso} onChange={jumpToDay} className="h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12" />
              </div>
              <IconButton variant="secondary" icon="chevron_left" label="Tháng trước" onClick={() => shiftMonth(-1)} />
              <Button variant="secondary" onClick={goToToday}>
                Hôm nay
              </Button>
              <IconButton variant="secondary" icon="chevron_right" label="Tháng sau" onClick={() => shiftMonth(1)} />
              <span className="mx-0.5 hidden h-5 w-px bg-line-strong sm:block" aria-hidden />
              {googleReady ? (
                <Button as="a" variant="secondary" icon="open_in_new" href={buildOpenUrl(calendarId)} target="_blank" rel="noreferrer">
                  <span className="hidden sm:inline">Google Calendar</span>
                </Button>
              ) : (
                <Button as={Link} variant="secondary" icon="link" to="/admin/settings/google-calendar">
                  <span className="hidden sm:inline">Kết nối Google</span>
                </Button>
              )}
              <Button as={Link} variant="secondary" icon="tune" to="/admin/settings/google-calendar">
                <span className="hidden sm:inline">Cấu hình</span>
              </Button>
              <Button as={Link} variant="secondary" icon="view_kanban" to="/admin/manage?view=calendar">
                <span className="hidden sm:inline">Tuần trong Đơn hàng</span>
              </Button>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2 border-b border-line px-4 py-2.5 sm:px-5">
            {['upcoming', 'today', 'overdue', 'failed', 'redelivery', 'returned', 'cancelled', 'done'].map((key) => {
              const tone = TONE[key]
              return (
                <span
                  key={key}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption font-medium text-on-surface',
                    tone.legend,
                  ].join(' ')}
                >
                  <span className={['h-2 w-2 rounded-full', tone.dayBadge].join(' ')} />
                  {tone.label}
                </span>
              )
            })}
          </div>

          {ordersError ? (
            <p className="mx-4 mt-3 shrink-0 rounded-field bg-danger-soft px-3 py-2 text-dense text-danger sm:mx-5" role="alert">
              {ordersError}
            </p>
          ) : null}

          {ordersTruncated ? (
            <p className="mx-4 mt-3 shrink-0 rounded-field bg-warning-soft px-3 py-2 text-dense text-warning sm:mx-5" role="status">
              Tháng này có quá nhiều đơn nên chưa hiển thị đủ. Hãy lọc theo ngày trong trang Đơn hàng để xem phần còn lại.
            </p>
          ) : null}

          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden p-2 sm:p-3 lg:p-4">
            <div className="flex h-full min-h-0 min-w-[640px] flex-col lg:min-w-0">
              <div className="mb-1 grid shrink-0 grid-cols-7 gap-1">
                {WEEKDAY_LABELS.map((label) => (
                  <div
                    key={label}
                    className="px-1 py-1 text-center text-caption font-medium text-warm-600 sm:py-1.5"
                  >
                    {label}
                  </div>
                ))}
              </div>

              <motion.div
                key={`${year}-${month}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: durations.base, ease: easings.emphasized }}
                className="grid min-h-0 flex-1 grid-cols-7 gap-1"
                style={{
                  gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))`,
                }}
              >
                {weeks.flat().map((cell) => {
                  const dayOrders = cell.inMonth ? ordersByDay.get(cell.iso) || [] : []
                  const dayToneKey = cell.inMonth
                    ? getDayTone(dayOrders, cell.iso, today)
                    : 'empty'
                  const tone = TONE[dayToneKey] || TONE.empty
                  const isSelected = cell.iso === selectedIso
                  const visible = dayOrders.slice(0, 2)
                  const more = dayOrders.length - visible.length

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => cell.inMonth && setSelectedIso(cell.iso)}
                      disabled={!cell.inMonth}
                      className={[
                        'flex h-full min-h-0 flex-col overflow-hidden rounded-field border p-1 text-left transition sm:p-1.5',
                        cell.inMonth
                          ? [tone.cell, tone.cellHover].join(' ')
                          : 'cursor-default border-transparent bg-surface-container-low/50 opacity-50',
                        isSelected
                          ? 'ring-2 ring-primary'
                          : '',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'mb-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold sm:mb-1',
                          cell.inMonth && dayToneKey !== 'empty'
                            ? tone.dayBadge
                            : cell.inMonth
                              ? 'text-on-surface-variant'
                              : 'text-outline',
                        ].join(' ')}
                      >
                        {cell.day}
                      </span>

                      <div className="relative flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">
                        {visible.map((order) => {
                          const orderTone = TONE[getOrderTone(order, today)]
                          return (
                            <span
                              key={order.id}
                              className={[
                                'truncate rounded-item px-1 py-0.5 text-caption font-medium ring-1 ring-inset',
                                orderTone.chip,
                              ].join(' ')}
                              title={`${order.invoiceCode} · ${orderTone.label} · ${order.deliveryRecipientName || order.customerName || ''}`}
                            >
                              {orderChipText(order)}
                            </span>
                          )
                        })}
                        {more > 0 ? (
                          <span className="pointer-events-none absolute bottom-0 right-0 rounded-item bg-surface-container-lowest/90 px-1 py-0.5 text-caption font-semibold leading-none text-warm-600">
                            +{more}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </motion.div>
            </div>
          </div>
        </Card>

        <Card as="aside" padding="none" className="flex min-h-0 w-full shrink-0 flex-col overflow-hidden max-lg:max-h-[40%] lg:w-[22rem] xl:w-[26rem]">
          <div className="shrink-0 border-b border-line px-4 py-3 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-title-sm font-semibold text-on-surface">Chi tiết ngày</h2>
                <p className="mt-0.5 text-dense text-warm-600">
                  {formatVietnameseDate(selectedIso)}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {selectedDayToneKey !== 'empty' ? (
                  <span
                    className={[
                      'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
                      selectedDayTone.legend,
                    ].join(' ')}
                  >
                    {selectedDayTone.label}
                  </span>
                ) : null}
                <p className="text-dense text-warm-600"><span className="font-num">{selectedOrders.length}</span> đơn</p>
              </div>
            </div>
            {selectedIso === today ? null : (
              <button
                type="button"
                onClick={goToToday}
                className="mt-2 min-h-9 text-[13px] font-medium text-primary hover:underline"
              >
                Về hôm nay
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5">
            {ordersLoading ? (
              <div className="space-y-3 py-4" aria-busy="true" aria-label="Đang tải đơn">
                {[0, 1, 2].map((n) => <Skeleton key={n} className="h-14 w-full" />)}
              </div>
            ) : selectedOrders.length === 0 ? (
              <EmptyState icon="event_available" title="Không có đơn giao ngày này" description="Chọn ngày khác trên lịch để xem đơn." />
            ) : (
              <ul key={selectedIso} className="divide-y divide-line">
                {selectedOrders.map((order, index) => {
                  const orderTone = TONE[getOrderTone(order, today)]
                  return (
                    <motion.li
                      key={order.id}
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ ...springs.layout, delay: Math.min(index, 8) * 0.03 }}
                    >
                      <Link
                        to={`/admin/manage?sheet=${encodeURIComponent(order.id)}`}
                        className="flex items-start gap-3 py-3 transition hover:bg-warm-50"
                      >
                        <span
                          className={[
                            'mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold ring-1 ring-inset',
                            orderTone.chip,
                          ].join(' ')}
                        >
                          {orderTone.label}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-medium text-on-surface">
                            {order.invoiceCode || '—'} ·{' '}
                            {order.deliveryRecipientName || order.customerName}
                          </span>
                          <span className="mt-0.5 block truncate text-dense text-warm-600">
                            {orderDetailMeta(order)}
                          </span>
                          {formatViDate(order.shipDate || order.deliveryDate) ? (
                            <span className="mt-0.5 block text-caption text-warm-500">
                              Ngày giao: {formatViDate(order.shipDate || order.deliveryDate)}
                            </span>
                          ) : null}
                        </span>
                        <MaterialIcon name="chevron_right" className="mt-0.5 text-outline" />
                      </Link>
                    </motion.li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}

export default AdminCalendarPage

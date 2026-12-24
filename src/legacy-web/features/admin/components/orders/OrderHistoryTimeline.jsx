import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchOrderHistoryApi } from '../../../../api/historyApi'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Avatar, Button, EmptyState, Skeleton, formatVnd } from '../../../../components/ui'
import { PAYMENT_STATUS_OPTIONS, SHIPPING_STATUS_LABELS } from '../../../../constants/customRequestDefaults'
import { ORDER_STATUS_LABELS } from '../../../../constants/orderStatus'

const PAYMENT_LABELS = Object.fromEntries(PAYMENT_STATUS_OPTIONS.map((item) => [item.value, item.label]))

const TYPE_META = {
  created: { icon: 'add_circle', label: 'Tạo đơn', tone: 'text-success' },
  status: { icon: 'flag', label: 'Trạng thái làm hàng', tone: 'text-info' },
  shipping: { icon: 'local_shipping', label: 'Giao hàng', tone: 'text-warning' },
  payment: { icon: 'payments', label: 'Thanh toán', tone: 'text-success' },
  money: { icon: 'request_quote', label: 'Tiền đơn', tone: 'text-accent' },
  items: { icon: 'shopping_bag', label: 'Sản phẩm', tone: 'text-rose' },
  vtp: { icon: 'package_2', label: 'Viettel Post', tone: 'text-info' },
  deleted: { icon: 'delete', label: 'Xóa đơn', tone: 'text-danger' },
  restored: { icon: 'restore_from_trash', label: 'Khôi phục', tone: 'text-success' },
  notify: { icon: 'sms', label: 'Tin nhắn khách', tone: 'text-info' },
}

function valueLabel(type, note, value) {
  if (value === '' || value === null || value === undefined) return '—'
  if (type === 'status') return ORDER_STATUS_LABELS[value]?.label || value
  if (type === 'shipping' && !note) return SHIPPING_STATUS_LABELS[value] || value
  if (type === 'payment') return PAYMENT_LABELS[value] || value
  if (type === 'money') return formatVnd(value)
  return value
}

function formatAt(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date)
}

function EventLine({ event }) {
  const meta = TYPE_META[event.type] || { label: event.type }
  const hasChange = event.from !== '' || event.to !== ''
  const long = String(event.from).length > 40 || String(event.to).length > 40
  return (
    <div className="min-w-0">
      <p className="text-body text-on-surface">
        <span className="font-medium">{event.note && ['money', 'shipping'].includes(event.type) ? event.note : meta.label}</span>
        {event.note && !['money', 'shipping'].includes(event.type) && event.type !== 'items' ? <span className="text-warm-600"> · {event.note}</span> : null}
      </p>
      {hasChange ? (
        long ? (
          <div className="mt-0.5 space-y-0.5 text-dense text-warm-600">
            <p className="break-words"><span className="text-warm-500">Từ</span> {valueLabel(event.type, event.note, event.from)}</p>
            <p className="break-words"><span className="text-warm-500">Thành</span> {valueLabel(event.type, event.note, event.to)}</p>
          </div>
        ) : (
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-dense">
            <span className="text-warm-600">{valueLabel(event.type, event.note, event.from)}</span>
            <MaterialIcon name="arrow_forward" className="text-[0.95rem] text-warm-500" />
            <span className="font-medium text-on-surface">{valueLabel(event.type, event.note, event.to)}</span>
          </p>
        )
      ) : null}
    </div>
  )
}

/** Nhật ký thay đổi của đơn: ai / lúc nào / từ → thành. */
function OrderHistoryTimeline({ orderId, reloadKey = 0 }) {
  const [events, setEvents] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const result = await fetchOrderHistoryApi(orderId)
      setEvents(Array.isArray(result.data) ? result.data : [])
    } catch (err) {
      setError(err.message || 'Không tải được lịch sử.')
    }
  }, [orderId])

  useEffect(() => {
    setEvents(null)
    void load()
  }, [load, reloadKey])

  if (error) {
    return <EmptyState icon="error" title="Không tải được lịch sử" description={error} action={<Button variant="secondary" size="sm" onClick={() => void load()}>Thử lại</Button>} />
  }
  if (!events) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Đang tải lịch sử">
        {[0, 1, 2, 3].map((index) => <div key={index} className="flex gap-3"><Skeleton className="h-7 w-7 rounded-full" /><div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-3/4" /></div></div>)}
      </div>
    )
  }
  if (!events.length) return <EmptyState icon="history" title="Chưa có lịch sử" description="Các thay đổi trạng thái, tiền và vận chuyển của đơn sẽ hiện ở đây." />

  return (
    <ol className="relative space-y-4">
      <span aria-hidden="true" className="absolute bottom-2 left-[13px] top-2 w-px bg-line" />
      {events.map((event, index) => {
        const meta = TYPE_META[event.type] || { icon: 'circle', tone: 'text-warm-500' }
        return (
          <motion.li
            key={event.id || index}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, delay: Math.min(index, 12) * 0.025 }}
            className="relative flex gap-3"
          >
            <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-container-lowest ${meta.tone}`}>
              <MaterialIcon name={meta.icon} className="text-[1rem]" />
            </span>
            <div className="min-w-0 flex-1 pb-0.5">
              <EventLine event={event} />
              <p className="mt-1 flex items-center gap-1.5 text-caption text-warm-600">
                {event.by ? <><Avatar name={event.by} size="xs" /><span>{event.by}</span><span aria-hidden="true">·</span></> : null}
                <time dateTime={event.at} className="font-num">{formatAt(event.at)}</time>
              </p>
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}

export default OrderHistoryTimeline

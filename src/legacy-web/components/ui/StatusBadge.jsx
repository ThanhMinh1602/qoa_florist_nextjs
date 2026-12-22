import { ORDER_STATUS_LABELS } from '../../constants/orderStatus'
import { PAYMENT_STATUS_OPTIONS, SHIPPING_STATUS_LABELS } from '../../constants/customRequestDefaults'
import Badge from './Badge'

/** Trạng thái → tông màu (token --color-success/warning/info/danger/rose trong globals.css) */
const TONE_BY_KIND = {
  order: {
    pending: 'warning',
    waiting_stock: 'info',
    arranging: 'rose',
    reviewed: 'rose',
    ready: 'brand',
    done: 'success',
    cancelled: 'neutral',
  },
  shipping: {
    pending: 'neutral',
    booking: 'info',
    booked: 'info',
    shipping: 'warning',
    delivered: 'success',
    delivery_failed: 'danger',
    returned: 'neutral',
    redelivery: 'rose',
    cancelled: 'neutral',
  },
  payment: {
    unpaid: 'danger',
    deposit: 'warning',
    paid: 'success',
  },
}

const PAYMENT_LABELS = Object.fromEntries(PAYMENT_STATUS_OPTIONS.map((option) => [option.value, option.label]))

function labelFor(kind, value) {
  if (kind === 'order') return ORDER_STATUS_LABELS[value]?.label
  if (kind === 'shipping') return SHIPPING_STATUS_LABELS[value]
  return PAYMENT_LABELS[value]
}

/**
 * <StatusBadge kind="order|shipping|payment" value="delivered" />
 * Nhãn lấy từ constants hiện có; giá trị lạ hiển thị nguyên văn, tông neutral.
 */
function StatusBadge({ kind = 'order', value, className }) {
  const tone = TONE_BY_KIND[kind]?.[value] || 'neutral'
  return (
    <Badge tone={tone} dot className={className}>
      {labelFor(kind, value) || value || '—'}
    </Badge>
  )
}

export default StatusBadge

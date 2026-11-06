import {
  PAYMENT_STATUS_OPTIONS,
  SHIPPING_STATUS_LABELS,
} from '../constants/customRequestDefaults'
import { ORDER_STATUS_OPTIONS } from '../constants/orderStatus'

export const EMPTY_ORDER_FILTERS = {
  q: '',
  status: '',
  shippingStatus: '',
  paymentStatus: '',
  duplicates: false,
  dateField: 'shipDate',
  from: '',
  to: '',
  /** Comma-separated order ids — dùng khi mở từ thẻ SP cần làm */
  ids: '',
}

export const ORDER_DATE_FIELD_OPTIONS = [
  { value: 'shipDate', label: 'Ngày ship' },
  { value: 'orderDate', label: 'Ngày đặt' },
]

export const ORDER_DATE_PRESETS = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'tomorrow', label: 'Ngày mai' },
  { id: 'week', label: 'Tuần này' },
  { id: 'month', label: 'Tháng này' },
]

const DATE_FIELDS = ORDER_DATE_FIELD_OPTIONS.map((item) => item.value)

function pad(value) {
  return String(value).padStart(2, '0')
}

function toIsoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function startOfLocalDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function getOrderDatePresetRange(preset, now = new Date()) {
  const today = startOfLocalDay(now)

  if (preset === 'today') {
    const iso = toIsoDate(today)
    return { from: iso, to: iso }
  }

  if (preset === 'tomorrow') {
    const next = new Date(today)
    next.setDate(today.getDate() + 1)
    const iso = toIsoDate(next)
    return { from: iso, to: iso }
  }

  if (preset === 'week') {
    const weekday = today.getDay()
    const mondayOffset = weekday === 0 ? -6 : 1 - weekday
    const start = new Date(today)
    start.setDate(today.getDate() + mondayOffset)
    const end = new Date(start)
    end.setDate(start.getDate() + 6)
    return { from: toIsoDate(start), to: toIsoDate(end) }
  }

  if (preset === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    return { from: toIsoDate(start), to: toIsoDate(end) }
  }

  return { from: '', to: '' }
}

export function matchOrderDatePreset(from, to, now = new Date()) {
  if (!from && !to) return ''
  for (const item of ORDER_DATE_PRESETS) {
    const range = getOrderDatePresetRange(item.id, now)
    if (range.from === from && range.to === to) return item.id
  }
  return 'custom'
}

function normalizeIdsParam(raw) {
  const parts = String(raw || '')
    .split(/[,\s]+/)
    .map((id) => id.trim())
    .filter(Boolean)
  return [...new Set(parts)].join(',')
}

/** Chuỗi `a,b` → mảng unique. */
export function parseFilterValueList(raw) {
  return [
    ...new Set(
      String(raw || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ]
}

export function serializeFilterValueList(values) {
  return [...new Set((Array.isArray(values) ? values : []).map((item) => String(item || '').trim()).filter(Boolean))].join(',')
}

/**
 * Bật/tắt một giá trị trong filter CSV.
 * `exclusiveWith` (vd. needs_delivery): chọn value này thì xóa các giá trị exclusive còn lại, và ngược lại.
 */
export function toggleFilterValue(raw, value, { exclusiveWith = [] } = {}) {
  const nextValue = String(value || '').trim()
  if (!nextValue) return String(raw || '')
  const exclusive = new Set(
    (Array.isArray(exclusiveWith) ? exclusiveWith : [exclusiveWith])
      .map((item) => String(item || '').trim())
      .filter(Boolean),
  )
  const current = parseFilterValueList(raw)
  if (current.includes(nextValue)) {
    return serializeFilterValueList(current.filter((item) => item !== nextValue))
  }
  if (exclusive.has(nextValue)) {
    return nextValue
  }
  return serializeFilterValueList([...current.filter((item) => !exclusive.has(item)), nextValue])
}

export function parseOrderFiltersFromSearch(searchParams) {
  const dateFieldRaw = searchParams.get('dateField')
  const from = searchParams.get('from') || ''
  const to = searchParams.get('to') || ''
  return {
    q: searchParams.get('q') || '',
    status: serializeFilterValueList(parseFilterValueList(searchParams.get('status'))),
    shippingStatus: serializeFilterValueList(parseFilterValueList(searchParams.get('shippingStatus'))),
    paymentStatus: searchParams.get('paymentStatus') || '',
    duplicates: searchParams.get('duplicates') === '1',
    dateField: DATE_FIELDS.includes(dateFieldRaw) ? dateFieldRaw : 'shipDate',
    from,
    to,
    ids: normalizeIdsParam(searchParams.get('ids')),
    preset: matchOrderDatePreset(from, to),
  }
}

export function serializeOrderFilters(filters) {
  const params = new URLSearchParams()
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  const status = serializeFilterValueList(parseFilterValueList(filters.status))
  if (status) params.set('status', status)
  const shippingStatus = serializeFilterValueList(parseFilterValueList(filters.shippingStatus))
  if (shippingStatus) params.set('shippingStatus', shippingStatus)
  if (filters.paymentStatus) params.set('paymentStatus', filters.paymentStatus)
  if (filters.duplicates) params.set('duplicates', '1')
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.dateField && filters.dateField !== 'shipDate') {
    params.set('dateField', filters.dateField)
  }
  const ids = normalizeIdsParam(filters.ids)
  if (ids) params.set('ids', ids)
  return params
}

export function countActiveOrderFilters(filters) {
  let count = 0
  if (filters.q?.trim()) count += 1
  if (parseFilterValueList(filters.status).length) count += 1
  if (parseFilterValueList(filters.shippingStatus).length) count += 1
  if (filters.paymentStatus) count += 1
  if (filters.duplicates) count += 1
  if (filters.from || filters.to) count += 1
  if (normalizeIdsParam(filters.ids)) count += 1
  return count
}

/** Link tới Quản lý đơn, lọc đúng các đơn theo id. */
export function manageOrdersByIdsHref(orderIds) {
  const ids = normalizeIdsParam(
    Array.isArray(orderIds) ? orderIds.join(',') : orderIds,
  )
  if (!ids) return '/admin/manage'
  const params = serializeOrderFilters({ ...EMPTY_ORDER_FILTERS, ids })
  return `/admin/manage?${params.toString()}`
}

function shortIso(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return iso || ''
  return `${match[3]}/${match[2]}`
}

function summarizeStatusLabels(values, labelByValue) {
  const labels = parseFilterValueList(values)
    .map((value) => labelByValue[value] || value)
    .filter(Boolean)
  if (!labels.length) return ''
  if (labels.length <= 2) return labels.join(', ')
  return `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`
}

export function summarizeActiveOrderFilters(filters) {
  const chips = []
  const ids = normalizeIdsParam(filters.ids)
  if (ids) {
    const count = ids.split(',').length
    chips.push({ id: 'ids', label: count === 1 ? '1 đơn chọn' : `${count} đơn chọn` })
  }
  if (filters.duplicates) chips.push({ id: 'duplicates', label: 'Có thể trùng' })
  const preset = ORDER_DATE_PRESETS.find((item) => item.id === filters.preset)
  if (preset) {
    chips.push({ id: 'date', label: preset.label })
  } else if (filters.from || filters.to) {
    const field =
      ORDER_DATE_FIELD_OPTIONS.find((item) => item.value === filters.dateField)?.label || 'Ngày'
    const from = shortIso(filters.from)
    const to = shortIso(filters.to)
    const range = from && to && from === to ? from : [from, to].filter(Boolean).join('–')
    chips.push({ id: 'date', label: range ? `${field} ${range}` : field })
  }

  const shippingLabels = {
    needs_delivery: 'Cần giao',
    ...SHIPPING_STATUS_LABELS,
  }
  const shippingSummary = summarizeStatusLabels(filters.shippingStatus, shippingLabels)
  if (shippingSummary) chips.push({ id: 'shipping', label: shippingSummary })

  const statusLabels = Object.fromEntries(ORDER_STATUS_OPTIONS.map((item) => [item.value, item.label]))
  const statusSummary = summarizeStatusLabels(filters.status, statusLabels)
  if (statusSummary) chips.push({ id: 'status', label: statusSummary })

  const payment = PAYMENT_STATUS_OPTIONS.find((item) => item.value === filters.paymentStatus)
  if (payment) chips.push({ id: 'payment', label: payment.label })

  return chips
}

export function toOrderListQuery(filters, { page, limit }) {
  return {
    page,
    limit,
    q: filters.q,
    status: serializeFilterValueList(parseFilterValueList(filters.status)),
    shippingStatus: serializeFilterValueList(parseFilterValueList(filters.shippingStatus)),
    paymentStatus: filters.paymentStatus,
    duplicates: filters.duplicates ? '1' : '',
    from: filters.from,
    to: filters.to,
    dateField: filters.from || filters.to ? filters.dateField : '',
    ids: normalizeIdsParam(filters.ids),
  }
}

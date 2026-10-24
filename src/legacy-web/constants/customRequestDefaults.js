export const DEFAULT_CARD_STEP = {
  senderName: '',
  recipientName: '',
  message: '',
}

export const DEFAULT_SHIPPING_PROVIDER = 'viettel_post'

export const SHIPPING_PROVIDERS = [
  { id: 'viettel_post', label: 'Viettel Post' },
  { id: 'ghn', label: 'GHN' },
  { id: 'ghtk', label: 'GHTK' },
  { id: 'vnpost', label: 'VNPost' },
  { id: 'other', label: 'Khác' },
]

function todayInputValue() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export const DEFAULT_DELIVERY_STEP = {
  orderDate: todayInputValue(),
  customerName: '',
  customerPhone: '',
  deliveryAddress: '',
  deliveryDate: '',
  shipDate: '',
  deliveryTimeSlot: '',
  note: '',
  shippingProvider: DEFAULT_SHIPPING_PROVIDER,
  shippingTrackingCode: '',
}

export const EMPTY_ORDER_MONEY = {
  addOnItems: [],
  deposit: '',
  shippingFee: '30000',
  actualShippingFee: '',
  incidentalAmount: '',
  codAmount: '',
  codManual: false,
  paymentNote: '',
}

export const SHIPPING_STATUS_LABELS = {
  pending: 'Chưa giao',
  booking: 'Đang lên đơn',
  booked: 'Đã lên đơn',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  delivery_failed: 'Giao thất bại',
  returned: 'Trả hàng',
  redelivery: 'Giao lại',
  cancelled: 'Đơn bị hủy',
}

export const SHIPPING_STATUS_META = {
  pending: {
    label: 'Chưa giao',
    className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  },
  booking: {
    label: 'Đang lên đơn',
    className: 'bg-cyan-100 text-cyan-800 ring-1 ring-cyan-200',
  },
  booked: {
    label: 'Đã lên đơn',
    className: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200',
  },
  shipping: {
    label: 'Đang giao',
    className: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300',
  },
  delivered: {
    label: 'Đã giao',
    className: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300',
  },
  delivery_failed: {
    label: 'Giao thất bại',
    className: 'bg-rose-100 text-rose-800 ring-1 ring-rose-300',
  },
  returned: {
    label: 'Trả hàng',
    className: 'bg-slate-200 text-slate-800 ring-1 ring-slate-300',
  },
  redelivery: {
    label: 'Giao lại',
    className: 'bg-violet-100 text-violet-800 ring-1 ring-violet-300',
  },
  cancelled: {
    label: 'Đơn bị hủy',
    className: 'bg-zinc-200 text-zinc-800 ring-1 ring-zinc-300',
  },
}

export const SHIPPING_STATUS_GROUPS = [
  { label: 'Quy trình giao', values: ['pending', 'booking', 'booked', 'shipping', 'delivered'] },
  { label: 'Sự cố & xử lý', values: ['delivery_failed', 'returned', 'redelivery', 'cancelled'] },
]

export const SHIPPING_STATUS_OPTIONS = SHIPPING_STATUS_GROUPS.flatMap(({ values }) =>
  values.map((value) => ({ value, label: SHIPPING_STATUS_LABELS[value] })),
)

export const PAYMENT_STATUS_OPTIONS = [
  { value: 'unpaid', label: 'Chưa thanh toán' },
  { value: 'deposit', label: 'Đã cọc' },
  { value: 'paid', label: 'Đã thanh toán' },
]

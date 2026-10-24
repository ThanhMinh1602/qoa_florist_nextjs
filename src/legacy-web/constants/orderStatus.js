export const ORDER_STATUS_LABELS = {
  pending: { label: 'Mới', className: 'bg-amber-50 text-amber-700 ring-amber-100' },
  waiting_stock: { label: 'Đang đợi hàng', className: 'bg-blue-50 text-blue-700 ring-blue-100' },
  arranging: { label: 'Đang cắm', className: 'bg-orange-50 text-orange-700 ring-orange-100' },
  ready: { label: 'Sẵn sàng', className: 'bg-primary-container/15 text-primary ring-primary/20' },
  done: { label: 'Hoàn thành', className: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  cancelled: { label: 'Đơn bị hủy', className: 'bg-zinc-100 text-zinc-700 ring-zinc-200' },
  // Đơn cũ trước khi đổi trạng thái
  reviewed: { label: 'Đang cắm', className: 'bg-orange-50 text-orange-700 ring-orange-100' },
}

/** Trạng thái chọn được trên UI (không gồm legacy reviewed) */
export const ORDER_STATUS_OPTIONS = [
  { value: 'pending', label: 'Mới' },
  { value: 'waiting_stock', label: 'Đang đợi hàng' },
  { value: 'arranging', label: 'Đang cắm' },
  { value: 'ready', label: 'Sẵn sàng' },
  { value: 'done', label: 'Hoàn thành' },
  { value: 'cancelled', label: 'Đơn bị hủy' },
]

export const ORDER_STATUS_VALUES = ORDER_STATUS_OPTIONS.map((item) => item.value)

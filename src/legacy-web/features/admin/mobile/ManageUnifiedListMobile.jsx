import { useEffect, useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import {
  SHIPPING_STATUS_META,
} from '../../../constants/customRequestDefaults'
import { ORDER_STATUS_LABELS } from '../../../constants/orderStatus'
import OrderStatusOptions from '../components/OrderStatusOptions'
import ShippingStatusOptions from '../components/ShippingStatusOptions'
import { formatMoney } from '../../../utils/money'
import { getOrderDeliveryTone, ORDER_DELIVERY_ROW_CLASS } from '../../../utils/orderDeliveryTone'
import { formatShipDate } from '../components/ManageUnifiedTable'
import OrderCardCopyFields from '../components/OrderCardCopyFields'
import { copyText } from '../../../utils/copyText'

function ManageUnifiedListMobile({
  items,
  selectedIds = [],
  onToggleSelect,
  onSelect,
  onDelete,
  onShippingStatusChange,
  onOrderStatusChange,
  busy = false,
  updatingId = null,
  emptyLabel = 'Chưa có đơn',
}) {
  const selectionMode = selectedIds.length > 0
  const [copyFeedback, setCopyFeedback] = useState('')

  useEffect(() => {
    if (!copyFeedback) return undefined
    const timer = window.setTimeout(() => setCopyFeedback(''), 3000)
    return () => window.clearTimeout(timer)
  }, [copyFeedback])

  async function handleCopyField(value, label) {
    const copied = await copyText(value)
    setCopyFeedback(copied
      ? `Đã sao chép ${label.toLowerCase()}`
      : 'Không thể sao chép. Hãy kiểm tra quyền truy cập clipboard.')
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-outline-variant/40 px-3 py-8 text-center text-xs text-on-surface-variant">
        {emptyLabel}
      </div>
    )
  }

  return (
    <>
    <div className="divide-y divide-outline-variant/20 overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest">
      {items.map((item) => {
        const shipKey = item.shippingStatus || 'pending'
        const shipMeta = SHIPPING_STATUS_META[shipKey] ?? SHIPPING_STATUS_META.pending
        const orderKey = item.status || 'pending'
        const orderMeta = ORDER_STATUS_LABELS[orderKey] ?? ORDER_STATUS_LABELS.pending
        const rowTone = getOrderDeliveryTone(item)
        const checked = selectedIds.includes(item.id)
        const itemActionLabel = selectionMode ? (checked ? 'Bỏ chọn' : 'Chọn') : 'Xem chi tiết'
        const isRowUpdating = updatingId === item.id

        return (
          <div
            key={`${item.kind}-${item.id}`}
            className={`px-2.5 py-2 transition-colors ${ORDER_DELIVERY_ROW_CLASS[rowTone]} ${selectionMode ? 'cursor-pointer' : ''} ${checked ? 'ring-2 ring-inset ring-primary/60' : ''}`}
            onClick={selectionMode ? () => { if (!busy) onSelect(item) } : undefined}
            onKeyDown={selectionMode ? (event) => {
              if (event.target !== event.currentTarget || busy) return
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(item)
              }
            } : undefined}
            tabIndex={selectionMode ? 0 : undefined}
            aria-label={selectionMode ? `${itemActionLabel} đơn ${item.code}` : undefined}
          >
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={checked}
                disabled={busy}
                onClick={(event) => event.stopPropagation()}
                onChange={() => onToggleSelect?.(item.id)}
                className="mt-1 h-3.5 w-3.5 rounded border-outline-variant"
                aria-label={`Chọn ${item.code}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={selectionMode ? undefined : () => onSelect(item)}
                    className="min-w-0 flex-1 text-left"
                    aria-label={`${itemActionLabel} đơn ${item.code}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold text-on-surface">
                        {item.primaryName}
                      </p>
                      <p className="shrink-0 text-sm font-semibold text-primary">
                        {formatMoney(item.subtotal)}
                      </p>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                      Giao: {formatShipDate(item.neededDate)}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-outline">{item.productsLine}</p>
                    <p className="mt-0.5 text-[10px] text-on-surface-variant">
                      Cọc {formatMoney(item.deposit)} · Ship {formatMoney(item.shippingFee)} · COD{' '}
                      {formatMoney(item.codAmount)}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(event) => { event.stopPropagation(); onDelete?.(item) }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-red-600 hover:bg-red-50 disabled:opacity-50"
                    aria-label="Xóa"
                  >
                    <MaterialIcon name="delete" className="text-[1.05rem]" />
                  </button>
                </div>
                <div className="mt-1.5">
                  <OrderCardCopyFields item={item} onCopy={handleCopyField} />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-end gap-1">
                  <select
                    value={orderKey}
                    disabled={busy || isRowUpdating}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => onOrderStatusChange?.(item.id, event.target.value)}
                    aria-label="Trạng thái làm hàng"
                    className={`max-w-[6.5rem] rounded border-0 px-1.5 py-0.5 text-[10px] font-medium leading-tight outline-none ring-1 focus:ring-1 focus:ring-primary/20 disabled:opacity-60 ${orderMeta.className}`}
                  >
                    <OrderStatusOptions />
                  </select>
                  <select
                    value={shipKey}
                    disabled={busy || isRowUpdating}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => onShippingStatusChange?.(item.id, event.target.value)}
                    aria-label="Trạng thái giao hàng"
                    className={`max-w-[5.75rem] rounded border-0 px-1.5 py-0.5 text-[10px] font-medium leading-tight outline-none focus:ring-1 focus:ring-primary/20 disabled:opacity-60 ${shipMeta.className}`}
                  >
                    <ShippingStatusOptions />
                  </select>
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
    {copyFeedback ? (
      <div role="status" className="fixed bottom-5 right-5 z-[110] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-emerald-950 px-4 py-3 text-sm text-white shadow-xl">{copyFeedback}</div>
    ) : null}
    </>
  )
}

export default ManageUnifiedListMobile

export function ManageUnifiedListMobileSkeleton({ rows = 8 }) {
  return (
    <div className="divide-y divide-outline-variant/20 overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="px-2.5 py-2.5">
          <div className="flex items-start gap-2">
            <div className="img-shimmer mt-1 h-3.5 w-3.5 shrink-0 rounded" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="img-shimmer h-4 w-32 max-w-[55%] rounded" />
                    <div className="img-shimmer h-4 w-16 shrink-0 rounded" />
                  </div>
                  <div className="img-shimmer h-3 w-44 max-w-[75%] rounded" />
                  <div className="img-shimmer h-3 w-52 max-w-[85%] rounded" />
                  <div className="img-shimmer h-3 w-40 max-w-[70%] rounded" />
                </div>
                <div className="img-shimmer h-6 w-6 shrink-0 rounded-md" />
              </div>
              <div className="flex justify-end">
                <div className="img-shimmer h-5 w-[4.5rem] rounded" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

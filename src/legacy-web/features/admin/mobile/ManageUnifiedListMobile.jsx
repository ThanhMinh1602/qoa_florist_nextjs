import { useEffect, useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { EmptyState, MoneyText } from '../../../components/ui'
import OrderStatusOptions from '../components/OrderStatusOptions'
import ShippingStatusOptions from '../components/ShippingStatusOptions'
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
      <div className="rounded-2xl border border-line bg-surface-container-lowest">
        <EmptyState icon="receipt_long" title={emptyLabel} />
      </div>
    )
  }

  return (
    <>
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-container-lowest shadow-card">
      {items.map((item) => {
        const shipKey = item.shippingStatus || 'pending'
        const orderKey = item.status || 'pending'
        const rowTone = getOrderDeliveryTone(item)
        const checked = selectedIds.includes(item.id)
        const itemActionLabel = selectionMode ? (checked ? 'Bỏ chọn' : 'Chọn') : 'Xem chi tiết'
        const isRowUpdating = updatingId === item.id

        return (
          <div
            key={`${item.kind}-${item.id}`}
            className={`px-3 py-3 transition-colors ${ORDER_DELIVERY_ROW_CLASS[rowTone]} ${selectionMode ? 'cursor-pointer' : ''} ${checked ? 'ring-2 ring-inset ring-primary/60' : ''}`}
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
                className="mt-1 h-5 w-5 rounded accent-primary"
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
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-primary">
                        <MoneyText value={item.subtotal} />
                      </p>
                    </div>
                    <p className="mt-0.5 truncate text-[13px] text-rose">
                      Giao: {formatShipDate(item.neededDate)}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[13px] text-on-surface-variant">{item.productsLine}</p>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      Cọc <MoneyText value={item.deposit} /> · Ship <MoneyText value={item.shippingFee} /> ·{' '}
                      {item.codAmount < 0 ? 'Hoàn khách' : 'COD'} <MoneyText value={item.codAmount} />
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(event) => { event.stopPropagation(); onDelete?.(item) }}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-danger hover:bg-danger-soft disabled:opacity-50"
                    aria-label="Xóa"
                  >
                    <MaterialIcon name="delete" className="text-[1.25rem]" />
                  </button>
                </div>
                <div className="mt-1.5">
                  <OrderCardCopyFields item={item} onCopy={handleCopyField} />
                </div>
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  <select
                    value={orderKey}
                    disabled={busy || isRowUpdating}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => onOrderStatusChange?.(item.id, event.target.value)}
                    aria-label="Trạng thái làm hàng"
                    className="h-9 max-w-[8rem] rounded-lg border border-line-strong bg-surface-container-lowest px-2 text-xs font-medium text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12 disabled:opacity-60"
                  >
                    <OrderStatusOptions />
                  </select>
                  <select
                    value={shipKey}
                    disabled={busy || isRowUpdating}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => onShippingStatusChange?.(item.id, event.target.value)}
                    aria-label="Trạng thái giao hàng"
                    className="h-9 max-w-[8rem] rounded-lg border border-line-strong bg-surface-container-lowest px-2 text-xs font-medium text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12 disabled:opacity-60"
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
      <div role="status" className="fixed bottom-5 right-5 z-[110] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-on-surface px-4 py-3 text-sm text-surface shadow-modal">{copyFeedback}</div>
    ) : null}
    </>
  )
}

export default ManageUnifiedListMobile

export function ManageUnifiedListMobileSkeleton({ rows = 8 }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-container-lowest shadow-card">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="px-3 py-3">
          <div className="flex items-start gap-2">
            <div className="img-shimmer mt-1 h-5 w-5 shrink-0 rounded" />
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

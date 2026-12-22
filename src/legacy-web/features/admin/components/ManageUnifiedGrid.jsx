import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { EmptyState, MoneyText } from '../../../components/ui'
import OrderStatusOptions from './OrderStatusOptions'
import ShippingStatusOptions from './ShippingStatusOptions'
import { buildCustomerOrderSummary } from '../../../utils/customerOrderSummary'
import { getOrderDeliveryTone } from '../../../utils/orderDeliveryTone'
import { copyText } from '../../../utils/copyText'
import { formatShipDate } from './ManageUnifiedTable'
import OrderCardCopyFields from './OrderCardCopyFields'

const cardTone = {
  default: 'border-line bg-surface-container-lowest',
  delivered: 'border-success/25 bg-success-soft/50',
  returned: 'border-line bg-surface-container/60',
  cancelled: 'border-line bg-surface-container/60',
  failed: 'border-danger/25 bg-danger-soft/60',
  late: 'border-danger/25 bg-danger-soft/60',
  soon: 'border-warning/25 bg-warning-soft/60',
}

function ManageUnifiedGrid({
  items, selectedIds = [], onToggleSelect, onSelect, onDelete, onShippingStatusChange, onOrderStatusChange,
  busy = false, updatingId = null, emptyLabel = 'Chưa có đơn',
}) {
  const selectionMode = selectedIds.length > 0
  const [copyFeedback, setCopyFeedback] = useState('')
  const [openMenu, setOpenMenu] = useState(null)
  const menuRef = useRef(null)
  const currentItem = openMenu ? items.find((item) => item.id === openMenu.id) : null

  useEffect(() => {
    if (!openMenu) return undefined
    function closeOnOutside(event) {
      if (!menuRef.current?.contains(event.target)) setOpenMenu(null)
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') setOpenMenu(null)
    }
    function closeOnScroll() { setOpenMenu(null) }
    document.addEventListener('pointerdown', closeOnOutside)
    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('scroll', closeOnScroll, true)
    window.addEventListener('resize', closeOnScroll)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('scroll', closeOnScroll, true)
      window.removeEventListener('resize', closeOnScroll)
    }
  }, [openMenu])

  useEffect(() => {
    if (!copyFeedback) return undefined
    const timer = window.setTimeout(() => setCopyFeedback(''), 3000)
    return () => window.clearTimeout(timer)
  }, [copyFeedback])

  async function handleCopy(item) {
    setOpenMenu(null)
    const copied = await copyText(buildCustomerOrderSummary(item))
    setCopyFeedback(copied
      ? `Đã sao chép xác nhận đơn ${item.code}`
      : 'Không thể sao chép. Hãy kiểm tra quyền truy cập clipboard.')
  }

  async function handleCopyField(value, label) {
    const copied = await copyText(value)
    setCopyFeedback(copied
      ? `Đã sao chép ${label.toLowerCase()}`
      : 'Không thể sao chép. Hãy kiểm tra quyền truy cập clipboard.')
  }

  function toggleMenu(event, id) {
    event.stopPropagation()
    if (openMenu?.id === id) {
      setOpenMenu(null)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const top = rect.bottom + 8 + 270 > window.innerHeight
      ? Math.max(8, rect.top - 270)
      : rect.bottom + 8
    setOpenMenu({
      id,
      top,
      left: Math.max(8, Math.min(window.innerWidth - 248, rect.right - 240)),
    })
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
      <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {items.map((item) => {
          const tone = getOrderDeliveryTone(item)
          const extras = item.addOnItems?.map((extra) => {
            const name = String(extra.name || '').trim()
            if (!name) return ''
            const qty = Math.max(1, Number(extra.quantity) || 1)
            return qty > 1 ? `${name} ×${qty}` : name
          }).filter(Boolean).join(', ')
          const isSelected = selectedIds.includes(item.id)
          const itemActionLabel = selectionMode ? (isSelected ? 'Bỏ chọn' : 'Chọn') : 'Xem chi tiết'
          return (
            <article
              key={`${item.kind}-${item.id}`}
              className={`flex h-full min-h-40 min-w-0 flex-col rounded-2xl border p-3 shadow-card transition-[background-color,border-color,box-shadow] duration-200 hover:shadow-pop ${cardTone[tone] || cardTone.default} ${selectionMode ? 'cursor-pointer' : ''} ${isSelected ? 'ring-2 ring-primary/60' : ''}`}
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
              <div className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={busy}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => onToggleSelect?.(item.id)}
                  className="mt-1.5 h-4 w-4 shrink-0 rounded accent-primary"
                  aria-label={`Chọn đơn ${item.code}`}
                />
                <button type="button" onClick={selectionMode ? undefined : () => onSelect(item)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold text-on-surface" title={item.primaryName}>{item.primaryName || 'Khách'}</span>
                </button>
                <button type="button" onClick={(event) => { event.stopPropagation(); void handleCopy(item) }} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-primary hover:bg-surface-container" aria-label={`Sao chép xác nhận đơn ${item.code}`} title="Sao chép xác nhận đơn">
                  <MaterialIcon name="content_copy" className="text-base" />
                </button>
                <button type="button" onClick={(event) => toggleMenu(event, item.id)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-primary hover:bg-surface-container" aria-label={`Thao tác đơn ${item.code}`} title="Thao tác đơn" aria-haspopup="dialog" aria-expanded={openMenu?.id === item.id}>
                  <MaterialIcon name="more_vert" className="text-lg" />
                </button>
              </div>

              <div className="mt-1.5">
                <OrderCardCopyFields item={item} onCopy={handleCopyField} />
              </div>

              <button type="button" onClick={selectionMode ? undefined : () => onSelect(item)} className="mb-2 mt-1.5 block w-full min-w-0 text-left" aria-label={`${itemActionLabel} đơn ${item.code}`}>
                <span className="flex items-baseline justify-between gap-1.5">
                  <span className="min-w-0 truncate text-[13px] font-semibold text-rose">Giao: {formatShipDate(item.neededDate)}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-primary"><MoneyText value={item.subtotal} /></span>
                </span>
                <span className="mt-1 block truncate text-[13px] text-on-surface" title={item.productsLine}>{item.productsLine || 'Chưa có sản phẩm'}</span>
                {item.note || extras ? (
                  <span className="mt-0.5 block truncate text-xs text-on-surface-variant" title={[item.note, extras].filter(Boolean).join(' · ')}>
                    {[item.note, extras].filter(Boolean).join(' · ')}
                  </span>
                ) : null}
              </button>

              <div className="mt-auto flex items-center justify-between gap-1.5 border-t border-line pt-2">
                <span className="min-w-0 truncate text-xs text-on-surface-variant">
                  Cọc <MoneyText value={item.deposit} /> ·{' '}
                  {item.codAmount < 0 ? 'Hoàn khách' : 'COD'} <MoneyText value={item.codAmount} />
                </span>
                <select
                  value={item.shippingStatus || 'pending'}
                  disabled={busy || updatingId === item.id}
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) => onShippingStatusChange?.(item.id, event.target.value)}
                  aria-label={`Trạng thái đơn và giao hàng ${item.code}`}
                  className="h-9 max-w-[7.5rem] shrink-0 rounded-lg border border-line-strong bg-surface-container-lowest px-2 text-xs font-medium text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12 disabled:opacity-60"
                >
                  <ShippingStatusOptions />
                </select>
              </div>
            </article>
          )
        })}
      </div>
      {openMenu && currentItem ? createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label={`Thao tác đơn ${currentItem.code}`}
          className="fixed z-[100] w-60 max-h-[min(24rem,calc(100dvh-1rem))] overflow-y-auto glass-popover rounded-xl p-2"
          style={{ top: openMenu.top, left: openMenu.left }}
          onClick={(event) => event.stopPropagation()}
        >
          <p className="truncate border-b border-line px-2 py-1.5 font-mono text-xs font-semibold text-on-surface">{currentItem.code}</p>
          {!selectionMode ? (
            <button type="button" onClick={() => { setOpenMenu(null); onSelect(currentItem) }} className="mt-1 flex w-full items-center gap-2 min-h-10 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container">
              <MaterialIcon name="open_in_new" className="text-lg" /> Xem chi tiết
            </button>
          ) : null}
          <button type="button" onClick={() => void handleCopy(currentItem)} className="flex w-full items-center gap-2 min-h-10 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container">
            <MaterialIcon name="content_copy" className="text-lg" /> Sao chép xác nhận đơn
          </button>
          <button type="button" onClick={() => { onToggleSelect?.(currentItem.id); setOpenMenu(null) }} className="flex w-full items-center gap-2 min-h-10 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container">
            <MaterialIcon name={selectedIds.includes(currentItem.id) ? 'check_box' : 'check_box_outline_blank'} className="text-lg" />
            {selectedIds.includes(currentItem.id) ? 'Bỏ chọn' : 'Chọn đơn'}
          </button>
          <label className="mt-2 block border-t border-line px-2 pt-2 text-[13px] font-medium text-on-surface-variant">
            Trạng thái làm hàng
            <select value={currentItem.status || 'pending'} disabled={busy || updatingId === currentItem.id} onChange={(event) => { onOrderStatusChange?.(currentItem.id, event.target.value); setOpenMenu(null) }} className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-2 text-sm text-on-surface">
              <OrderStatusOptions />
            </select>
          </label>
          <label className="mt-2 block px-2 text-[13px] font-medium text-on-surface-variant">
            Trạng thái giao hàng
            <select value={currentItem.shippingStatus || 'pending'} disabled={busy || updatingId === currentItem.id} onChange={(event) => { onShippingStatusChange?.(currentItem.id, event.target.value); setOpenMenu(null) }} className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-2 text-sm text-on-surface">
              <ShippingStatusOptions />
            </select>
          </label>
          <button type="button" disabled={busy} onClick={() => { setOpenMenu(null); onDelete?.(currentItem) }} className="mt-2 flex w-full items-center gap-2 rounded-lg border-t border-line px-2 py-2 text-left text-sm text-danger hover:bg-danger-soft disabled:opacity-50">
            <MaterialIcon name="delete" className="text-lg" /> Xóa đơn
          </button>
        </div>, document.body,
      ) : null}
      {copyFeedback ? (
        <div role="status" className="fixed bottom-5 right-5 z-[110] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-on-surface px-4 py-3 text-sm text-surface shadow-modal">{copyFeedback}</div>
      ) : null}
    </>
  )
}

export default ManageUnifiedGrid

export function ManageUnifiedGridSkeleton({ cards = 12 }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className="min-h-40 space-y-2 rounded-2xl border border-line bg-surface-container-lowest p-3">
          <div className="img-shimmer h-3 w-20 rounded" />
          <div className="img-shimmer h-4 w-2/3 rounded" />
          <div className="img-shimmer h-3 w-full rounded" />
          <div className="img-shimmer h-3 w-4/5 rounded" />
          <div className="img-shimmer h-5 w-1/2 rounded" />
        </div>
      ))}
    </div>
  )
}

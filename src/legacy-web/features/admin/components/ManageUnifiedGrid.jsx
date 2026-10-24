import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { SHIPPING_STATUS_META } from '../../../constants/customRequestDefaults'
import OrderStatusOptions from './OrderStatusOptions'
import ShippingStatusOptions from './ShippingStatusOptions'
import { buildCustomerOrderSummary } from '../../../utils/customerOrderSummary'
import { getOrderDeliveryTone } from '../../../utils/orderDeliveryTone'
import { formatMoney } from '../../../utils/money'
import { formatShipDate } from './ManageUnifiedTable'

const cardTone = {
  default: 'border-outline-variant/30 bg-surface-container-lowest',
  delivered: 'border-emerald-200 bg-emerald-50/80',
  late: 'border-rose-200 bg-rose-50/90',
  soon: 'border-amber-200 bg-amber-50/90',
}

async function copyText(text) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    try {
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.left = '-9999px'
      document.body.appendChild(area)
      area.select()
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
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
    return <div className="rounded-xl border border-dashed border-outline-variant/40 px-6 py-14 text-center text-sm text-on-surface-variant">{emptyLabel}</div>
  }

  return (
    <>
      <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {items.map((item) => {
          const tone = getOrderDeliveryTone(item)
          const shippingStatus = SHIPPING_STATUS_META[item.shippingStatus] ?? SHIPPING_STATUS_META.pending
          const extras = item.addOnItems?.map((extra) => extra.name).filter(Boolean).join(', ')
          const isSelected = selectedIds.includes(item.id)
          const itemActionLabel = selectionMode ? (isSelected ? 'Bỏ chọn' : 'Chọn') : 'Xem chi tiết'
          return (
            <article
              key={`${item.kind}-${item.id}`}
              className={`flex h-full min-h-40 min-w-0 flex-col rounded-xl border p-2.5 shadow-sm transition-[background-color,border-color,box-shadow] duration-200 hover:shadow-md ${cardTone[tone]} ${selectionMode ? 'cursor-pointer' : ''} ${isSelected ? 'ring-2 ring-primary/60' : ''}`}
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
                  className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-outline-variant"
                  aria-label={`Chọn đơn ${item.code}`}
                />
                <button type="button" onClick={selectionMode ? undefined : () => onSelect(item)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-mono text-[10px] text-on-surface-variant">{item.code}</span>
                  <span className="block truncate text-xs font-semibold text-on-surface" title={item.primaryName}>{item.primaryName || 'Khách'}</span>
                </button>
                <button type="button" onClick={(event) => { event.stopPropagation(); void handleCopy(item) }} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-primary hover:bg-primary/10" aria-label={`Sao chép xác nhận đơn ${item.code}`} title="Sao chép xác nhận đơn">
                  <MaterialIcon name="content_copy" className="text-base" />
                </button>
                <button type="button" onClick={(event) => toggleMenu(event, item.id)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-primary hover:bg-primary/10" aria-label={`Thao tác đơn ${item.code}`} title="Thao tác đơn" aria-haspopup="dialog" aria-expanded={openMenu?.id === item.id}>
                  <MaterialIcon name="more_vert" className="text-lg" />
                </button>
              </div>

              <button type="button" onClick={selectionMode ? undefined : () => onSelect(item)} className="mb-2 mt-1.5 block w-full min-w-0 text-left" aria-label={`${itemActionLabel} đơn ${item.code}`}>
                <span className="flex items-baseline justify-between gap-1.5">
                  <span className="min-w-0 truncate text-[11px] font-semibold text-rose-700">Giao: {formatShipDate(item.neededDate)}</span>
                  <span className="shrink-0 text-xs font-bold tabular-nums text-primary">{formatMoney(item.subtotal)}</span>
                </span>
                <span className="mt-1 block truncate text-[11px] text-on-surface" title={item.productsLine}>{item.productsLine || 'Chưa có sản phẩm'}</span>
                {item.note || extras ? (
                  <span className="mt-0.5 block truncate text-[10px] text-on-surface-variant" title={[item.note, extras].filter(Boolean).join(' · ')}>
                    {[item.note, extras].filter(Boolean).join(' · ')}
                  </span>
                ) : null}
              </button>

              <div className="mt-auto flex items-center justify-between gap-1.5 border-t border-outline-variant/20 pt-1.5">
                <span className="truncate text-[10px] text-on-surface-variant">Cọc {formatMoney(item.deposit)}</span>
                <select
                  value={item.shippingStatus || 'pending'}
                  disabled={busy || updatingId === item.id}
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) => onShippingStatusChange?.(item.id, event.target.value)}
                  aria-label={`Trạng thái đơn và giao hàng ${item.code}`}
                  className={`max-w-[7rem] rounded-md border-0 px-1.5 py-0.5 text-[10px] font-medium outline-none focus:ring-1 focus:ring-primary/30 disabled:opacity-60 ${shippingStatus.className}`}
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
          className="fixed z-[100] w-60 max-h-[min(24rem,calc(100dvh-1rem))] overflow-y-auto rounded-xl border border-outline-variant/30 bg-white p-2 shadow-xl"
          style={{ top: openMenu.top, left: openMenu.left }}
          onClick={(event) => event.stopPropagation()}
        >
          <p className="truncate border-b border-outline-variant/20 px-2 py-1.5 font-mono text-xs font-semibold text-on-surface">{currentItem.code}</p>
          {!selectionMode ? (
            <button type="button" onClick={() => { setOpenMenu(null); onSelect(currentItem) }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container-low">
              <MaterialIcon name="open_in_new" className="text-lg" /> Xem chi tiết
            </button>
          ) : null}
          <button type="button" onClick={() => void handleCopy(currentItem)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container-low">
            <MaterialIcon name="content_copy" className="text-lg" /> Sao chép xác nhận đơn
          </button>
          <button type="button" onClick={() => { onToggleSelect?.(currentItem.id); setOpenMenu(null) }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container-low">
            <MaterialIcon name={selectedIds.includes(currentItem.id) ? 'check_box' : 'check_box_outline_blank'} className="text-lg" />
            {selectedIds.includes(currentItem.id) ? 'Bỏ chọn' : 'Chọn đơn'}
          </button>
          <label className="mt-2 block border-t border-outline-variant/20 px-2 pt-2 text-xs font-medium text-on-surface-variant">
            Trạng thái làm hàng
            <select value={currentItem.status || 'pending'} disabled={busy || updatingId === currentItem.id} onChange={(event) => { onOrderStatusChange?.(currentItem.id, event.target.value); setOpenMenu(null) }} className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-sm text-on-surface">
              <OrderStatusOptions />
            </select>
          </label>
          <label className="mt-2 block px-2 text-xs font-medium text-on-surface-variant">
            Trạng thái giao hàng
            <select value={currentItem.shippingStatus || 'pending'} disabled={busy || updatingId === currentItem.id} onChange={(event) => { onShippingStatusChange?.(currentItem.id, event.target.value); setOpenMenu(null) }} className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-sm text-on-surface">
              <ShippingStatusOptions />
            </select>
          </label>
          <button type="button" disabled={busy} onClick={() => { setOpenMenu(null); onDelete?.(currentItem) }} className="mt-2 flex w-full items-center gap-2 rounded-lg border-t border-outline-variant/20 px-2 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-50">
            <MaterialIcon name="delete" className="text-lg" /> Xóa đơn
          </button>
        </div>, document.body,
      ) : null}
      {copyFeedback ? (
        <div role="status" className="fixed bottom-5 right-5 z-[110] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-emerald-950 px-4 py-3 text-sm text-white shadow-xl">{copyFeedback}</div>
      ) : null}
    </>
  )
}

export default ManageUnifiedGrid

export function ManageUnifiedGridSkeleton({ cards = 12 }) {
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className="min-h-40 space-y-2 rounded-xl border border-outline-variant/25 bg-surface-container-lowest p-2.5">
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

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { SHIPPING_STATUS_META } from '../../../constants/customRequestDefaults'
import { ORDER_STATUS_LABELS } from '../../../constants/orderStatus'
import OrderStatusOptions from './OrderStatusOptions'
import ShippingStatusOptions from './ShippingStatusOptions'
import { formatViDate } from '../../../utils/dateFormat'
import { formatMoney, toDateInputValue } from '../../../utils/money'
import { buildCustomerOrderSummary } from '../../../utils/customerOrderSummary'
import { getOrderDeliveryTone, ORDER_DELIVERY_ROW_CLASS } from '../../../utils/orderDeliveryTone'

function formatShipDate(value) {
  return formatViDate(value) || (value ? String(value) : '—')
}

const columns = [
  ['STT', '4%'],
  ['Lịch giao', '13%'],
  ['Khách hàng', '21%'],
  ['Sản phẩm', '19%'],
  ['Note', '10%'],
  ['Tổng SP', '7%'],
  ['Yêu cầu thêm', '7%'],
  ['Tổng đơn', '7%'],
  ['Cọc / CK', '7%'],
  ['Thao tác', '5%'],
]
const th = 'min-w-0 border-b border-emerald-800/20 bg-[#b7dfca] px-1.5 py-2.5 text-[11px] font-semibold leading-tight text-emerald-950'
const td = 'min-w-0 px-1.5 py-2.5 align-top text-xs leading-snug text-on-surface'
const moneyCell = `${td} break-all text-right text-[11px] font-medium tabular-nums`
const moneyColumnIndexes = new Set([5, 6, 7, 8])

function TableColumns() {
  return <colgroup>{columns.map(([label, width]) => <col key={label} style={{ width }} />)}</colgroup>
}

function TableHead({ allSelected = false, onToggleSelectAll, selectable = false }) {
  return (
    <thead>
      <tr>
        {columns.map(([label], index) => (
          <th key={label} scope="col" className={`${th} ${index === 0 || index === 9 ? 'text-center' : moneyColumnIndexes.has(index) ? 'text-right text-[10px]' : 'text-left'}`}>
            {index === 9 && selectable ? (
              <div className="flex flex-col items-center gap-1">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(event) => onToggleSelectAll?.(event.target.checked)}
                  className="h-4 w-4 rounded border-emerald-800/40"
                  aria-label="Chọn tất cả đơn trên trang"
                  title="Chọn tất cả đơn trên trang"
                />
              </div>
            ) : label}
          </th>
        ))}
      </tr>
    </thead>
  )
}

export function ManageUnifiedTableHeader({ items = [], selectedIds = [], onToggleSelectAll, selectable = true }) {
  const allSelected = items.length > 0 && items.every((item) => selectedIds.includes(item.id))
  return (
    <div className="w-full min-w-0 overflow-hidden rounded-t-xl border border-b-0 border-outline-variant/25 bg-surface-container-lowest shadow-sm">
      <table className="w-full table-fixed border-collapse text-left">
        <TableColumns />
        <TableHead allSelected={allSelected} onToggleSelectAll={onToggleSelectAll} selectable={selectable} />
      </table>
    </div>
  )
}

function ManageUnifiedTable({
  items, startIndex = 1, selectedIds = [], onToggleSelect,
  onSelect, onDelete, onShippingStatusChange, onOrderStatusChange,
  busy = false, updatingId = null, emptyLabel = 'Chưa có đơn',
}) {
  const [openMenu, setOpenMenu] = useState(null)
  const [copyFeedback, setCopyFeedback] = useState('')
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

  async function copyOrder(item) {
    setOpenMenu(null)
    const content = buildCustomerOrderSummary(item)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(content)
      setCopyFeedback(`Đã sao chép xác nhận đơn ${item.code}`)
    } catch {
      let copied = false
      const area = document.createElement('textarea')
      try {
        area.value = content
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.left = '-9999px'
        document.body.appendChild(area)
        area.select()
        copied = document.execCommand('copy')
      } catch {
        // Browser có thể chặn cả cách sao chép dự phòng.
      } finally {
        area.remove()
      }
      setCopyFeedback(copied
        ? `Đã sao chép xác nhận đơn ${item.code}`
        : 'Không thể sao chép. Hãy kiểm tra quyền truy cập clipboard.')
    }
  }

  function toggleMenu(event, id) {
    event.stopPropagation()
    if (openMenu?.id === id) {
      setOpenMenu(null)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const top = rect.bottom + 8 + 300 > window.innerHeight
      ? Math.max(8, rect.top - 300)
      : rect.bottom + 8
    setOpenMenu({
      id,
      top,
      left: Math.max(8, Math.min(window.innerWidth - 248, rect.right - 240)),
    })
  }

  const selectionMode = selectedIds.length > 0

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-outline-variant/40 px-6 py-14 text-center text-sm text-on-surface-variant">
        {emptyLabel}
      </div>
    )
  }
  return (
    <>
      <div className="w-full min-w-0 rounded-b-xl border border-t-0 border-outline-variant/25 bg-surface-container-lowest shadow-sm">
        <table className="w-full table-fixed border-collapse text-left">
          <TableColumns />
          <tbody className="divide-y divide-outline-variant/20">
            {items.map((item, index) => {
              const shippingStatus = SHIPPING_STATUS_META[item.shippingStatus] ?? SHIPPING_STATUS_META.pending
              const orderStatus = ORDER_STATUS_LABELS[item.status] ?? ORDER_STATUS_LABELS.pending
              const rowTone = getOrderDeliveryTone(item)
              const productNotes = item.items?.filter((product) => product.note)
              const isSelected = selectedIds.includes(item.id)
              return (
                <tr
                  key={`${item.kind}-${item.id}`}
                  className={`cursor-pointer transition-colors ${ORDER_DELIVERY_ROW_CLASS[rowTone]}`}
                  onClick={() => onSelect(item)}
                  aria-selected={selectionMode ? isSelected : undefined}
                  title={selectionMode ? `${isSelected ? 'Bỏ chọn' : 'Chọn'} đơn ${item.code}` : `Mở đơn ${item.code}`}
                >
                  <td className={`${td} text-center font-semibold tabular-nums`}>{startIndex + index}</td>
                  <td className={td}>
                    <p className="font-semibold text-rose-700">Cần: {formatShipDate(item.neededDate)}</p>
                    <p className="mt-0.5 text-sky-700">Ship: {formatShipDate(item.shipTime)}</p>
                    <p className="mt-0.5 text-on-surface-variant">Đặt: {formatShipDate(item.orderDate)}</p>
                    <div className="mt-1 flex max-w-full flex-wrap gap-1">
                      <span className={`inline-block max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] ring-1 ${orderStatus.className}`}>
                        {orderStatus.label}
                      </span>
                      <span className={`inline-block max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] ${shippingStatus.className}`}>
                        {shippingStatus.label}
                      </span>
                    </div>
                  </td>
                  <td className={td}>
                    <p className="break-words font-semibold">{item.primaryName || '—'}</p>
                    {item.secondaryPhone ? <p className="mt-0.5 break-all text-on-surface-variant">{item.secondaryPhone}</p> : null}
                    {item.addressLine ? <p className="mt-1 line-clamp-3 break-words text-[11px] text-outline" title={item.addressLine}>{item.addressLine}</p> : null}
                  </td>
                  <td className={td}>
                    {item.items?.length ? item.items.map((product, productIndex) => (
                      <p key={`${product.productId || product.productName}-${productIndex}`} className="mb-1 break-words last:mb-0">
                        <span className="font-medium">{product.productName || 'Sản phẩm'}</span>
                        <span className="text-on-surface-variant"> ×{product.quantity || 1}{product.color ? ` · ${product.color}` : ''}</span>
                      </p>
                    )) : <span>—</span>}
                  </td>
                  <td className={td}>
                    <p className="line-clamp-3 break-words" title={item.note || ''}>{item.note || '—'}</p>
                    {productNotes?.length ? (
                      <p className="mt-1 line-clamp-2 break-words text-[10px] text-outline" title={productNotes.map((product) => product.note).join('; ')}>
                        {productNotes.map((product) => product.note).join('; ')}
                      </p>
                    ) : null}
                  </td>
                  <td className={moneyCell}>{formatMoney(item.productsTotal)}</td>
                  <td className={moneyCell}>
                    {formatMoney(item.addOnAmount)}
                    {item.addOnItems?.length ? (
                      <div className="mt-1 break-words text-[10px] font-normal text-outline">
                        {item.addOnItems.map((extra, extraIndex) => {
                          const qty = Math.max(1, Number(extra.quantity) || 1)
                          return (
                            <p key={`${extra.name}-${extraIndex}`}>
                              {extra.name}{qty > 1 ? ` ×${qty}` : ''}
                            </p>
                          )
                        })}
                      </div>
                    ) : null}
                  </td>
                  <td className={`${moneyCell} font-bold text-primary`}>{formatMoney(item.subtotal)}</td>
                  <td className={moneyCell}>{formatMoney(item.deposit)}</td>
                  <td className={`${td} text-center`}>
                    {selectionMode ? (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={busy}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => onToggleSelect?.(item.id)}
                        className="h-4 w-4 rounded border-outline-variant accent-primary"
                        aria-label={`Chọn đơn ${item.code}`}
                        title={isSelected ? `Bỏ chọn ${item.code}` : `Chọn đơn ${item.code}`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={(event) => toggleMenu(event, item.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-primary hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        title={`Thao tác đơn ${item.code}`}
                        aria-label={`Thao tác đơn ${item.code}`}
                        aria-haspopup="dialog"
                        aria-expanded={openMenu?.id === item.id}
                      >
                        <MaterialIcon name="more_vert" className="text-xl" />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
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
          <button
            type="button"
            onClick={() => { setOpenMenu(null); onSelect(currentItem) }}
            className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container-low"
          >
            <MaterialIcon name="open_in_new" className="text-lg" /> Xem chi tiết
          </button>
          <button
            type="button"
            onClick={() => void copyOrder(currentItem)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container-low"
          >
            <MaterialIcon name="content_copy" className="text-lg" /> Sao chép xác nhận đơn
          </button>
          <button
            type="button"
            aria-pressed={selectedIds.includes(currentItem.id)}
            onClick={() => {
              if (!selectedIds.includes(currentItem.id)) onToggleSelect?.(currentItem.id)
              setOpenMenu(null)
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-container-low"
          >
            <MaterialIcon name="check_box_outline_blank" className="text-lg" />
            Chọn đơn
          </button>
          <label className="mt-2 block border-t border-outline-variant/20 px-2 pt-2 text-xs font-medium text-on-surface-variant">
            Trạng thái làm hàng
            <select
              value={currentItem.status || 'pending'}
              disabled={busy || updatingId === currentItem.id}
              onChange={(event) => { onOrderStatusChange?.(currentItem.id, event.target.value); setOpenMenu(null) }}
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-sm text-on-surface"
            >
              <OrderStatusOptions />
            </select>
          </label>
          <label className="mt-2 block px-2 text-xs font-medium text-on-surface-variant">
            Trạng thái giao hàng
            <select
              value={currentItem.shippingStatus || 'pending'}
              disabled={busy || updatingId === currentItem.id}
              onChange={(event) => { onShippingStatusChange?.(currentItem.id, event.target.value); setOpenMenu(null) }}
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-sm text-on-surface"
            >
              <ShippingStatusOptions />
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setOpenMenu(null); onDelete?.(currentItem) }}
            className="mt-2 flex w-full items-center gap-2 rounded-lg border-t border-outline-variant/20 px-2 py-2 text-left text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            <MaterialIcon name="delete" className="text-lg" /> Xóa đơn
          </button>
        </div>,
        document.body,
      ) : null}
      {copyFeedback ? createPortal(
        <div role="status" className="fixed bottom-5 right-5 z-[110] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-emerald-950 px-4 py-3 text-sm text-white shadow-xl">
          {copyFeedback}
        </div>,
        document.body,
      ) : null}
    </>
  )
}

export default ManageUnifiedTable

export function ManageUnifiedTableSkeleton({ rows = 8 }) {
  return (
    <div className="w-full min-w-0 rounded-b-xl border border-t-0 border-outline-variant/25 bg-surface-container-lowest shadow-sm">
      <table className="w-full table-fixed border-collapse text-left">
        <TableColumns />
        <tbody className="divide-y divide-outline-variant/20">
          {Array.from({ length: rows }).map((_, index) => (
            <tr key={index}>
              {columns.map(([label]) => (
                <td key={label} className={td}><div className="img-shimmer h-4 w-4/5 rounded" /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export { formatShipDate, toDateInputValue }

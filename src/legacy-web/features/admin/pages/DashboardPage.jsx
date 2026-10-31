import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ViDatePicker from '../../../components/common/ViDatePicker'
import NotificationBell from '../components/NotificationBell'
import { useStatsOverview } from '../../../hooks/swr'
import { easeOut, fadeUp, staggerFast } from '../../../lib/motion'
import { formatMoney } from '../../../utils/money'
import { getInvoiceCode } from '../../../utils/invoiceCode'
import { SHIPPING_STATUS_META } from '../../../constants/customRequestDefaults'
import { isoToDmY } from '../../../utils/dateFormat'
import { filterPendingWorkProducts } from '../../../../lib/pending-work-products'
import { manageOrdersByIdsHref } from '../../../utils/orderFilters'

const EMPTY_PENDING_WORK = { totalQuantity: 0, boxQuantity: 0, addOnQuantity: 0, orderCount: 0, byDate: [] }
const EMPTY_WORK_FILTERS = { from: '', to: '', kind: 'all', q: '' }

/** Gom theo tên + màu (bỏ ghi chú) để hiện tóm tắt trên danh sách card. */
function summarizeProductsByTypeColor(products = []) {
  const map = new Map()
  for (const product of products) {
    const name = String(product.productName || 'Sản phẩm').trim() || 'Sản phẩm'
    const color = String(product.color || '').trim()
    const key = `${name}||${color}`
    const prev = map.get(key) || { productName: name, color, quantity: 0, isBox: false }
    prev.quantity += Math.max(0, Number(product.quantity) || 0)
    prev.isBox = prev.isBox || Boolean(product.isBox)
    map.set(key, prev)
  }
  return [...map.values()].sort(
    (left, right) => Number(right.isBox) - Number(left.isBox)
      || right.quantity - left.quantity
      || left.productName.localeCompare(right.productName, 'vi')
      || left.color.localeCompare(right.color, 'vi'),
  )
}

function flattenPendingProducts(byDate = []) {
  return byDate.flatMap((day) => day.products || [])
}

function TypeColorSummary({ products, title, emphasizeBoxes = false }) {
  const typeSummary = summarizeProductsByTypeColor(products)
  if (!typeSummary.length) return null
  const boxLines = typeSummary.filter((item) => item.isBox)
  const otherLines = typeSummary.filter((item) => !item.isBox)

  return (
    <div className="rounded-2xl border border-primary/10 bg-primary/[0.04] px-3 py-2.5">
      <p className="text-[11px] font-semibold text-primary">
        {title || `Cần ${typeSummary.length} loại sản phẩm`}
        {emphasizeBoxes && boxLines.length ? ` · ${boxLines.length} loại hộp` : ''}
      </p>
      {emphasizeBoxes && boxLines.length ? (
        <div className="mt-2 space-y-2">
          <div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-primary/80">Hộp</p>
            <ul className="flex flex-wrap gap-1.5">
              {boxLines.map((item) => (
                <li
                  key={`box||${item.productName}||${item.color}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] ring-1 ring-primary/20"
                >
                  <span className="truncate font-medium text-on-surface">{item.productName}</span>
                  {item.color ? (
                    <span className="shrink-0 font-medium text-primary">{item.color}</span>
                  ) : (
                    <span className="shrink-0 text-outline">chưa màu</span>
                  )}
                  <span className="shrink-0 font-bold tabular-nums text-primary">×{item.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
          {otherLines.length ? (
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                SP khác · màu
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {otherLines.map((item) => (
                  <li
                    key={`other||${item.productName}||${item.color}`}
                    className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1 text-[11px] ring-1 ring-outline-variant/20"
                  >
                    <span className="truncate font-medium text-on-surface">{item.productName}</span>
                    {item.color ? (
                      <span className="shrink-0 text-outline">{item.color}</span>
                    ) : null}
                    <span className="shrink-0 font-bold tabular-nums text-primary">×{item.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {typeSummary.map((item) => (
            <li
              key={`${item.productName}||${item.color}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1 text-[11px] ring-1 ring-outline-variant/20"
            >
              <span className="truncate font-medium text-on-surface">{item.productName}</span>
              {item.color ? (
                <span className="shrink-0 text-outline">{item.color}</span>
              ) : null}
              <span className="shrink-0 font-bold tabular-nums text-primary">×{item.quantity}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
const EMPTY_SHIP_QUEUE = {
  today: [],
  tomorrow: [],
  late: [],
  counts: { today: 0, tomorrow: 0, late: 0 },
}

const SHIP_FILTERS = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'tomorrow', label: 'Ngày mai' },
  { id: 'late', label: 'Trễ' },
]

function ShipQueueSection({ shipQueue, todayIso, tomorrowIso }) {
  const [filter, setFilter] = useState('today')
  const orders = shipQueue?.[filter] || []
  const counts = shipQueue?.counts || EMPTY_SHIP_QUEUE.counts
  const dateLabel = filter === 'tomorrow'
    ? isoToDmY(tomorrowIso)
    : filter === 'late'
      ? 'Quá hạn ngày ship'
      : isoToDmY(todayIso)
  const emptyLabel = filter === 'tomorrow'
    ? 'Ngày mai không có đơn cần giao.'
    : filter === 'late'
      ? 'Không có đơn trễ ngày ship.'
      : 'Hôm nay không có đơn cần giao.'

  return (
    <motion.section
      className="glass-card min-w-0 overflow-hidden lg:sticky lg:top-4"
      initial="hidden"
      animate="show"
      variants={fadeUp}
    >
      <div className="relative overflow-hidden bg-primary px-4 pb-3.5 pt-3.5 text-on-primary">
        <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-on-primary/10" />
        <div className="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-on-primary/5" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-on-primary/15">
                <MaterialIcon name="local_shipping" className="text-lg" />
              </span>
              <h3 className="font-display min-w-0 text-base leading-tight lg:text-lg">Đơn cần giao</h3>
            </div>
            <p className="mt-1.5 text-xs text-on-primary/80">{dateLabel}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-on-primary px-2 text-sm font-bold text-primary">
              {orders.length}
            </span>
            <Link
              to="/admin/manage"
              className="text-[11px] font-semibold text-on-primary/90 underline-offset-2 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-1.5">
          {SHIP_FILTERS.map((item) => {
            const active = filter === item.id
            const count = counts[item.id] || 0
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-xl px-2 py-2 text-center transition ${
                  active
                    ? 'bg-on-primary text-primary shadow-sm'
                    : 'bg-on-primary/12 text-on-primary hover:bg-on-primary/20'
                }`}
              >
                <span className="block text-[10px] font-semibold leading-tight">{item.label}</span>
                <span className={`mt-0.5 block text-sm font-bold tabular-nums ${active ? 'text-primary' : 'text-on-primary'}`}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {orders.length ? (
        <ul className="max-h-[32rem] space-y-2 overflow-y-auto bg-surface-container-low/40 p-2.5">
          {orders.map((order) => {
            const status = SHIPPING_STATUS_META[order.shippingStatus] ?? SHIPPING_STATUS_META.pending
            const items = Array.isArray(order.items) ? order.items : []
            const productNotes = items
              .map((item) => {
                const note = String(item.note || '').trim()
                if (!note) return ''
                return `${item.productName || 'SP'}: ${note}`
              })
              .filter(Boolean)
            const orderNote = String(order.note || '').trim()
            const deliveryNote = String(order.deliveryNote || '').trim()
            return (
              <li key={order.id} className="min-w-0">
                <Link
                  to={`/admin/orders/${order.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-3 shadow-sm transition hover:border-primary/25 hover:shadow-md focus-visible:border-primary/40"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold tracking-wide text-secondary">
                        #{getInvoiceCode(order)}
                      </span>
                      <p className="mt-0.5 truncate text-sm font-bold text-primary">
                        {order.customerName || 'Khách hàng'}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${status.className}`}>
                      {status.label}
                    </span>
                  </div>

                  {items.length ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {items.map((item, index) => (
                        <span
                          key={`${order.id}-${item.productId || item.productName}-${index}`}
                          className="inline-flex max-w-full items-center gap-1 rounded-lg bg-surface-container px-2 py-1 text-[11px] text-on-surface"
                        >
                          <span className="truncate font-medium">{item.productName || 'Sản phẩm'}</span>
                          <span className="shrink-0 tabular-nums text-on-surface-variant">
                            ×{item.quantity || 1}
                          </span>
                          {item.color ? (
                            <span className="shrink-0 text-outline">· {item.color}</span>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-outline">Chưa có sản phẩm</p>
                  )}

                  {order.deliveryAddress ? (
                    <p className="mt-2 flex items-start gap-1 text-[11px] leading-snug text-on-surface-variant">
                      <MaterialIcon name="location_on" className="mt-px shrink-0 text-sm text-outline" />
                      <span className="line-clamp-2">{order.deliveryAddress}</span>
                    </p>
                  ) : null}

                  {(orderNote || deliveryNote || productNotes.length) ? (
                    <div className="mt-2 space-y-0.5 border-t border-outline-variant/20 pt-2">
                      {orderNote ? (
                        <p className="line-clamp-2 text-[11px] text-secondary" title={orderNote}>
                          Ghi chú: {orderNote}
                        </p>
                      ) : null}
                      {deliveryNote ? (
                        <p className="line-clamp-2 text-[11px] text-on-surface-variant" title={deliveryNote}>
                          Giao hàng: {deliveryNote}
                        </p>
                      ) : null}
                      {productNotes.length ? (
                        <p className="line-clamp-2 text-[11px] text-outline" title={productNotes.join('; ')}>
                          SP: {productNotes.join('; ')}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MaterialIcon name="inventory_2" className="text-xl" />
          </span>
          <p className="text-sm font-medium text-on-surface-variant">{emptyLabel}</p>
        </div>
      )}
    </motion.section>
  )
}

function PendingWorkSection({ pendingWork, todayIso, tomorrowIso }) {
  const [filters, setFilters] = useState(EMPTY_WORK_FILTERS)
  const filtered = useMemo(() => filterPendingWorkProducts(pendingWork, filters), [pendingWork, filters])
  const hasFilters = Boolean(filters.from || filters.to || filters.kind !== 'all' || filters.q.trim())
  const isUpcomingPreset = Boolean(tomorrowIso && filters.from === tomorrowIso && !filters.to)
  const showOverallSummary = isUpcomingPreset || filtered.dayCount > 1
  const overallProducts = useMemo(
    () => flattenPendingProducts(filtered.byDate),
    [filtered.byDate],
  )

  function patch(next) {
    setFilters((prev) => ({ ...prev, ...next }))
  }

  function applyPreset(preset) {
    if (preset === 'today' && todayIso) {
      patch({ from: todayIso, to: todayIso })
      return
    }
    if (preset === 'tomorrow' && tomorrowIso) {
      patch({ from: tomorrowIso, to: tomorrowIso })
      return
    }
    if (preset === 'upcoming' && tomorrowIso) {
      patch({ from: tomorrowIso, to: '' })
      return
    }
    patch({ from: '', to: '' })
  }

  const controlClass =
    'h-9 w-full rounded-xl border border-outline-variant/25 bg-surface-container-lowest px-2.5 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/20'

  return (
    <motion.section className="glass-card overflow-hidden" initial="hidden" animate="show" variants={fadeUp}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-outline-variant/20 bg-gradient-to-br from-primary/[0.06] via-transparent to-secondary/[0.05] px-4 py-3.5 lg:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <MaterialIcon name="handyman" className="text-lg" />
            </span>
            <h3 className="font-display text-lg text-primary lg:text-xl">Sản phẩm cần làm</h3>
          </div>
          <p className="mt-1 pl-10 text-xs text-on-surface-variant">
            Chỉ đơn Chưa giao / Đang lên đơn · từ Đã lên đơn trừ khỏi list · kho cũng chỉ trừ từ Đã lên đơn
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-secondary-fixed/70 px-2.5 py-1 font-semibold tabular-nums text-secondary">
            {filtered.totalQuantity} SP
          </span>
          {filtered.boxQuantity > 0 ? (
            <span className="rounded-full bg-primary/10 px-2.5 py-1 font-semibold tabular-nums text-primary">
              {filtered.boxQuantity} hộp
            </span>
          ) : null}
          <span className="rounded-full bg-surface-container px-2.5 py-1 font-medium tabular-nums text-on-surface-variant">
            {filtered.orderCount ?? pendingWork.orderCount ?? 0} đơn
          </span>
          {hasFilters ? (
            <span className="rounded-full bg-surface-container px-2.5 py-1 font-medium text-on-surface-variant">
              {filtered.dayCount} ngày
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 border-b border-outline-variant/20 bg-surface-container-low/30 px-4 py-3 lg:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'Tất cả ngày' },
            { id: 'today', label: 'Hôm nay' },
            { id: 'tomorrow', label: 'Ngày mai' },
            { id: 'upcoming', label: 'Từ ngày mai' },
          ].map((preset) => {
            const active =
              preset.id === 'all'
                ? !filters.from && !filters.to
                : preset.id === 'today'
                  ? filters.from === todayIso && filters.to === todayIso
                  : preset.id === 'tomorrow'
                    ? filters.from === tomorrowIso && filters.to === tomorrowIso
                    : filters.from === tomorrowIso && !filters.to
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-lowest text-on-surface-variant ring-1 ring-outline-variant/25 hover:bg-primary/10 hover:text-primary'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
          {hasFilters ? (
            <button
              type="button"
              onClick={() => setFilters(EMPTY_WORK_FILTERS)}
              className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/10"
            >
              <MaterialIcon name="filter_alt_off" className="text-sm" />
              Xóa lọc
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Từ ngày</span>
            <ViDatePicker
              label="Từ ngày"
              value={filters.from}
              onChange={(from) => patch({ from })}
              className={controlClass}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Đến ngày</span>
            <ViDatePicker
              label="Đến ngày"
              value={filters.to}
              onChange={(to) => patch({ to })}
              className={controlClass}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Loại</span>
            <select
              value={filters.kind}
              onChange={(event) => patch({ kind: event.target.value })}
              className={controlClass}
            >
              <option value="all">Tất cả SP</option>
              <option value="box">Chỉ hộp</option>
              <option value="other">Không phải hộp</option>
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Tìm SP</span>
            <input
              type="search"
              value={filters.q}
              onChange={(event) => patch({ q: event.target.value })}
              placeholder="Tên sản phẩm…"
              className={controlClass}
            />
          </label>
        </div>
      </div>

      {filtered.byDate.length ? (
        <div className="max-h-[28rem] space-y-5 overflow-y-auto px-4 py-4 lg:px-5">
          {showOverallSummary ? (
            <TypeColorSummary
              products={overallProducts}
              emphasizeBoxes
              title={
                isUpcomingPreset
                  ? `Tổng từ ngày mai · còn ${filtered.totalQuantity} SP chưa làm${filtered.boxQuantity ? ` · ${filtered.boxQuantity} hộp` : ''}`
                  : `Tổng ${filtered.dayCount} ngày · còn ${filtered.totalQuantity} SP chưa làm${filtered.boxQuantity ? ` · ${filtered.boxQuantity} hộp` : ''}`
              }
            />
          ) : null}

          {filtered.byDate.map((day) => (
            <section key={day.date || 'no-date'} className="min-w-0">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="h-5 w-1 shrink-0 rounded-full bg-primary" />
                  <p className="text-sm font-bold text-on-surface">
                    {day.date ? isoToDmY(day.date) : 'Chưa có ngày ship/giao'}
                  </p>
                </div>
                <p className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-on-surface-variant">
                  {day.totalQuantity} SP
                  {day.boxQuantity > 0 ? ` · ${day.boxQuantity} hộp` : ''}
                  {day.orderCount ? ` · ${day.orderCount} đơn` : ''}
                </p>
              </div>

              {!showOverallSummary ? (
                <div className="mb-3">
                  <TypeColorSummary products={day.products} />
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {day.products.map((product) => (
                  <article
                    key={`${day.date}-${product.productId || product.productName}-${product.color || ''}-${product.note || ''}`}
                    className="group flex min-h-[6.5rem] min-w-0 flex-col rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-3 shadow-sm transition hover:border-primary/20 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 min-w-0 text-[13px] font-semibold leading-snug text-on-surface">
                        {product.productName}
                      </p>
                      <span className="shrink-0 rounded-xl bg-primary px-2 py-1 text-sm font-bold tabular-nums text-on-primary">
                        ×{product.quantity}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {product.isBox ? (
                        <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                          hộp
                        </span>
                      ) : null}
                      {product.color ? (
                        <span className="truncate rounded-md bg-surface-container px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
                          {product.color}
                        </span>
                      ) : null}
                    </div>
                    {product.note ? (
                      <p className="mt-auto pt-2 line-clamp-2 text-[11px] leading-snug text-secondary" title={product.note}>
                        {product.note}
                      </p>
                    ) : (
                      <div className="mt-auto" />
                    )}
                    {product.orderIds?.length ? (
                      <Link
                        to={manageOrdersByIdsHref(product.orderIds)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary hover:underline"
                        onClick={(event) => event.stopPropagation()}
                      >
                        Xem đơn cần làm
                        <span className="tabular-nums">({product.orderCount || product.orderIds.length})</span>
                        <MaterialIcon name="arrow_forward" className="text-xs" />
                      </Link>
                    ) : null}
                  </article>
                ))}
              </div>

              {day.addOns?.length ? (
                <div className="mt-3 rounded-2xl border border-dashed border-outline-variant/35 bg-surface-container-low/40 px-3 py-2.5">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-outline">
                    Phụ kiện thêm
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {day.addOns.map((addOn) => (
                      <span
                        key={`${day.date}-addon-${addOn.name}`}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface-container-lowest px-2.5 py-1 text-xs ring-1 ring-outline-variant/25"
                      >
                        <span className="truncate font-medium text-on-surface">{addOn.name}</span>
                        <span className="shrink-0 font-bold tabular-nums text-secondary">
                          ×{addOn.quantity}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center lg:px-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container text-outline">
            <MaterialIcon name="check_circle" className="text-xl" />
          </span>
          <p className="text-sm text-outline">
            {hasFilters ? 'Không có sản phẩm khớp bộ lọc.' : 'Không còn sản phẩm cần làm.'}
          </p>
        </div>
      )}
    </motion.section>
  )
}

function KpiCard({ icon, label, value, hint, accent = 'primary' }) {
  const accents = {
    primary: 'text-primary bg-surface-container-low',
    secondary: 'text-secondary bg-secondary-fixed/50',
    muted: 'text-on-surface-variant bg-surface-container',
  }

  return (
    <motion.div className="glass-card p-3.5 lg:p-5" variants={fadeUp} whileHover={{ y: -2 }}>
      <div className="flex items-center justify-between gap-2">
        <p className="label-caps text-[10px] text-on-surface-variant lg:text-xs">{label}</p>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-xl lg:h-9 lg:w-9 ${accents[accent]}`}
        >
          <MaterialIcon name={icon} className="text-lg lg:text-xl" />
        </span>
      </div>
      <p className="font-display mt-2 text-lg leading-tight text-on-surface lg:mt-3 lg:text-3xl">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[10px] text-outline lg:mt-1 lg:text-xs">{hint}</p> : null}
    </motion.div>
  )
}

function DashboardPage() {
  const { data, isLoading, error } = useStatsOverview({ refreshInterval: 5 * 60_000 })
  const errorMessage = error?.message || ''
  const pendingWork = data?.pendingWork || EMPTY_PENDING_WORK
  const shipQueue = data?.shipQueue || {
    ...EMPTY_SHIP_QUEUE,
    today: data?.todayShip || [],
    counts: {
      today: data?.todayShip?.length || 0,
      tomorrow: 0,
      late: 0,
    },
  }

  const maxRevenue = Math.max(...(data?.chartMonths?.map((m) => m.revenue) || [1]), 1)

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-outline-variant/20 bg-surface-container-lowest/95 px-4 py-2.5 backdrop-blur-xl lg:px-8 lg:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 lg:gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg leading-tight text-primary lg:text-3xl">Tổng quan Boutique</h2>
            <p className="mt-0.5 hidden text-sm text-on-surface-variant lg:block">
              Dưới đây là thông tin hoạt động kinh doanh hoa handmade ngày hôm nay.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 lg:gap-2">
            <div className="hidden lg:block">
              <NotificationBell compact />
            </div>
            <Link to="/admin/qr/new" className="btn-glass !px-3 !py-2 text-[10px] lg:!py-2.5 lg:text-xs">
              <MaterialIcon name="qr_code_2" className="text-lg" />
              <span className="hidden sm:inline">Tạo QR</span>
            </Link>
            <Link to="/admin/orders/new" className="btn-primary !px-3 !py-2 text-[10px] lg:!py-2.5 lg:text-xs">
              <MaterialIcon name="add" className="text-lg" />
              Tạo đơn
            </Link>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-8">
        {errorMessage ? (
          <p className="rounded-xl bg-error-container px-4 py-3 text-sm text-on-error-container">
            {errorMessage}
          </p>
        ) : null}

        {isLoading || !data ? (
          <p className="py-16 text-center text-sm text-on-surface-variant">Đang tải thống kê...</p>
        ) : (
          <>
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-start lg:gap-6">
              <PendingWorkSection
                pendingWork={pendingWork}
                todayIso={data.todayShipDate}
                tomorrowIso={data.tomorrowShipDate}
              />

              <ShipQueueSection
                shipQueue={shipQueue}
                todayIso={data.todayShipDate}
                tomorrowIso={data.tomorrowShipDate}
              />
            </div>

            <motion.section
              className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:gap-4 xl:grid-cols-4"
              initial="hidden"
              animate="show"
              variants={staggerFast}
            >
              <KpiCard
                icon="qr_code_2"
                label="Giá trị đơn tạo hôm nay"
                value={formatMoney(data.today.revenue)}
                hint={`${data.today.orderCount} đơn`}
              />
              <KpiCard
                icon="local_shipping"
                label="Đơn chưa giao"
                value={String(data.pendingOrderCount ?? (data.pendingOrders || []).length).padStart(2, '0')}
                hint="Chưa giao / đang giao"
                accent="secondary"
              />
              <KpiCard
                icon="trending_up"
                label="Lãi gộp ước tính ngày"
                value={formatMoney(data.today.profit)}
                hint={`Đã thu: ${formatMoney(data.today.deposit)}`}
              />
              <KpiCard
                icon="account_balance_wallet"
                label="Thu − Chi tháng"
                value={formatMoney(data.month.cashBalance)}
                hint={`Thu ${formatMoney(data.month.cashIncome)} · Chi ${formatMoney(data.month.cashExpense)}`}
                accent="muted"
              />
            </motion.section>

            <motion.section
              className="grid gap-4 lg:grid-cols-2"
              initial="hidden"
              animate="show"
              variants={staggerFast}
            >
              <motion.div className="glass-card p-4 lg:p-5" variants={fadeUp}>
                <h3 className="font-display text-lg text-primary lg:text-xl">Tháng này</h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                  <div>
                    <dt className="label-caps text-outline">Giá trị đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.month.revenue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Số đơn</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {data.month.orderCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Lãi gộp ước tính</dt>
                    <dd className="mt-1 text-lg font-semibold text-primary">
                      {formatMoney(data.month.profit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Đã thu của đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.month.deposit)}
                    </dd>
                  </div>
                </dl>
              </motion.div>

              <motion.div className="glass-card p-4 lg:p-5" variants={fadeUp}>
                <h3 className="font-display text-lg text-primary lg:text-xl">Năm nay</h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                  <div>
                    <dt className="label-caps text-outline">Giá trị đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.year.revenue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Số đơn</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {data.year.orderCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Lãi gộp ước tính</dt>
                    <dd className="mt-1 text-lg font-semibold text-primary">
                      {formatMoney(data.year.profit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-caps text-outline">Đã thu của đơn tạo</dt>
                    <dd className="mt-1 text-lg font-semibold text-on-surface">
                      {formatMoney(data.year.deposit)}
                    </dd>
                  </div>
                </dl>
              </motion.div>
            </motion.section>

            <motion.section
              className="glass-card p-4 lg:p-5"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: easeOut, delay: 0.08 }}
            >
              <h3 className="font-display text-lg text-primary lg:text-xl">Giá trị đơn tạo 6 tháng gần nhất</h3>
              <div className="mt-3 flex h-36 items-end gap-1.5 lg:mt-4 lg:h-44 lg:gap-2">
                {data.chartMonths.map((month, index) => (
                  <div key={month.key} className="flex flex-1 flex-col items-center gap-1">
                    <motion.div
                      className="w-full origin-bottom rounded-t-xl bg-primary/75"
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.55, delay: 0.12 + index * 0.05, ease: easeOut }}
                      style={{
                        height: `${Math.max(4, (month.revenue / maxRevenue) * 100)}%`,
                      }}
                      title={formatMoney(month.revenue)}
                    />
                    <span className="text-[10px] text-outline">{month.label}</span>
                  </div>
                ))}
              </div>
            </motion.section>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="glass-card p-4 lg:p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg text-primary lg:text-xl">Hoạt động gần đây</h3>
                  <Link to="/admin/manage" className="label-caps text-primary hover:text-primary-container">
                    Xem tất cả →
                  </Link>
                </div>
                <ul className="mt-4 divide-y divide-surface-container">
                  {(data.pendingOrders || []).slice(0, 6).map((order) => {
                    const status = SHIPPING_STATUS_META[order.shippingStatus] ?? SHIPPING_STATUS_META.pending
                    return (
                      <li key={order.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-low text-primary">
                            <MaterialIcon name="shopping_bag" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-on-surface">
                              {order.customerName}
                            </p>
                            <p className="font-mono text-[10px] text-outline">
                              {getInvoiceCode(order)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </li>
                    )
                  })}
                  {(data.pendingOrders || []).length === 0 ? (
                    <li className="py-8 text-center text-sm text-outline">Không có đơn chờ</li>
                  ) : null}
                </ul>
              </section>

              <section className="glass-card p-4 lg:p-5">
                <h3 className="font-display text-lg text-primary lg:text-xl">Sản phẩm nổi bật</h3>
                <ul className="mt-4 space-y-3">
                  {(data.topProducts || []).slice(0, 5).map((product) => (
                    <li
                      key={product.productId || product.productName}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate text-on-surface">
                        {product.productName}
                        <span className="ml-1 text-xs text-outline">×{product.quantity}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-primary">
                        {formatMoney(product.revenue)}
                      </span>
                    </li>
                  ))}
                  {(data.topProducts || []).length === 0 ? (
                    <li className="py-8 text-center text-sm text-outline">Chưa có dữ liệu bán hàng</li>
                  ) : null}
                </ul>

                <div className="mt-5 flex items-center justify-between border-t border-outline-variant/20 pt-4">
                  <h3 className="text-sm font-semibold text-on-surface">Thu chi gần đây</h3>
                  <Link to="/admin/cashbook" className="label-caps text-primary">
                    Sổ quỹ
                  </Link>
                </div>
                <ul className="mt-2 space-y-2">
                  {(data.recentCash || []).slice(0, 5).map((entry) => (
                    <li key={entry.id} className="flex justify-between gap-2 text-sm">
                      <span className="truncate text-on-surface-variant">{entry.content}</span>
                      <span
                        className={
                          entry.type === 'income' ? 'font-medium text-primary' : 'font-medium text-secondary'
                        }
                      >
                        {entry.type === 'income' ? '+' : '−'}
                        {formatMoney(entry.amount)}
                      </span>
                    </li>
                  ))}
                </ul>

                <Link to="/admin/products" className="btn-glass mt-5 w-full">
                  Quản lý sản phẩm
                </Link>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default DashboardPage

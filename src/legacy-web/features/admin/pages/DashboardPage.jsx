import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ViDatePicker from '../../../components/common/ViDatePicker'
import AdminPageHeader from '../components/AdminPageHeader'
import { Button, Card, CardHeader, EmptyState, MoneyText, Skeleton, StatCard, StatusBadge, Tabs, formatVnd } from '../../../components/ui'
import { useStatsOverview } from '../../../hooks/swr'
import { easeOut } from '../../../lib/motion'
import { getInvoiceCode } from '../../../utils/invoiceCode'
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
    <div className="rounded-xl bg-primary-fixed/60 px-3 py-2.5">
      <p className="text-xs font-semibold text-primary">
        {title || `Cần ${typeSummary.length} loại sản phẩm`}
        {emphasizeBoxes && boxLines.length ? ` · ${boxLines.length} loại hộp` : ''}
      </p>
      {emphasizeBoxes && boxLines.length ? (
        <div className="mt-2 space-y-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-primary/80">Hộp</p>
            <ul className="flex flex-wrap gap-1.5">
              {boxLines.map((item) => (
                <li
                  key={`box||${item.productName}||${item.color}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs ring-1 ring-primary/20"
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
              <p className="mb-1.5 text-xs font-semibold text-on-surface-variant">
                SP khác · màu
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {otherLines.map((item) => (
                  <li
                    key={`other||${item.productName}||${item.color}`}
                    className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1 text-xs ring-1 ring-line-strong"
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
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1 text-xs ring-1 ring-line-strong"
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
    <Card padding="none" className="min-w-0 overflow-hidden lg:sticky lg:top-4">
      <div className="border-b border-line p-4">
        <CardHeader
          className="!mb-3"
          title="Đơn cần giao"
          subtitle={dateLabel}
          actions={<Link to="/admin/manage" className="text-[13px] font-medium text-primary hover:underline">Xem tất cả</Link>}
        />
        <Tabs
          variant="segmented"
          label="Lọc đơn cần giao"
          value={filter}
          onChange={setFilter}
          items={SHIP_FILTERS.map((item) => ({ value: item.id, label: item.label, count: counts[item.id] || 0 }))}
        />
      </div>

      {orders.length ? (
        <ul className="max-h-[32rem] divide-y divide-line overflow-y-auto" data-scroll-lock-scrollable>
          {orders.map((order) => {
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
                  className="block p-3.5 transition-colors hover:bg-surface-container-low/70 focus-visible:bg-surface-container-low"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-secondary">#{getInvoiceCode(order)}</span>
                      <p className="truncate text-sm font-semibold text-on-surface">{order.customerName || 'Khách hàng'}</p>
                    </div>
                    <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
                  </div>

                  {items.length ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {items.map((item, index) => (
                        <span
                          key={`${order.id}-${item.productId || item.productName}-${index}`}
                          className="inline-flex max-w-full items-center gap-1 rounded-lg bg-surface-container px-2 py-1 text-xs text-on-surface"
                        >
                          <span className="truncate font-medium">{item.productName || 'Sản phẩm'}</span>
                          <span className="shrink-0 tabular-nums text-on-surface-variant">×{item.quantity || 1}</span>
                          {item.color ? <span className="shrink-0 text-outline">· {item.color}</span> : null}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-outline">Chưa có sản phẩm</p>
                  )}

                  {order.deliveryAddress ? (
                    <p className="mt-2 flex items-start gap-1 text-xs leading-snug text-on-surface-variant">
                      <MaterialIcon name="location_on" className="mt-px shrink-0 text-sm text-outline" />
                      <span className="line-clamp-2">{order.deliveryAddress}</span>
                    </p>
                  ) : null}

                  {(orderNote || deliveryNote || productNotes.length) ? (
                    <div className="mt-2 space-y-0.5 border-t border-line pt-2">
                      {orderNote ? <p className="line-clamp-2 text-xs text-secondary" title={orderNote}>Ghi chú: {orderNote}</p> : null}
                      {deliveryNote ? <p className="line-clamp-2 text-xs text-on-surface-variant" title={deliveryNote}>Giao hàng: {deliveryNote}</p> : null}
                      {productNotes.length ? <p className="line-clamp-2 text-xs text-outline" title={productNotes.join('; ')}>SP: {productNotes.join('; ')}</p> : null}
                    </div>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon="inventory_2" title={emptyLabel} className="py-10" />
      )}
    </Card>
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
    'input-glass !h-10 !px-3 !py-0 !text-sm'

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3.5 lg:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-fixed text-primary">
              <MaterialIcon name="handyman" className="text-lg" />
            </span>
            <h3 className="text-base font-semibold text-on-surface">Sản phẩm cần làm</h3>
          </div>
          <p className="mt-1 pl-10 text-xs text-on-surface-variant">
            Chỉ đơn Chưa giao / Đang lên đơn · từ Đã lên đơn trừ khỏi list · kho cũng chỉ trừ từ Đã lên đơn
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-primary-fixed px-2.5 py-1 font-semibold tabular-nums text-primary">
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

      <div className="space-y-3 border-b border-line bg-surface-container-low/50 px-4 py-3 lg:px-5">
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
                className={`inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest text-on-surface-variant ring-1 ring-line-strong hover:text-primary'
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
              className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
            >
              <MaterialIcon name="filter_alt_off" className="text-sm" />
              Xóa lọc
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-on-surface-variant">Từ ngày</span>
            <ViDatePicker
              label="Từ ngày"
              value={filters.from}
              onChange={(from) => patch({ from })}
              className={controlClass}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-on-surface-variant">Đến ngày</span>
            <ViDatePicker
              label="Đến ngày"
              value={filters.to}
              onChange={(to) => patch({ to })}
              className={controlClass}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-on-surface-variant">Loại</span>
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
            <span className="mb-1 block text-xs font-medium text-on-surface-variant">Tìm SP</span>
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
                <p className="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium tabular-nums text-on-surface-variant">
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
                    className="group flex min-h-[6.5rem] min-w-0 flex-col rounded-xl border border-line bg-surface-container-lowest p-3 transition hover:border-primary/25"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 min-w-0 text-[13px] font-semibold leading-snug text-on-surface">
                        {product.productName}
                      </p>
                      <span className="shrink-0 rounded-lg bg-primary px-2 py-1 text-sm font-bold tabular-nums text-on-primary">
                        ×{product.quantity}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {product.isBox ? (
                        <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary">
                          hộp
                        </span>
                      ) : null}
                      {product.color ? (
                        <span className="truncate rounded-md bg-surface-container px-1.5 py-0.5 text-xs font-medium text-on-surface-variant">
                          {product.color}
                        </span>
                      ) : null}
                    </div>
                    {product.note ? (
                      <p className="mt-auto pt-2 line-clamp-2 text-xs leading-snug text-secondary" title={product.note}>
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
                        className="mt-2 inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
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
                <div className="mt-3 rounded-xl border border-dashed border-line-strong bg-surface-container-low/40 px-3 py-2.5">
                  <p className="mb-2 text-xs font-semibold text-outline">
                    Phụ kiện thêm
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {day.addOns.map((addOn) => (
                      <span
                        key={`${day.date}-addon-${addOn.name}`}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface-container-lowest px-2.5 py-1 text-xs ring-1 ring-line-strong"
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
        <EmptyState
          icon="check_circle"
          title={hasFilters ? 'Không có sản phẩm khớp bộ lọc.' : 'Không còn sản phẩm cần làm.'}
        />
      )}
    </Card>
  )
}

function PeriodCard({ title, period }) {
  const rows = [
    ['Doanh thu (theo ngày tạo đơn)', <MoneyText key="r" value={period.revenue} />],
    ['Số đơn', <span key="c" className="tabular-nums">{period.orderCount}</span>],
    ['Lãi gộp ước tính', <MoneyText key="p" value={period.profit} />],
    ['Đã thu của đơn tạo', <MoneyText key="d" value={period.deposit} />],
  ]
  return (
    <Card>
      <CardHeader title={title} />
      <dl className="divide-y divide-line text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <dt className="text-on-surface-variant">{label}</dt>
            <dd className="font-semibold text-on-surface">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải thống kê">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-24 rounded-2xl" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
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
      <AdminPageHeader
        bordered
        title="Tổng quan"
        subtitle="Việc cần làm, đơn cần giao và số liệu kinh doanh."
        actions={(
          <>
            <Button as={Link} to="/admin/qr/new" variant="secondary" icon="qr_code_2" aria-label="Tạo QR">
              <span className="hidden sm:inline">Tạo QR</span>
            </Button>
            <Button as={Link} to="/admin/orders/new" icon="add">Tạo đơn</Button>
          </>
        )}
      />

      <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-8">
        {errorMessage ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            {errorMessage}
          </p>
        ) : null}

        {isLoading || !data ? (
          <DashboardSkeleton />
        ) : (
          <>
            <section aria-label="Số liệu nhanh">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard
                  icon="receipt_long"
                  label="Doanh thu đơn tạo hôm nay"
                  value={<MoneyText value={data.today.revenue} />}
                  hint={`${data.today.orderCount} đơn · tính theo ngày tạo đơn`}
                />
                <StatCard
                  icon="local_shipping"
                  tone="warning"
                  label="Đơn chưa giao"
                  value={<span className="tabular-nums">{data.pendingOrderCount ?? (data.pendingOrders || []).length}</span>}
                  hint="Chưa giao / đang giao"
                />
                <StatCard
                  icon="trending_up"
                  tone="success"
                  label="Lãi gộp ước tính hôm nay"
                  value={<MoneyText value={data.today.profit} />}
                  hint={<>Đã thu của đơn tạo: <MoneyText value={data.today.deposit} /></>}
                />
                <StatCard
                  icon="account_balance_wallet"
                  tone="info"
                  label="Thu − Chi sổ quỹ tháng này"
                  value={<MoneyText value={data.month.cashBalance} />}
                  hint={<>Thực thu <MoneyText value={data.month.cashIncome} unit={false} /> · chi <MoneyText value={data.month.cashExpense} unit={false} /></>}
                />
              </div>
              <p className="mt-2 text-xs text-outline">
                Doanh thu là giá trị đơn tính theo ngày tạo đơn; Sổ quỹ là tiền thực thu/chi theo ngày ghi sổ — hai số khác nhau là bình thường.
              </p>
            </section>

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

            <div className="grid gap-4 lg:grid-cols-2">
              <PeriodCard title="Tháng này" period={data.month} />
              <PeriodCard title="Năm nay" period={data.year} />
            </div>

            <Card>
              <CardHeader title="Doanh thu 6 tháng gần nhất" subtitle="Giá trị đơn tính theo ngày tạo đơn" />
              <div className="mt-2 flex h-36 items-end gap-2 lg:h-44">
                {data.chartMonths.map((month, index) => (
                  <div key={month.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-xs tabular-nums text-on-surface-variant">
                      {formatVnd(month.revenue, { unit: false })}
                    </span>
                    <motion.div
                      className="w-full origin-bottom rounded-t-lg bg-primary/70"
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.55, delay: 0.12 + index * 0.05, ease: easeOut }}
                      style={{ height: `${Math.max(3, (month.revenue / maxRevenue) * 78)}%` }}
                      title={formatVnd(month.revenue)}
                    />
                    <span className="text-xs text-outline">{month.label}</span>
                  </div>
                ))}
              </div>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card padding="none">
                <div className="p-4 pb-0 lg:p-5 lg:pb-0">
                  <CardHeader
                    title="Đơn chờ xử lý"
                    actions={<Link to="/admin/manage" className="text-[13px] font-medium text-primary hover:underline">Xem tất cả</Link>}
                  />
                </div>
                {(data.pendingOrders || []).length ? (
                  <ul className="divide-y divide-line">
                    {(data.pendingOrders || []).slice(0, 6).map((order) => (
                      <li key={order.id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 lg:px-5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-on-surface">{order.customerName}</p>
                          <p className="font-mono text-xs text-outline">{getInvoiceCode(order)}</p>
                        </div>
                        <StatusBadge kind="shipping" value={order.shippingStatus || 'pending'} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon="task_alt" title="Không có đơn chờ" className="py-8" />
                )}
              </Card>

              <Card>
                <CardHeader title="Sản phẩm nổi bật" />
                {(data.topProducts || []).length ? (
                  <ul className="divide-y divide-line">
                    {(data.topProducts || []).slice(0, 5).map((product) => (
                      <li
                        key={product.productId || product.productName}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <span className="min-w-0 truncate text-on-surface">
                          {product.productName}
                          <span className="ml-1.5 text-xs tabular-nums text-outline">×{product.quantity}</span>
                        </span>
                        <MoneyText value={product.revenue} className="shrink-0 font-semibold" />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon="bar_chart" title="Chưa có dữ liệu bán hàng" className="py-8" />
                )}

                <CardHeader
                  className="mb-1 mt-5 border-t border-line pt-4"
                  title="Thu chi gần đây"
                  actions={<Link to="/admin/cashbook" className="text-[13px] font-medium text-primary hover:underline">Sổ quỹ</Link>}
                />
                {(data.recentCash || []).length ? (
                  <ul className="divide-y divide-line">
                    {(data.recentCash || []).slice(0, 5).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-on-surface-variant">{entry.content}</span>
                        <MoneyText
                          value={entry.type === 'income' ? entry.amount : -Math.abs(Number(entry.amount) || 0)}
                          signed
                          className={entry.type === 'income' ? 'shrink-0 font-medium text-success' : 'shrink-0 font-medium'}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-4 text-sm text-outline">Chưa có thu chi nào.</p>
                )}

                <Button as={Link} to="/admin/products" variant="secondary" block className="mt-4">
                  Quản lý sản phẩm
                </Button>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default DashboardPage

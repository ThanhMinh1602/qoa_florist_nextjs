import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useSWR from 'swr'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { fetchInventoryOverviewApi } from '../../../api/productsApi'
import { swrKeys } from '../../../hooks/swr/keys'
import { isoToDmY } from '../../../utils/dateFormat'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { manageOrdersByIdsHref } from '../../../utils/orderFilters'

const FILTERS = [
  { id: 'priority', label: 'Ưu tiên làm' },
  { id: 'all', label: 'Tất cả' },
  { id: 'ok', label: 'Đủ hàng' },
  { id: 'idle', label: 'Chưa có đơn' },
]

const PRIORITY_STYLE = {
  critical: {
    badge: 'bg-rose-600 text-white',
    bar: 'bg-rose-500',
    ring: 'ring-rose-200',
    card: 'border-rose-200 bg-rose-50/40',
  },
  high: {
    badge: 'bg-amber-500 text-white',
    bar: 'bg-amber-500',
    ring: 'ring-amber-200',
    card: 'border-amber-200 bg-amber-50/40',
  },
  medium: {
    badge: 'bg-orange-500 text-white',
    bar: 'bg-orange-400',
    ring: 'ring-orange-200',
    card: 'border-orange-200 bg-orange-50/30',
  },
  ok: {
    badge: 'bg-emerald-600 text-white',
    bar: 'bg-emerald-500',
    ring: 'ring-emerald-200',
    card: 'border-emerald-200 bg-emerald-50/30',
  },
  idle: {
    badge: 'bg-slate-500 text-white',
    bar: 'bg-slate-400',
    ring: 'ring-slate-200',
    card: 'border-outline-variant/25 bg-surface-container-lowest',
  },
}

function ProductThumb({ row }) {
  if (!row.mainImage) {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface-container text-outline">
        <MaterialIcon name="local_florist" className="text-xl" />
      </div>
    )
  }
  return (
    <img
      src={cloudinaryUrl(row.mainImage, { width: 96 })}
      alt=""
      className="h-12 w-12 shrink-0 rounded-xl object-cover"
      loading="lazy"
      decoding="async"
    />
  )
}

function ColorCallout({ row }) {
  const colorName = String(row.color || '').trim() || 'Không chỉ định màu'
  const need = Math.max(0, Number(row.needToMake) || 0)
  const demand = Math.max(0, Number(row.demand) || 0)
  const stock = Number.isFinite(Number(row.stock)) ? Number(row.stock) : 0
  const hasNeed = need > 0

  return (
    <div
      className={`mt-2 flex items-center gap-2 rounded-xl border px-2.5 py-2 shadow-sm ${
        hasNeed
          ? 'border-rose-200 bg-rose-50/70'
          : demand > 0
            ? 'border-emerald-200 bg-emerald-50/50'
            : 'border-outline-variant/30 bg-white/80'
      }`}
    >
      {row.color ? (
        <span
          className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-black/10"
          style={{ backgroundColor: row.hex || '#d4d4d8' }}
          title={colorName}
          aria-hidden
        />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-outline ring-1 ring-outline-variant/30">
          <MaterialIcon name="palette" className="text-base" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Màu</p>
        <p className="truncate text-sm font-bold text-on-surface">{colorName}</p>
        <p className="mt-0.5 text-[10px] tabular-nums text-on-surface-variant">
          Nhu cầu {demand} · Kho {stock}
        </p>
      </div>
      <div className="shrink-0 text-right">
        {hasNeed ? (
          <>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Cần làm</p>
            <p className="text-lg font-bold tabular-nums leading-none text-rose-800">×{need}</p>
          </>
        ) : demand > 0 ? (
          <>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Đủ</p>
            <p className="text-sm font-bold tabular-nums text-emerald-800">0</p>
          </>
        ) : (
          <>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Cần làm</p>
            <p className="text-sm font-bold tabular-nums text-on-surface-variant">—</p>
          </>
        )}
      </div>
    </div>
  )
}

function StockBars({ row }) {
  const demand = Math.max(row.demand, 1)
  const stockPct = Math.min(100, Math.round((Math.max(0, row.stock) / demand) * 100))
  const needPct = Math.min(100, Math.round((row.needToMake / demand) * 100))
  const style = PRIORITY_STYLE[row.priority] || PRIORITY_STYLE.idle

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-on-surface-variant">
          Kho <strong className="tabular-nums text-on-surface">{row.stock}</strong>
          {row.demand > 0 ? (
            <>
              {' · '}Nhu cầu <strong className="tabular-nums text-on-surface">{row.demand}</strong>
            </>
          ) : null}
        </span>
        {row.needToMake > 0 ? (
          <span className="font-semibold tabular-nums text-rose-700">Cần làm +{row.needToMake}</span>
        ) : row.demand > 0 ? (
          <span className="font-semibold text-emerald-700">Đủ ship</span>
        ) : null}
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface-container">
        <div className="flex h-full w-full">
          <div className={`h-full ${style.bar}`} style={{ width: `${Math.min(stockPct, 100)}%` }} />
          {needPct > 0 ? (
            <div className="h-full bg-rose-300/80" style={{ width: `${needPct}%` }} />
          ) : null}
        </div>
      </div>
      <p className="text-[10px] text-outline">
        Xanh/cam = tồn phủ nhu cầu · Hồng nhạt = còn thiếu cần làm
      </p>
    </div>
  )
}

function InventoryOverviewPage() {
  const { data, error, isLoading, mutate } = useSWR(
    swrKeys.inventoryOverview,
    () => fetchInventoryOverviewApi().then((res) => res.data),
    { refreshInterval: 60_000 },
  )
  const [filter, setFilter] = useState('priority')
  const [query, setQuery] = useState('')

  const rows = data?.rows || []
  const summary = data?.summary || {
    skuCount: 0,
    priorityCount: 0,
    criticalCount: 0,
    highCount: 0,
    totalStock: 0,
    totalDemand: 0,
    totalNeedToMake: 0,
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter === 'priority' && row.needToMake <= 0) return false
      if (filter === 'ok' && row.priority !== 'ok') return false
      if (filter === 'idle' && row.priority !== 'idle') return false
      if (!q) return true
      return [row.productName, row.code, row.color]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [rows, filter, query])

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <header className="shrink-0 border-b border-outline-variant/20 bg-surface-container-lowest px-4 py-3 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg text-primary lg:text-2xl">Tồn kho &amp; ưu tiên làm</h2>
            <p className="mt-0.5 text-xs text-on-surface-variant lg:text-sm">
              So sánh kho hiện tại với đơn Chưa giao / Đang lên đơn — biết thiếu bao nhiêu và làm gì trước.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => mutate()}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-outline-variant/30 px-3 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low"
            >
              <MaterialIcon name="refresh" className="text-base" />
              Làm mới
            </button>
            <Link
              to="/admin/products"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-outline-variant/30 px-3 text-xs font-semibold text-primary hover:bg-primary/5"
            >
              Danh sách SP
            </Link>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-2xl bg-rose-50 px-3 py-2.5 ring-1 ring-rose-100">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Cần làm thêm</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-rose-800">{summary.totalNeedToMake}</p>
          </div>
          <div className="rounded-2xl bg-amber-50 px-3 py-2.5 ring-1 ring-amber-100">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">Món ưu tiên</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-900">{summary.priorityCount}</p>
          </div>
          <div className="rounded-2xl bg-primary/5 px-3 py-2.5 ring-1 ring-primary/10">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">Tổng tồn</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-primary">{summary.totalStock}</p>
          </div>
          <div className="rounded-2xl bg-surface-container px-3 py-2.5 ring-1 ring-outline-variant/20">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">Nhu cầu đơn</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-on-surface">{summary.totalDemand}</p>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => {
              const active = filter === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'bg-surface-container-low text-on-surface-variant ring-1 ring-outline-variant/25 hover:bg-primary/10 hover:text-primary'
                  }`}
                >
                  {item.label}
                  {item.id === 'priority' && summary.priorityCount
                    ? ` (${summary.priorityCount})`
                    : ''}
                </button>
              )
            })}
          </div>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm tên / mã / màu…"
            className="h-9 min-w-0 flex-1 rounded-xl border border-outline-variant/25 bg-surface-container-lowest px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20 sm:max-w-xs"
          />
        </div>
      </header>

      <div
        data-scroll-lock-scrollable
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-4 pb-[calc(var(--admin-bottom-nav-offset)+1rem)] lg:p-8 lg:pb-8"
      >
        {error ? (
          <p className="rounded-xl bg-error-container px-4 py-3 text-sm text-on-error-container" role="alert">
            {error.message || 'Không tải được tồn kho.'}
          </p>
        ) : null}

        {isLoading && !data ? (
          <p className="py-16 text-center text-sm text-on-surface-variant">Đang tải tồn kho…</p>
        ) : null}

        {!isLoading && filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <MaterialIcon name="check_circle" className="text-2xl" />
            </span>
            <p className="text-sm font-medium text-on-surface">
              {filter === 'priority' ? 'Không còn món nào thiếu hàng để làm.' : 'Không có dòng khớp bộ lọc.'}
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((row) => {
            const style = PRIORITY_STYLE[row.priority] || PRIORITY_STYLE.idle
            return (
              <article
                key={row.key}
                className={`rounded-2xl border p-3.5 shadow-sm ring-1 ${style.card} ${style.ring}`}
              >
                <div className="flex items-start gap-3">
                  <ProductThumb row={row} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-on-surface">{row.productName}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
                          {row.code ? <span className="font-mono">{row.code}</span> : null}
                          {row.custom ? <span className="text-amber-700">Ngoài catalog</span> : null}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${style.badge}`}>
                        {row.priorityLabel}
                      </span>
                    </div>

                    <ColorCallout row={row} />

                    <StockBars row={row} />

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant">
                      {row.orderCount > 0 ? <span>{row.orderCount} đơn chờ</span> : null}
                      {row.earliestShipDate ? (
                        <span>
                          Ship sớm nhất{' '}
                          <strong className="text-on-surface">{isoToDmY(row.earliestShipDate)}</strong>
                        </span>
                      ) : null}
                      {row.lateQuantity > 0 ? (
                        <span className="font-semibold text-rose-700">Trễ ×{row.lateQuantity}</span>
                      ) : null}
                      {row.todayQuantity > 0 ? (
                        <span className="font-semibold text-rose-700">Hôm nay ×{row.todayQuantity}</span>
                      ) : null}
                      {row.tomorrowQuantity > 0 ? (
                        <span className="font-semibold text-amber-800">Mai ×{row.tomorrowQuantity}</span>
                      ) : null}
                    </div>

                    {(row.orderIds?.length || (row.productId && !row.custom)) ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {row.orderIds?.length ? (
                          <Link
                            to={manageOrdersByIdsHref(row.orderIds)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15"
                          >
                            Xem đơn cần làm
                            <span className="tabular-nums">({row.orderCount || row.orderIds.length})</span>
                            <MaterialIcon name="arrow_forward" className="text-sm" />
                          </Link>
                        ) : null}
                        {row.productId && !row.custom ? (
                          <Link
                            to={`/admin/products/${row.productId}`}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10"
                          >
                            Chi tiết SP
                            <MaterialIcon name="arrow_forward" className="text-sm" />
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default InventoryOverviewPage

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ViDatePicker from '../../../components/common/ViDatePicker'
import { Badge, EmptyState, FilterChip, Input, Select } from '../../../components/ui'
import { filterPendingWorkProducts } from '../../../../lib/pending-work-products'
import { isoToDmY } from '../../../utils/dateFormat'
import { manageOrdersByIdsHref } from '../../../utils/orderFilters'
import { flattenPendingProducts, summarizeProductsByTypeColor } from './pendingWorkUtils'

const EMPTY_FILTERS = { from: '', to: '', kind: 'all', q: '' }
const PRESETS = [
  { id: 'all', label: 'Tất cả ngày' },
  { id: 'today', label: 'Hôm nay' },
  { id: 'tomorrow', label: 'Ngày mai' },
  { id: 'upcoming', label: 'Từ ngày mai' },
]
const dateControl = 'input-glass !h-10 !px-3 !py-0 !text-sm'

function Pill({ item }) {
  return (
    <li className="inline-flex max-w-full items-center gap-1.5 rounded-item border border-line bg-surface-container-lowest px-2 py-1 text-dense">
      {item.isBox ? <span className="shrink-0 rounded-[4px] bg-primary px-1 text-caption font-semibold text-on-primary">hộp</span> : null}
      <span className="truncate font-medium text-on-surface">{item.productName}</span>
      <span className="shrink-0 text-warm-600">{item.color || 'chưa màu'}</span>
      <span className="shrink-0 font-num font-semibold text-primary">×{item.quantity}</span>
    </li>
  )
}

/** Chi tiết "Cần cắm": lọc theo ngày/loại/tên, tóm tắt loại+màu, thẻ từng sản phẩm theo ngày ship. */
function PendingWorkPanel({ pendingWork, todayIso, tomorrowIso }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const filtered = useMemo(() => filterPendingWorkProducts(pendingWork, filters), [pendingWork, filters])
  const hasFilters = Boolean(filters.from || filters.to || filters.kind !== 'all' || filters.q.trim())
  const patch = (next) => setFilters((prev) => ({ ...prev, ...next }))
  const isUpcoming = Boolean(tomorrowIso && filters.from === tomorrowIso && !filters.to)
  const showOverall = isUpcoming || filtered.dayCount > 1
  const overall = useMemo(() => summarizeProductsByTypeColor(flattenPendingProducts(filtered.byDate)), [filtered.byDate])

  const activePreset = (id) => (id === 'all' ? !filters.from && !filters.to
    : id === 'today' ? filters.from === todayIso && filters.to === todayIso
      : id === 'tomorrow' ? filters.from === tomorrowIso && filters.to === tomorrowIso
        : filters.from === tomorrowIso && !filters.to)
  const applyPreset = (id) => patch(id === 'today' ? { from: todayIso, to: todayIso }
    : id === 'tomorrow' ? { from: tomorrowIso, to: tomorrowIso }
      : id === 'upcoming' ? { from: tomorrowIso, to: '' } : { from: '', to: '' })

  return (
    <div className="space-y-4">
      <p className="text-caption text-warm-600">Chỉ đơn Chưa giao / Đang lên đơn. Từ Đã lên đơn thì trừ khỏi danh sách (kho cũng chỉ trừ từ Đã lên đơn).</p>

      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((preset) => (
          <FilterChip key={preset.id} selected={activePreset(preset.id)} onClick={() => applyPreset(preset.id)}>{preset.label}</FilterChip>
        ))}
        {hasFilters ? <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-dense font-semibold text-primary hover:bg-primary/10"><MaterialIcon name="filter_alt_off" className="text-[1rem]" />Xóa lọc</button> : null}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <label className="block min-w-0"><span className="mb-1 block text-caption font-medium text-warm-600">Từ ngày</span><ViDatePicker label="Từ ngày" value={filters.from} onChange={(from) => patch({ from })} className={dateControl} /></label>
        <label className="block min-w-0"><span className="mb-1 block text-caption font-medium text-warm-600">Đến ngày</span><ViDatePicker label="Đến ngày" value={filters.to} onChange={(to) => patch({ to })} className={dateControl} /></label>
        <Select label="Loại" value={filters.kind} onChange={(e) => patch({ kind: e.target.value })} options={[{ value: 'all', label: 'Tất cả SP' }, { value: 'box', label: 'Chỉ hộp' }, { value: 'other', label: 'Không phải hộp' }]} />
        <Input label="Tìm SP" type="search" value={filters.q} onChange={(e) => patch({ q: e.target.value })} placeholder="Tên sản phẩm…" />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="brand" className="font-num">{filtered.totalQuantity} SP</Badge>
        {filtered.boxQuantity > 0 ? <Badge tone="brand" className="font-num">{filtered.boxQuantity} hộp</Badge> : null}
        <Badge className="font-num">{filtered.orderCount ?? pendingWork.orderCount ?? 0} đơn</Badge>
        {hasFilters ? <Badge className="font-num">{filtered.dayCount} ngày</Badge> : null}
      </div>

      {filtered.byDate.length ? (
        <div className="space-y-5">
          {showOverall && overall.length ? (
            <div className="rounded-field bg-primary-fixed/60 p-3">
              <p className="mb-2 text-dense font-semibold text-primary">{isUpcoming ? 'Tổng từ ngày mai' : `Tổng ${filtered.dayCount} ngày`} · còn {filtered.totalQuantity} SP chưa làm{filtered.boxQuantity ? ` · ${filtered.boxQuantity} hộp` : ''}</p>
              <ul className="flex flex-wrap gap-1.5">{overall.map((item) => <Pill key={`${item.productName}||${item.color}`} item={item} />)}</ul>
            </div>
          ) : null}

          {filtered.byDate.map((day) => (
            <section key={day.date || 'no-date'} className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-body font-semibold text-on-surface"><span aria-hidden="true" className="h-4 w-1 rounded-full bg-primary" />{day.date ? isoToDmY(day.date) : 'Chưa có ngày ship/giao'}</p>
                <p className="font-num text-caption text-warm-600">{day.totalQuantity} SP{day.boxQuantity > 0 ? ` · ${day.boxQuantity} hộp` : ''}{day.orderCount ? ` · ${day.orderCount} đơn` : ''}</p>
              </div>
              {!showOverall ? <ul className="mb-2.5 flex flex-wrap gap-1.5">{summarizeProductsByTypeColor(day.products).map((item) => <Pill key={`${item.productName}||${item.color}`} item={item} />)}</ul> : null}
              <div className="grid grid-cols-2 gap-2">
                {day.products.map((product) => (
                  <article key={`${day.date}-${product.productId || product.productName}-${product.color || ''}-${product.note || ''}`} className="flex min-h-[5.5rem] min-w-0 flex-col rounded-field border border-line bg-surface-container-lowest p-2.5 transition-colors hover:border-warm-400">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 min-w-0 text-dense font-semibold leading-snug text-on-surface">{product.productName}</p>
                      <span className="shrink-0 rounded-item bg-primary px-1.5 py-0.5 font-num text-dense font-semibold text-on-primary">×{product.quantity}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {product.isBox ? <Badge tone="brand">hộp</Badge> : null}
                      {product.color ? <Badge>{product.color}</Badge> : null}
                    </div>
                    {product.note ? <p className="mt-1.5 line-clamp-2 text-caption text-warm-700" title={product.note}>{product.note}</p> : null}
                    {product.orderIds?.length ? (
                      <Link to={manageOrdersByIdsHref(product.orderIds)} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex items-center gap-0.5 pt-2 text-caption font-semibold text-primary hover:underline">
                        Xem đơn cần làm <span className="font-num">({product.orderCount || product.orderIds.length})</span>
                        <MaterialIcon name="arrow_forward" className="text-[0.9rem]" />
                      </Link>
                    ) : null}
                  </article>
                ))}
              </div>
              {day.addOns?.length ? (
                <div className="mt-2.5 rounded-field border border-dashed border-line-strong p-2.5">
                  <p className="mb-1.5 text-caption font-semibold text-warm-600">Phụ kiện thêm</p>
                  <ul className="flex flex-wrap gap-1.5">{day.addOns.map((addOn) => <li key={`${day.date}-addon-${addOn.name}`} className="inline-flex items-center gap-1.5 rounded-item border border-line bg-surface-container-lowest px-2 py-1 text-dense"><span className="truncate font-medium">{addOn.name}</span><span className="font-num font-semibold text-primary">×{addOn.quantity}</span></li>)}</ul>
                </div>
              ) : null}
            </section>
          ))}
        </div>
      ) : <EmptyState icon="check_circle" title={hasFilters ? 'Không có sản phẩm khớp bộ lọc' : 'Không còn sản phẩm cần làm'} />}
    </div>
  )
}

export default PendingWorkPanel

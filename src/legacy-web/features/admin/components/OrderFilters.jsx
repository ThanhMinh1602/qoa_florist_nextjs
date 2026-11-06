import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ViDatePicker from '../../../components/common/ViDatePicker'
import {
  PAYMENT_STATUS_OPTIONS,
  SHIPPING_STATUS_GROUPS,
  SHIPPING_STATUS_LABELS,
} from '../../../constants/customRequestDefaults'
import { ORDER_STATUS_OPTIONS } from '../../../constants/orderStatus'
import {
  ORDER_DATE_FIELD_OPTIONS,
  ORDER_DATE_PRESETS,
  countActiveOrderFilters,
  getOrderDatePresetRange,
  parseFilterValueList,
  summarizeActiveOrderFilters,
  toggleFilterValue,
} from '../../../utils/orderFilters'

const headingClass = 'text-[10px] font-semibold tracking-wide text-on-surface-variant uppercase'
const controlClass =
  'h-8 w-full rounded-lg border border-outline-variant/25 bg-surface-container-lowest px-2.5 text-xs text-on-surface outline-none focus:ring-2 focus:ring-primary/20'

const chipClass = (active) =>
  [
    'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition',
    active
      ? 'bg-primary text-white shadow-sm'
      : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high',
  ].join(' ')

function FilterField({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">{label}</span>
      {children}
    </label>
  )
}

function MultiStatusChips({ label, values, selectedCsv, onToggle, hint }) {
  const selected = new Set(parseFilterValueList(selectedCsv))
  return (
    <div className="min-w-0 md:col-span-2">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-medium text-on-surface-variant">{label}</span>
        {hint ? <span className="text-[10px] text-outline">{hint}</span> : null}
      </div>
      <div className="flex flex-wrap gap-1">
        {values.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => onToggle(item.value)}
            aria-pressed={selected.has(item.value)}
            className={chipClass(selected.has(item.value))}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function OrderFilters({
  filters,
  search,
  onSearchChange,
  onChange,
  onReset,
  expanded = false,
  onToggleExpanded,
}) {
  const activeCount = countActiveOrderFilters({ ...filters, q: search })
  const summaryChips = summarizeActiveOrderFilters(filters)
  const preset = filters.preset || ''

  function handlePreset(id) {
    if (preset === id) {
      onChange({ from: '', to: '' })
      return
    }
    onChange(getOrderDatePresetRange(id))
  }

  function toggleStatus(value) {
    onChange({ status: toggleFilterValue(filters.status, value) })
  }

  function toggleShippingStatus(value) {
    onChange({
      shippingStatus: toggleFilterValue(filters.shippingStatus, value, {
        exclusiveWith: ['needs_delivery'],
      }),
    })
  }

  const shippingChipOptions = [
    { value: 'needs_delivery', label: 'Cần giao' },
    ...SHIPPING_STATUS_GROUPS.flatMap((group) =>
      group.values.map((value) => ({ value, label: SHIPPING_STATUS_LABELS[value] })),
    ),
  ]

  return (
    <section className="overflow-hidden rounded-xl border border-outline-variant/25 bg-surface-container-lowest shadow-sm">
      <header
        className="flex cursor-pointer items-center gap-1.5 px-2 py-1.5 md:px-3"
        onClick={(event) => {
          if (!event.target.closest('[data-filter-search], button')) onToggleExpanded?.()
        }}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MaterialIcon name="tune" className="text-base" />
        </span>
        <div data-filter-search className="relative min-w-0 flex-1 cursor-text">
          <MaterialIcon
            name="search"
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-base text-outline"
          />
          <ImeInput
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Tìm đơn…"
            className={`${controlClass} pl-7`}
          />
        </div>
        {summaryChips.length > 0 ? (
          <div className="hidden min-w-0 items-center gap-1 overflow-hidden sm:flex">
            {summaryChips.slice(0, 3).map((chip) => (
              <span
                key={chip.id}
                className="max-w-[9rem] truncate rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
              >
                {chip.label}
              </span>
            ))}
            {summaryChips.length > 3 ? (
              <span className="text-[10px] font-medium text-outline">+{summaryChips.length - 3}</span>
            ) : null}
          </div>
        ) : null}
        {activeCount > 0 ? (
          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary sm:hidden">
            {activeCount}
          </span>
        ) : null}
        <button
          type="button"
          onClick={onToggleExpanded}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
          aria-expanded={expanded}
          aria-controls="order-filter-panel"
          aria-label={expanded ? 'Thu bộ lọc' : 'Mở bộ lọc'}
          title={expanded ? 'Thu bộ lọc' : 'Mở bộ lọc'}
        >
          <MaterialIcon name="expand_more" className={`text-xl transition-transform duration-300 ease-out motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </header>

      <div
        id="order-filter-panel"
        aria-hidden={!expanded}
        inert={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-outline-variant/20 p-2.5 md:p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-on-surface">Bộ lọc</h3>
            {activeCount > 0 ? (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
              >
                <MaterialIcon name="filter_alt_off" className="text-sm" />
                Xóa lọc ({activeCount})
              </button>
            ) : (
              <span className="text-[11px] text-outline">Tất cả đơn</span>
            )}
          </div>

          <div className="grid gap-3 lg:grid-cols-2 lg:gap-0">
            <div className="min-w-0 lg:border-r lg:border-outline-variant/20 lg:pr-3">
              <h4 className={headingClass}>Thời gian</h4>
              <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                <FilterField label="Theo">
                  <select
                    value={filters.dateField}
                    onChange={(event) => onChange({ dateField: event.target.value })}
                    className={controlClass}
                  >
                    {ORDER_DATE_FIELD_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </FilterField>
                <div className="min-w-0">
                  <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Từ ngày</span>
                  <ViDatePicker label="Từ ngày" value={filters.from} onChange={(from) => onChange({ from })} className={controlClass} />
                </div>
                <div className="min-w-0">
                  <span className="mb-1 block text-[10px] font-medium text-on-surface-variant">Đến ngày</span>
                  <ViDatePicker label="Đến ngày" value={filters.to} onChange={(to) => onChange({ to })} className={controlClass} />
                </div>
              </div>
              <div className="mt-2 flex gap-1 overflow-x-auto overscroll-x-contain touch-pan-x pb-0.5 [-webkit-overflow-scrolling:touch]">
                {ORDER_DATE_PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePreset(item.id)}
                    className={chipClass(preset === item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-w-0 border-t border-outline-variant/20 pt-3 lg:border-t-0 lg:pl-3 lg:pt-0">
              <h4 className={headingClass}>Trạng thái</h4>
              <div className="mt-2 grid grid-cols-1 gap-3">
                <MultiStatusChips
                  label="Xử lý đơn"
                  hint="Chọn nhiều"
                  values={ORDER_STATUS_OPTIONS}
                  selectedCsv={filters.status}
                  onToggle={toggleStatus}
                />
                <MultiStatusChips
                  label="Đơn / giao hàng"
                  hint="Chọn nhiều"
                  values={shippingChipOptions}
                  selectedCsv={filters.shippingStatus}
                  onToggle={toggleShippingStatus}
                />
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <FilterField label="Thanh toán">
                    <select
                      value={filters.paymentStatus}
                      onChange={(event) => onChange({ paymentStatus: event.target.value })}
                      className={controlClass}
                    >
                      <option value="">Tất cả</option>
                      {PAYMENT_STATUS_OPTIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </FilterField>
                  <label className="flex items-center gap-2 rounded-lg border border-outline-variant/25 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface">
                    <input type="checkbox" checked={Boolean(filters.duplicates)} onChange={(event) => onChange({ duplicates: event.target.checked })} />
                    Chỉ đơn có thể trùng
                  </label>
                </div>
              </div>
              <p className="mt-1.5 text-[10px] text-on-surface-variant">So khớp số điện thoại, ngày ship, sản phẩm, số lượng và tổng tiền.</p>
            </div>
          </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default OrderFilters

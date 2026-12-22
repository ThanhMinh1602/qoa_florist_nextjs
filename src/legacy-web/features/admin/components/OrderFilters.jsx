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

const headingClass = 'text-[13px] font-semibold text-on-surface'
const controlClass =
  'h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition-[border-color,box-shadow] hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12'

const chipClass = (active) =>
  [
    'min-h-9 shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition',
    active
      ? 'bg-primary text-on-primary shadow-card'
      : 'border border-line bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low',
  ].join(' ')

function FilterField({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">{label}</span>
      {children}
    </label>
  )
}

function MultiStatusChips({ label, values, selectedCsv, onToggle, hint }) {
  const selected = new Set(parseFilterValueList(selectedCsv))
  return (
    <div className="min-w-0 md:col-span-2">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-on-surface-variant">{label}</span>
        {hint ? <span className="text-xs text-outline">{hint}</span> : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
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
    <section className="overflow-hidden rounded-2xl border border-line bg-surface-container-lowest shadow-card">
      <header
        className="flex cursor-pointer items-center gap-1.5 px-2.5 py-2 md:px-3"
        onClick={(event) => {
          if (!event.target.closest('[data-filter-search], button')) onToggleExpanded?.()
        }}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
          <MaterialIcon name="tune" className="text-base" />
        </span>
        <div data-filter-search className="relative min-w-0 flex-1 cursor-text">
          <MaterialIcon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1.15rem] text-outline"
          />
          <ImeInput
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Tìm đơn…"
            aria-label="Tìm đơn"
            className={`${controlClass} pl-9`}
          />
        </div>
        {summaryChips.length > 0 ? (
          <div className="hidden min-w-0 items-center gap-1 overflow-hidden sm:flex">
            {summaryChips.slice(0, 3).map((chip) => (
              <span
                key={chip.id}
                className="max-w-[9rem] truncate rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
              >
                {chip.label}
              </span>
            ))}
            {summaryChips.length > 3 ? (
              <span className="text-xs font-medium text-outline">+{summaryChips.length - 3}</span>
            ) : null}
          </div>
        ) : null}
        {activeCount > 0 ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary sm:hidden">
            {activeCount}
          </span>
        ) : null}
        <button
          type="button"
          onClick={onToggleExpanded}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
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
          <div className="border-t border-line p-3 md:p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-on-surface">Bộ lọc</h3>
            {activeCount > 0 ? (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
              >
                <MaterialIcon name="filter_alt_off" className="text-sm" />
                Xóa lọc ({activeCount})
              </button>
            ) : (
              <span className="text-[13px] text-outline">Tất cả đơn</span>
            )}
          </div>

          <div className="grid gap-3 lg:grid-cols-2 lg:gap-0">
            <div className="min-w-0 lg:border-r lg:border-line lg:pr-3">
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
                  <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Từ ngày</span>
                  <ViDatePicker label="Từ ngày" value={filters.from} onChange={(from) => onChange({ from })} className={controlClass} />
                </div>
                <div className="min-w-0">
                  <span className="mb-1 block text-[13px] font-medium text-on-surface-variant">Đến ngày</span>
                  <ViDatePicker label="Đến ngày" value={filters.to} onChange={(to) => onChange({ to })} className={controlClass} />
                </div>
              </div>
              <div className="mt-3 flex gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x pb-0.5 [-webkit-overflow-scrolling:touch]">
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

            <div className="min-w-0 border-t border-line pt-3 lg:border-t-0 lg:pl-3 lg:pt-0">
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
                  <label className="flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface">
                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={Boolean(filters.duplicates)} onChange={(event) => onChange({ duplicates: event.target.checked })} />
                    Chỉ đơn có thể trùng
                  </label>
                </div>
              </div>
              <p className="mt-2 text-xs text-outline">So khớp số điện thoại, ngày ship, sản phẩm, số lượng và tổng tiền.</p>
            </div>
          </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default OrderFilters

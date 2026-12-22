import { AnimatePresence, motion } from 'framer-motion'
import ViDatePicker from '../../../components/common/ViDatePicker'
import { Button, FilterChip, Select } from '../../../components/ui'
import { PAYMENT_STATUS_OPTIONS, SHIPPING_STATUS_GROUPS, SHIPPING_STATUS_LABELS } from '../../../constants/customRequestDefaults'
import { ORDER_STATUS_OPTIONS } from '../../../constants/orderStatus'
import { durations, easings } from '../../../lib/motion'
import {
  ORDER_DATE_FIELD_OPTIONS,
  ORDER_DATE_PRESETS,
  countActiveOrderFilters,
  getOrderDatePresetRange,
  parseFilterValueList,
  toggleFilterValue,
} from '../../../utils/orderFilters'

const dateControl =
  'h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition-[border-color,box-shadow] hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12'

function ChipGroup({ label, hint, options, selectedCsv, onToggle }) {
  const selected = new Set(parseFilterValueList(selectedCsv))
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-dense font-medium text-warm-700">
        {label}
        {hint ? <span className="ml-1.5 font-normal text-warm-500">{hint}</span> : null}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((item) => (
          <FilterChip key={item.value} selected={selected.has(item.value)} onClick={() => onToggle(item.value)}>{item.label}</FilterChip>
        ))}
      </div>
    </div>
  )
}

/**
 * Bảng lọc nâng cao (mở/đóng có hoạt ảnh). Ô tìm kiếm + nút mở nằm ở thanh công cụ của trang.
 * filters: kết quả parseOrderFiltersFromSearch · onChange(patch) · onReset()
 */
function OrderFilters({ filters, search, open, onChange, onReset }) {
  const activeCount = countActiveOrderFilters({ ...filters, q: search })
  const preset = filters.preset || ''
  const shippingOptions = [
    { value: 'needs_delivery', label: 'Cần giao' },
    ...SHIPPING_STATUS_GROUPS.flatMap((group) => group.values.map((value) => ({ value, label: SHIPPING_STATUS_LABELS[value] }))),
  ]

  function handlePreset(id) {
    onChange(preset === id ? { from: '', to: '' } : getOrderDatePresetRange(id))
  }

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          key="filters"
          id="order-filter-panel"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: durations.base, ease: easings.standard }}
          className="overflow-hidden"
        >
          <div className="mt-2 rounded-panel border border-line bg-surface-container-lowest p-4 shadow-e1">
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <h3 className="text-title-sm font-semibold text-on-surface">Thời gian</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Select label="Theo" value={filters.dateField} options={ORDER_DATE_FIELD_OPTIONS} onChange={(event) => onChange({ dateField: event.target.value })} />
                  <div className="min-w-0">
                    <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Từ ngày</span>
                    <ViDatePicker label="Từ ngày" value={filters.from} onChange={(from) => onChange({ from })} className={dateControl} />
                  </div>
                  <div className="min-w-0">
                    <span className="mb-1.5 block text-[13px] font-medium text-on-surface-variant">Đến ngày</span>
                    <ViDatePicker label="Đến ngày" value={filters.to} onChange={(to) => onChange({ to })} className={dateControl} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ORDER_DATE_PRESETS.map((item) => (
                    <FilterChip key={item.id} selected={preset === item.id} onClick={() => handlePreset(item.id)}>{item.label}</FilterChip>
                  ))}
                </div>
              </div>

              <div className="min-w-0 space-y-3">
                <h3 className="text-title-sm font-semibold text-on-surface">Trạng thái</h3>
                <ChipGroup label="Làm hàng" hint="chọn nhiều" options={ORDER_STATUS_OPTIONS} selectedCsv={filters.status} onToggle={(value) => onChange({ status: toggleFilterValue(filters.status, value) })} />
                <ChipGroup
                  label="Giao hàng"
                  hint="chọn nhiều"
                  options={shippingOptions}
                  selectedCsv={filters.shippingStatus}
                  onToggle={(value) => onChange({ shippingStatus: toggleFilterValue(filters.shippingStatus, value, { exclusiveWith: ['needs_delivery'] }) })}
                />
                <div className="flex flex-wrap items-end gap-3">
                  <Select label="Thanh toán" className="w-full sm:w-56" value={filters.paymentStatus} placeholder="Tất cả" options={PAYMENT_STATUS_OPTIONS} onChange={(event) => onChange({ paymentStatus: event.target.value })} />
                  <FilterChip className="h-10" selected={Boolean(filters.duplicates)} onClick={() => onChange({ duplicates: !filters.duplicates })} title="So khớp số điện thoại, ngày ship, sản phẩm, số lượng và tổng tiền">
                    Chỉ đơn có thể trùng
                  </FilterChip>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
              <p className="text-dense text-warm-600">{activeCount ? `${activeCount} bộ lọc đang áp dụng` : 'Đang xem tất cả đơn'}</p>
              <Button variant="ghost" size="sm" icon="filter_alt_off" disabled={!activeCount} onClick={onReset}>Xóa lọc</Button>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export default OrderFilters

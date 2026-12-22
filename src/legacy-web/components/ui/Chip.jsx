import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

const TONES = {
  neutral: 'border-line-strong bg-surface-container-lowest text-on-surface',
  brand: 'border-transparent bg-primary-fixed text-primary',
  success: 'border-success-line bg-success-soft text-success',
  warning: 'border-warning-line bg-warning-soft text-warning',
  info: 'border-info-line bg-info-soft text-info',
  danger: 'border-danger-line bg-danger-soft text-danger',
  rose: 'border-rose-line bg-rose-soft text-rose',
}

/**
 * Chip tĩnh (giá trị đã chọn, tag). onRemove → hiện nút ×.
 *   <Chip icon="local_shipping" onRemove={clear}>VTP: Đang giao</Chip>
 */
function Chip({ tone = 'neutral', icon, onRemove, removeLabel = 'Bỏ', className, children }) {
  return (
    <span
      className={cx(
        'inline-flex h-7 max-w-full items-center gap-1 rounded-item border pl-2 text-dense font-medium',
        onRemove ? 'pr-0.5' : 'pr-2',
        TONES[tone] || TONES.neutral,
        className,
      )}
    >
      {icon ? <MaterialIcon name={icon} className="shrink-0 text-[1rem] opacity-80" /> : null}
      <span className="truncate">{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${removeLabel} ${typeof children === 'string' ? children : ''}`.trim()}
          className="ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] opacity-70 transition-opacity hover:bg-black/5 hover:opacity-100"
        >
          <MaterialIcon name="close" className="text-[0.95rem]" />
        </button>
      ) : null}
    </span>
  )
}

/**
 * Chip lọc bật/tắt (aria-pressed). Đang bật: nền mực nâu nhạt, viền đậm.
 *   <FilterChip selected={unpaid} onClick={() => setUnpaid(!unpaid)} count={12}>Chưa thu</FilterChip>
 * menu: thêm mũi tên ▾ khi chip mở menu chọn giá trị (bọc trong DropdownMenu trigger).
 */
export function FilterChip({ selected = false, icon, count, menu = false, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={menu ? undefined : selected}
      className={cx(
        'inline-flex h-8 pointer-coarse:h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-dense font-medium transition-colors duration-(--motion-fast)',
        selected
          ? 'border-primary/35 bg-primary-fixed text-primary'
          : 'border-line-strong bg-surface-container-lowest text-warm-700 hover:border-warm-400 hover:text-on-surface',
        className,
      )}
      {...props}
    >
      {selected && !icon && !menu ? <MaterialIcon name="check" className="-ml-0.5 text-[1rem]" /> : null}
      {icon ? <MaterialIcon name={icon} className="-ml-0.5 text-[1rem]" /> : null}
      {children}
      {count !== undefined ? (
        <span className={cx('font-num text-caption', selected ? 'text-primary/75' : 'text-warm-600')}>{count}</span>
      ) : null}
      {menu ? <MaterialIcon name="expand_more" className="-mr-1 text-[1rem] opacity-70" /> : null}
    </button>
  )
}

export default Chip

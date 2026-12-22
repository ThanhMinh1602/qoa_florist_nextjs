import { useRef } from 'react'
import { cx } from './cx'

/**
 * <Tabs items={[{ value: 'all', label: 'Tất cả', count: 12 }]} value={tab} onChange={setTab} />
 * variant="underline" (mặc định, đầu trang) | "segmented" (bộ lọc gọn trong toolbar).
 * Phím ←/→ chuyển tab. Nội dung panel do trang tự render theo `value`.
 */
function Tabs({ items, value, onChange, variant = 'underline', label, className }) {
  const listRef = useRef(null)
  const segmented = variant === 'segmented'

  function onKeyDown(event) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const index = items.findIndex((item) => item.value === value)
    const step = event.key === 'ArrowRight' ? 1 : -1
    const next = items[(index + step + items.length) % items.length]
    onChange(next.value)
    listRef.current?.querySelector(`[data-value="${CSS.escape(String(next.value))}"]`)?.focus()
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx(
        'flex max-w-full overflow-x-auto [scrollbar-width:none]',
        segmented ? 'inline-flex gap-0.5 rounded-field bg-warm-200/70 p-1' : 'gap-1 shadow-[inset_0_-1px_0_var(--color-line)]',
        className,
      )}
    >
      {items.map((item) => {
        const selected = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            data-value={item.value}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors',
              segmented
                ? cx('h-8 pointer-coarse:h-10 rounded-item px-3', selected ? 'bg-surface-container-lowest text-on-surface shadow-e1' : 'text-warm-600 hover:text-on-surface')
                : cx('h-10 pointer-coarse:h-11 border-b-2 px-3', selected ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-primary'),
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span className={cx('rounded-full px-1.5 text-xs tabular-nums', selected ? 'bg-primary-fixed text-primary' : 'bg-surface-container text-on-surface-variant')}>
                {item.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs

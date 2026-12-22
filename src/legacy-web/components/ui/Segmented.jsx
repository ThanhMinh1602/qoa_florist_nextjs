import { useId, useRef } from 'react'
import { motion } from 'framer-motion'
import MaterialIcon from '../common/MaterialIcon'
import { springs } from '../../lib/motion'
import { cx } from './cx'

const SIZES = {
  sm: { root: 'h-8 pointer-coarse:h-10 p-0.5', item: 'h-7 pointer-coarse:h-9 px-2.5 text-dense', radius: 'rounded-[8px]' },
  md: { root: 'h-10 pointer-coarse:h-11 p-1', item: 'h-8 pointer-coarse:h-9 px-3 text-body', radius: 'rounded-item' },
}

/**
 * Bộ chọn 1-trong-N (radiogroup) với "thumb" trắng trượt theo lựa chọn.
 *   <Segmented label="Mật độ" value={density} onChange={setDensity}
 *     options={[{ value: 'comfortable', label: 'Thoáng' }, { value: 'compact', label: 'Gọn', icon: 'density_small' }]} />
 * ←/→ chuyển lựa chọn. Khác Tabs: dùng cho giá trị/bộ lọc, không đổi panel nội dung.
 */
function Segmented({ options, value, onChange, label, size = 'md', block = false, className }) {
  const layoutId = useId()
  const rootRef = useRef(null)
  const sizes = SIZES[size] || SIZES.md

  function onKeyDown(event) {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const enabled = options.filter((option) => !option.disabled)
    const index = enabled.findIndex((option) => option.value === value)
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1
    const next = enabled[(index + step + enabled.length) % enabled.length]
    onChange(next.value)
    rootRef.current?.querySelector(`[data-value="${CSS.escape(String(next.value))}"]`)?.focus()
  }

  return (
    <div
      ref={rootRef}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx('relative inline-flex items-center gap-0.5 rounded-field bg-warm-200/70', sizes.root, block && 'flex w-full', className)}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            data-value={option.value}
            aria-checked={selected}
            aria-label={option.ariaLabel}
            disabled={option.disabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cx(
              'relative inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-colors duration-(--motion-fast) disabled:opacity-40',
              sizes.item,
              sizes.radius,
              block && 'flex-1',
              selected ? 'text-on-surface' : 'text-warm-600 hover:text-on-surface',
            )}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                aria-hidden="true"
                className={cx('absolute inset-0 bg-surface-container-lowest shadow-e1', sizes.radius)}
                transition={springs.snappy}
              />
            ) : null}
            {option.icon ? <MaterialIcon name={option.icon} className="relative text-[1rem]" /> : null}
            {option.label ? <span className="relative truncate">{option.label}</span> : null}
            {option.count !== undefined ? <span className="relative font-num text-caption text-warm-600">{option.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export default Segmented

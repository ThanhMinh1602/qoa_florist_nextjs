import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

const VARIANTS = {
  ghost: 'text-on-surface-variant hover:bg-surface-container hover:text-primary',
  secondary: 'border border-line-strong bg-surface-container-lowest text-primary hover:bg-surface-container-low',
  primary: 'bg-primary text-on-primary hover:bg-primary-container',
  danger: 'text-danger hover:bg-danger-soft',
}

const SIZES = {
  sm: 'h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11 rounded-lg text-[1.1rem]',
  md: 'h-10 w-10 pointer-coarse:h-11 pointer-coarse:w-11 rounded-xl text-[1.25rem]',
}

/** Nút chỉ có icon — `label` bắt buộc (aria-label + tooltip). */
function IconButton({ icon, label, variant = 'ghost', size = 'md', filled = false, className, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex shrink-0 items-center justify-center transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant] || VARIANTS.ghost,
        SIZES[size] || SIZES.md,
        className,
      )}
      {...props}
    >
      <MaterialIcon name={icon} filled={filled} />
    </button>
  )
}

export default IconButton

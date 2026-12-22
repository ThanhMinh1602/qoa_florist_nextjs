import MaterialIcon from '../common/MaterialIcon'
import { cx } from './cx'

const VARIANTS = {
  primary: 'bg-primary text-on-primary shadow-card hover:bg-primary-container',
  secondary: 'border border-line-strong bg-surface-container-lowest text-primary hover:border-primary/30 hover:bg-surface-container-low',
  ghost: 'text-on-surface-variant hover:bg-surface-container hover:text-primary',
  danger: 'bg-danger text-white shadow-card hover:bg-danger/90',
  /** Accent đất hồng — hiếm, tối đa 1 nút/màn (CTA đặc biệt). Hành động chính thường vẫn là primary nâu. */
  accent: 'bg-accent text-white shadow-card hover:bg-clay-700',
}

const SIZES = {
  sm: 'h-8 pointer-coarse:h-10 gap-1.5 rounded-lg px-3 text-[13px]',
  md: 'h-10 pointer-coarse:h-11 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-5 text-[15px]',
}

const ICON_SIZES = { sm: 'text-[1rem]', md: 'text-[1.15rem]', lg: 'text-[1.25rem]' }

/**
 * <Button variant="primary|secondary|ghost|danger|accent" size="sm|md|lg" icon="add" loading>
 * as={Link} to="/x" để dùng như link.
 */
function Button({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  block = false,
  disabled,
  className,
  children,
  ...props
}) {
  const isButton = Component === 'button'
  const iconClass = ICON_SIZES[size]
  return (
    <Component
      {...(isButton ? { type: 'button', disabled: disabled || loading } : { 'aria-disabled': disabled || undefined })}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55 motion-reduce:transition-none motion-reduce:active:scale-100',
        VARIANTS[variant] || VARIANTS.primary,
        SIZES[size] || SIZES.md,
        block && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? (
        <MaterialIcon name="progress_activity" className={cx(iconClass, 'animate-spin')} />
      ) : icon ? (
        <MaterialIcon name={icon} className={iconClass} />
      ) : null}
      {children}
      {iconRight && !loading ? <MaterialIcon name={iconRight} className={iconClass} /> : null}
    </Component>
  )
}

export default Button

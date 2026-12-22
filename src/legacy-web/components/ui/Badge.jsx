import { cx } from './cx'

const TONES = {
  neutral: 'bg-surface-container text-on-surface-variant',
  brand: 'bg-primary-fixed text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  danger: 'bg-danger-soft text-danger',
  rose: 'bg-rose-soft text-rose',
}

/** <Badge tone="success" dot>Đã giao</Badge> */
function Badge({ tone = 'neutral', dot = false, className, children, ...props }) {
  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium leading-5',
        TONES[tone] || TONES.neutral,
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" /> : null}
      <span className="truncate">{children}</span>
    </span>
  )
}

export default Badge

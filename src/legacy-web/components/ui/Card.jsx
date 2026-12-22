import { cx } from './cx'

const PADDING = { none: '', sm: 'p-3', md: 'p-4 lg:p-5', lg: 'p-5 lg:p-6' }

/** Thẻ nội dung — trắng đặc, viền mảnh, bóng nhẹ. Không dùng glass. */
function Card({ as: Component = 'section', padding = 'md', className, children, ...props }) {
  return (
    <Component
      className={cx('rounded-2xl border border-line bg-surface-container-lowest shadow-card', PADDING[padding], className)}
      {...props}
    >
      {children}
    </Component>
  )
}

/** Đầu thẻ: tiêu đề + mô tả + action bên phải */
export function CardHeader({ title, subtitle, actions, className }) {
  return (
    <div className={cx('mb-3 flex flex-wrap items-start justify-between gap-2', className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold leading-snug text-on-surface">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-[13px] text-on-surface-variant">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export default Card

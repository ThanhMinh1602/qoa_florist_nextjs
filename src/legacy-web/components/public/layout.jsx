const CONTAINER = {
  default: 'max-w-[84rem]',
  narrow: 'max-w-3xl',
  wide: 'max-w-[96rem]',
}

/** Khung ngang trang public: max-width + lề --public-gutter (20 / 32 / 48px). */
export function Container({ as: Tag = 'div', size = 'default', className = '', children, ...rest }) {
  return (
    <Tag
      className={['mx-auto w-full px-(--public-gutter)', CONTAINER[size] ?? CONTAINER.default, className].join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  )
}

const TONE = {
  paper: '',
  linen: 'grain bg-linen',
  blush: 'grain bg-blush',
  ink: 'grain bg-ink text-paper',
}

const SPACING = {
  sm: 'py-12 sm:py-16',
  md: 'py-16 sm:py-20 lg:py-28',
  lg: 'py-20 sm:py-28 lg:py-36',
}

/** Section public: nhịp dọc chuẩn + nền theo tone. scroll-mt để link #id không bị header che. */
export function Section({ as: Tag = 'section', id, tone = 'paper', spacing = 'md', className = '', children, ...rest }) {
  return (
    <Tag
      id={id}
      className={['relative scroll-mt-(--site-header-h)', TONE[tone] ?? '', SPACING[spacing] ?? SPACING.md, className].join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  )
}

/**
 * Nhãn nhỏ trên tiêu đề section: số thứ tự (tuỳ chọn) + gạch mảnh + nhãn. Chữ thường, không viết hoa.
 * tone="paper" khi nằm trên nền ink.
 */
export function Eyebrow({ index, tone = 'ink', className = '', children }) {
  return (
    <p
      className={[
        'flex items-center gap-3 text-sm font-medium',
        tone === 'paper' ? 'text-paper/70' : 'text-ink-muted',
        className,
      ].join(' ')}
    >
      {index != null ? (
        <span className={['font-editorial text-base tabular-nums', tone === 'paper' ? 'text-petal-soft' : 'text-petal'].join(' ')}>
          {index}
        </span>
      ) : null}
      {index != null ? <span aria-hidden="true" className="h-px w-8 bg-current opacity-40" /> : null}
      <span>{children}</span>
    </p>
  )
}

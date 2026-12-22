import { cx } from './cx'

/** true trên macOS/iOS — dùng để hiện ⌘ thay vì Ctrl */
export function isApplePlatform() {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent)
}

/** Ký hiệu phím bổ trợ theo nền tảng: "⌘" hoặc "Ctrl" */
export function modKeyLabel() {
  return isApplePlatform() ? '⌘' : 'Ctrl'
}

/**
 * Gợi ý phím: <Kbd>⌘</Kbd><Kbd>K</Kbd> hoặc <Kbd keys={['mod', 'K']} /> ("mod" → ⌘/Ctrl).
 * tone="onDark" khi đặt trên nền tối (nút primary).
 */
function Kbd({ keys, tone = 'default', className, children }) {
  const base = cx(
    'inline-flex h-5 min-w-5 items-center justify-center rounded-item px-1 font-num text-[11px] font-medium leading-none',
    tone === 'onDark'
      ? 'bg-white/15 text-on-primary/90'
      : 'border border-line-strong bg-surface-container-lowest text-warm-600 shadow-[inset_0_-1px_0_var(--color-line)]',
  )
  if (keys) {
    return (
      <span className={cx('inline-flex items-center gap-0.5', className)}>
        {keys.map((key) => (
          <kbd key={key} className={base}>{key === 'mod' ? modKeyLabel() : key}</kbd>
        ))}
      </span>
    )
  }
  return <kbd className={cx(base, className)}>{children}</kbd>
}

export default Kbd

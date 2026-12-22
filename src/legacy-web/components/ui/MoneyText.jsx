import { cx } from './cx'

const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })

/**
 * "1.250.000₫", âm → "−1.250.000₫" (dấu trừ thật U+2212). Rỗng/không phải số → "—".
 * signed: thêm "+" cho số dương (dùng ở cột thu/chi).
 */
export function formatVnd(value, { unit = true, signed = false } = {}) {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Math.round(Number(value))
  if (!Number.isFinite(amount)) return '—'
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : ''
  return `${sign}${vnd.format(Math.abs(amount))}${unit ? '₫' : ''}`
}

/** <MoneyText value={-120000} /> — số âm tô đỏ, luôn tabular-nums để cột thẳng hàng. */
function MoneyText({ value, unit = true, signed = false, muteZero = false, className, ...props }) {
  const amount = Math.round(Number(value))
  return (
    <span
      className={cx(
        'whitespace-nowrap font-num tabular-nums',
        amount < 0 && 'text-danger',
        muteZero && amount === 0 && 'text-outline',
        className,
      )}
      {...props}
    >
      {formatVnd(value, { unit, signed })}
    </span>
  )
}

export default MoneyText

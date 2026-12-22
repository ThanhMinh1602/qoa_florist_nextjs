import { formatMoneyTyping, parseMoneyInput } from '../../../utils/money'
import NumericInput from '../../../components/common/NumericInput'

// Cho phép số âm (COD hoàn khách): giữ '-' đứng đầu; '-' đơn lẻ là trạng thái đang gõ.
function parseSignedMoney(raw) {
  const text = String(raw ?? '')
  const negative = text.includes('-')
  const digits = parseMoneyInput(text)
  if (digits === '') return negative ? '-' : ''
  return negative ? -digits : digits
}

function formatSignedMoney(value) {
  if (value === '-') return '-'
  const amount = Number(value)
  return amount < 0 ? `-${formatMoneyTyping(-amount)}` : formatMoneyTyping(value)
}

function MoneyInput({ value, onChange, className = '', placeholder = '0', allowNegative = false, ...props }) {
  return (
    <NumericInput
      autoComplete="off"
      placeholder={placeholder}
      value={value}
      parse={allowNegative ? parseSignedMoney : parseMoneyInput}
      format={allowNegative ? formatSignedMoney : formatMoneyTyping}
      // Bàn phím số của điện thoại không có dấu trừ.
      inputMode={allowNegative ? 'text' : undefined}
      onChange={onChange}
      {...props}
      className={`tabular-nums ${className}`.trim()}
    />
  )
}

export default MoneyInput

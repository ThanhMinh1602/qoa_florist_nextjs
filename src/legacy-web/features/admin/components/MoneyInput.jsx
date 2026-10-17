import { formatMoneyTyping, parseMoneyInput } from '../../../utils/money'
import NumericInput from '../../../components/common/NumericInput'

function MoneyInput({ value, onChange, className = '', placeholder = '0', ...props }) {
  return (
    <NumericInput
      autoComplete="off"
      placeholder={placeholder}
      value={value}
      parse={parseMoneyInput}
      format={formatMoneyTyping}
      onChange={onChange}
      {...props}
      className={`tabular-nums ${className}`.trim()}
    />
  )
}

export default MoneyInput

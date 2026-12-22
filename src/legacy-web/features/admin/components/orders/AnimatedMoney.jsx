import { AnimatedNumber, formatVnd } from '../../../../components/ui'

/** AnimatedNumber (components/ui) cho tiền, có tuỳ chọn bỏ đơn vị "₫" ở chỗ hẹp. */
function AnimatedMoney({ value, unit = true, duration = 0.5, className }) {
  return <AnimatedNumber money value={value} duration={duration} format={(amount) => formatVnd(amount, { unit })} className={className} />
}

export default AnimatedMoney

import { ORDER_STATUS_OPTIONS } from '../../../constants/orderStatus'

export default function OrderStatusOptions() {
  return ORDER_STATUS_OPTIONS.map((item) => (
    <option key={item.value} value={item.value}>{item.label}</option>
  ))
}

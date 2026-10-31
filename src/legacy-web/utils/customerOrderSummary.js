import { formatDeliverySlotDisplay, formatViDate } from './dateFormat'
import { formatMoney } from './money'

/** Nội dung xác nhận đơn dành cho khách; không đưa ghi chú vận hành vào tin nhắn. */
export function buildCustomerOrderSummary(order) {
  const shopName = process.env.NEXT_PUBLIC_SHOP_NAME || 'QOA Florist'
  const lines = [
    `${shopName.toUpperCase()} — XÁC NHẬN ĐƠN HÀNG`,
    `Mã đơn: ${order.code}`,
    `Khách hàng: ${order.primaryName || 'Quý khách'}`,
  ]

  if (order.secondaryPhone) lines.push(`Số điện thoại: ${order.secondaryPhone}`)
  if (order.neededDate) lines.push(`Ngày giao: ${formatViDate(order.neededDate) || order.neededDate}`)
  const deliverySlot = formatDeliverySlotDisplay(order.raw?.deliveryTimeSlot || order.shipTime)
  if (deliverySlot && deliverySlot !== formatViDate(order.neededDate)) {
    lines.push(`Khung giờ giao: ${deliverySlot}`)
  }
  if (order.addressLine) lines.push(`Địa chỉ giao: ${order.addressLine}`)

  if (order.items?.length) {
    lines.push('', 'SẢN PHẨM')
    order.items.forEach((item) => {
      const quantity = Math.max(1, Number(item.quantity) || 1)
      const color = item.color ? `, màu ${item.color}` : ''
      const amount = Number(item.unitPrice) > 0 ? ` — ${formatMoney(Number(item.unitPrice) * quantity)}` : ''
      lines.push(`• ${item.productName || 'Sản phẩm'} ×${quantity}${color}${amount}`)
    })
  }

  if (order.addOnItems?.length) {
    lines.push('', 'YÊU CẦU THÊM')
    order.addOnItems.forEach((item) => {
      const quantity = Math.max(1, Number(item.quantity) || 1)
      const lineTotal = (Number(item.amount) || 0) * quantity
      const amount = lineTotal > 0 ? ` — ${formatMoney(lineTotal)}` : ''
      lines.push(`• ${item.name || 'Yêu cầu thêm'}${quantity > 1 ? ` ×${quantity}` : ''}${amount}`)
    })
  }

  lines.push('', `Tổng sản phẩm: ${formatMoney(order.productsTotal)}`)
  if (Number(order.addOnAmount) > 0) lines.push(`Yêu cầu thêm: ${formatMoney(order.addOnAmount)}`)
  lines.push(`Tổng đơn: ${formatMoney(order.subtotal)}`)
  if (Number(order.shippingFee) > 0) lines.push(`Phí giao hàng: ${formatMoney(order.shippingFee)}`)
  if (Number(order.deposit) > 0) lines.push(`Đã cọc / chuyển khoản: ${formatMoney(order.deposit)}`)
  lines.push(`Còn thanh toán: ${formatMoney(order.codAmount)}`)
  lines.push('', 'Cảm ơn quý khách đã đặt hoa tại shop!')
  return lines.join('\n')
}

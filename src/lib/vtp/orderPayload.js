// Dựng payload /v2/order/createOrderNlp từ đơn QOA. Thuần: không I/O, test được bằng node --test.
const MAX_BYTES = 150
const bytes = (s) => Buffer.byteLength(String(s ?? ''), 'utf8')

/** Cắt chuỗi theo số byte UTF-8, không cắt giữa ký tự. */
export function truncateBytes(text, max = MAX_BYTES) {
  let out = ''
  for (const ch of String(text ?? '')) {
    if (bytes(out + ch) > max) break
    out += ch
  }
  return out
}

/** Chuẩn hóa SĐT VN → 0xxxxxxxxx; '' nếu không hợp lệ. */
export function normalizeVnPhone(raw) {
  let d = String(raw ?? '').replace(/\D/g, '')
  if (d.startsWith('84') && d.length >= 11) d = `0${d.slice(2)}`
  return /^0\d{9}$/.test(d) ? d : ''
}

const itemName = (it) => String(it.productName || it.name || 'Sản phẩm').trim()

/** Số lần đặt (1 = lần đầu). Lần sau thêm hậu tố -2, -3 để qua CHECK_UNIQUE. */
export function nextOrderNumber(order) {
  const n = (Number(order.vtp?.attempt) || 0) + 1
  return n > 1 ? `${order.invoiceCode}-${n}` : order.invoiceCode
}

export function buildVtpOrderPayload(order, settings = {}) {
  const errors = []
  const warnings = []
  const sender = settings.sender || {}

  if (!order.invoiceCode) errors.push('Đơn chưa có mã đơn')
  if (order.deletedAt) errors.push('Đơn đã xóa')
  if (order.status === 'cancelled' || order.shippingStatus === 'cancelled') errors.push('Đơn đã hủy')
  else if (!['pending', 'booking', undefined, ''].includes(order.shippingStatus)) errors.push('Trạng thái giao không cho phép lên đơn')
  if (String(order.shippingTrackingCode || '').trim()) errors.push('Đơn đã có mã vận đơn')

  if (!sender.name || !sender.address || !normalizeVnPhone(sender.phone)) errors.push('Thiếu thông tin người gửi (cài đặt VTP)')
  else if (bytes(sender.address) > MAX_BYTES) errors.push('Địa chỉ người gửi quá 150 byte')

  const receiverName = String(order.deliveryRecipientName || order.customerName || '').trim()
  const receiverPhone = normalizeVnPhone(order.deliveryPhone || order.customerPhone)
  const receiverAddress = String(order.deliveryAddress || '').trim()
  if (!receiverName) errors.push('Thiếu tên người nhận')
  if (!receiverPhone) errors.push('SĐT người nhận thiếu hoặc sai định dạng')
  if (!receiverAddress) errors.push('Thiếu địa chỉ người nhận')
  else if (bytes(receiverAddress) > MAX_BYTES) errors.push(`Địa chỉ người nhận ${bytes(receiverAddress)} byte, quá 150 — hãy rút gọn`)

  const items = Array.isArray(order.items) ? order.items : []
  const qtyOf = (it) => Math.max(1, Math.trunc(Number(it.quantity) || 1))
  const totalQty = items.reduce((s, it) => s + qtyOf(it), 0) || 1
  const goodsValue = Number(order.subtotal) || items.reduce((s, it) => s + (Number(it.unitPrice) || 0) * qtyOf(it), 0)
  const fullName = items.map((it) => `${qtyOf(it)}x ${itemName(it)}${it.color ? ` (${it.color})` : ''}`).join(', ') || 'Hàng hóa'
  const productName = truncateBytes(fullName)
  if (productName !== fullName) warnings.push('Tên hàng dài, đã cắt bớt')

  const weight = Math.max(1, Math.round(Number(settings.defaultWeightGram) || 1000))
  const perItemWeight = Math.max(1, Math.floor(weight / Math.max(items.length, 1)))

  const cod = Number(order.codAmount) || 0
  if (cod < 0) errors.push('COD âm (hoàn khách), không lên đơn thu hộ được')
  const hasCod = cod > 0
  const codPayment = [1, 2, 3, 4].includes(Number(settings.codPayment)) ? Number(settings.codPayment) : 3

  const fullNote = [settings.defaultNote, order.deliveryNote].filter(Boolean).join('. ')
  const note = truncateBytes(fullNote)
  if (note !== fullNote) warnings.push('Ghi chú dài, đã cắt bớt')

  const payload = {
    ORDER_NUMBER: nextOrderNumber(order),
    CHECK_UNIQUE: true,
    ENABLE_SORT_CODE: false,
    SENDER_FULLNAME: sender.name || '',
    SENDER_PHONE: normalizeVnPhone(sender.phone),
    SENDER_ADDRESS: sender.address || '',
    RECEIVER_FULLNAME: receiverName,
    RECEIVER_PHONE: receiverPhone,
    RECEIVER_ADDRESS: receiverAddress,
    PRODUCT_NAME: productName,
    PRODUCT_QUANTITY: totalQty,
    PRODUCT_PRICE: goodsValue,
    PRODUCT_WEIGHT: weight,
    PRODUCT_TYPE: 'HH',
    ORDER_PAYMENT: hasCod ? codPayment : 1,
    ORDER_SERVICE: settings.service || 'VSL7',
    ORDER_SERVICE_ADD: settings.serviceAdd || null,
    ORDER_NOTE: note,
    MONEY_COLLECTION: hasCod ? cod : 0,
    PRODUCT_DETAIL: items.map((it) => ({
      PRODUCT_NAME: truncateBytes(itemName(it)),
      PRODUCT_QUANTITY: qtyOf(it),
      PRODUCT_PRICE: (Number(it.unitPrice) || 0) * qtyOf(it),
      PRODUCT_WEIGHT: perItemWeight,
    })),
  }
  return { payload, errors, warnings }
}

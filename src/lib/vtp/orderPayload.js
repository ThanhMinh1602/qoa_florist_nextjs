// Dựng payload /v2/order/createOrder (bản dùng ID tỉnh/huyện/xã) từ đơn QOA. Thuần: không I/O, test được bằng node --test.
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

// Một chỗ đổi nếu VTP không nhận '-' (vd: .replace(/-/g, '')).
const orderNumberOf = (code) => String(code)

/** Số lần đặt (1 = lần đầu). Lần sau (sau khi hủy) thêm hậu tố -2, -3 để mã không trùng. */
export function nextOrderNumber(order) {
  const n = (Number(order.vtp?.attempt) || 0) + 1
  return orderNumberOf(n > 1 ? `${order.invoiceCode}-${n}` : order.invoiceCode)
}

/** Kho đã đồng bộ từ VTP (có đủ ID) mới lên đơn được. */
export const isLinkedSender = (s) => Boolean(s?.groupaddressId && s.cusId && s.provinceId && s.districtId && s.wardsId)

/** receiverIds: { provinceId, districtId, wardId } đã resolve; bỏ trống = chưa resolve (chưa kiểm tra). */
export function buildVtpOrderPayload(order, settings = {}, receiverIds) {
  const errors = []
  const warnings = []
  const sender = settings.sender || {}

  if (!order.invoiceCode) errors.push('Đơn chưa có mã đơn')
  if (order.deletedAt) errors.push('Đơn đã xóa')
  if (order.status === 'cancelled' || order.shippingStatus === 'cancelled') errors.push('Đơn đã hủy')
  else if (!['pending', 'booking', undefined, ''].includes(order.shippingStatus)) errors.push('Trạng thái giao không cho phép lên đơn')
  if (String(order.shippingTrackingCode || '').trim()) errors.push('Đơn đã có mã vận đơn')

  if (!sender.name || !sender.address || !normalizeVnPhone(sender.phone)) errors.push('Thiếu thông tin người gửi (cài đặt VTP)')
  else if (!isLinkedSender(sender)) errors.push('Kho chưa liên kết VTP, bấm Tải kho từ VTP')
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
  // COD âm = cọc dư: gửi không thu hộ, nhắc hoàn tiền cho khách.
  if (cod < 0) warnings.push(`COD âm: gửi không thu hộ, nhớ hoàn khách ${(-cod).toLocaleString('vi-VN')}đ`)
  const hasCod = cod > 0
  const codPayment = [1, 2, 3, 4].includes(Number(settings.codPayment)) ? Number(settings.codPayment) : 3

  const fullNote = [settings.defaultNote, order.deliveryNote].filter(Boolean).join('. ')
  const note = truncateBytes(fullNote)
  if (note !== fullNote) warnings.push('Ghi chú dài, đã cắt bớt')

  const ids = receiverIds || {}
  if (receiverIds && !(ids.provinceId && ids.districtId && ids.wardId)) {
    errors.push('VTP không nhận diện được địa chỉ, sửa địa chỉ chi tiết hơn (phường/xã, quận/huyện, tỉnh)')
  }

  const payload = {
    ORDER_NUMBER: nextOrderNumber(order),
    GROUPADDRESS_ID: sender.groupaddressId,
    CUS_ID: sender.cusId,
    SENDER_FULLNAME: sender.name || '',
    SENDER_ADDRESS: sender.address || '',
    SENDER_PHONE: normalizeVnPhone(sender.phone),
    SENDER_EMAIL: '',
    SENDER_WARD: sender.wardsId,
    SENDER_DISTRICT: sender.districtId,
    SENDER_PROVINCE: sender.provinceId,
    SENDER_LATITUDE: 0,
    SENDER_LONGITUDE: 0,
    RECEIVER_FULLNAME: receiverName,
    RECEIVER_ADDRESS: receiverAddress,
    RECEIVER_PHONE: receiverPhone,
    RECEIVER_EMAIL: '',
    RECEIVER_WARD: ids.wardId || 0,
    RECEIVER_DISTRICT: ids.districtId || 0,
    RECEIVER_PROVINCE: ids.provinceId || 0,
    RECEIVER_LATITUDE: 0,
    RECEIVER_LONGITUDE: 0,
    PRODUCT_NAME: productName,
    PRODUCT_DESCRIPTION: '',
    PRODUCT_QUANTITY: totalQty,
    PRODUCT_PRICE: goodsValue,
    PRODUCT_WEIGHT: weight,
    PRODUCT_LENGTH: 0,
    PRODUCT_WIDTH: 0,
    PRODUCT_HEIGHT: 0,
    PRODUCT_TYPE: 'HH',
    ORDER_PAYMENT: hasCod ? codPayment : 1,
    ORDER_SERVICE: settings.service || 'VSL7',
    ORDER_SERVICE_ADD: settings.serviceAdd || '',
    ORDER_VOUCHER: '',
    ORDER_NOTE: note,
    MONEY_COLLECTION: hasCod ? cod : 0,
    MONEY_TOTALFEE: 0,
    MONEY_FEECOD: 0,
    MONEY_FEEVAS: 0,
    MONEY_FEEINSURRANCE: 0,
    MONEY_FEE: 0,
    MONEY_FEEOTHER: 0,
    MONEY_TOTALVAT: 0,
    MONEY_TOTAL: 0,
    LIST_ITEM: items.map((it) => ({
      PRODUCT_NAME: truncateBytes(itemName(it)),
      PRODUCT_PRICE: (Number(it.unitPrice) || 0) * qtyOf(it),
      PRODUCT_WEIGHT: perItemWeight,
      PRODUCT_QUANTITY: qtyOf(it),
    })),
  }
  return { payload, errors, warnings }
}

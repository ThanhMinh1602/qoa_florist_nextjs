import { nameKey, normalizeDisplayName } from '../../lib/name-key.js'
import { findCatalogProduct } from '../../lib/catalog-product-match.js'
import { priceFromName } from '../../lib/price-in-name.js'
import { dmYToIso } from './dateFormat.js'
import { suggestOrderShipDate } from '../../lib/order-ship-date.js'

export const QUICK_ORDER_SAMPLE = `Tên: Nguyễn Thanh Minh
Số điện thoại: 0901234567
Địa chỉ: 14 Lê Hoàng Phái, Gò Vấp, TP.HCM
Ngày cần: 25/10
Ngày ship: 24/10
Đơn vị vận chuyển: Viettel Post
Sản phẩm: Bó hoa hồng đỏ - SL: 1 - Giá: 350000 - Màu: Đỏ
Ghi chú SP: Gói giấy kraft, kèm thiệp
Yêu cầu thêm: Thiệp viết tay - Giá: 15000
Ghi chú: Gọi trước khi giao
Cọc: 100000`

const LABELS = {
  ten: ['delivery', 'customerName'],
  tenkh: ['delivery', 'customerName'],
  tenkhachhang: ['delivery', 'customerName'],
  khachhang: ['delivery', 'customerName'],
  hoten: ['delivery', 'customerName'],
  sodienthoai: ['delivery', 'customerPhone'],
  sdt: ['delivery', 'customerPhone'],
  dienthoai: ['delivery', 'customerPhone'],
  diachi: ['delivery', 'deliveryAddress'],
  diachigiaohang: ['delivery', 'deliveryAddress'],
  ngaydat: ['delivery', 'orderDate'],
  ngaycan: ['delivery', 'deliveryDate'],
  ngaygiao: ['delivery', 'deliveryDate'],
  ngayship: ['delivery', 'shipDate'],
  thoigianship: ['delivery', 'shipDate'],
  ghichu: ['delivery', 'note'],
  note: ['delivery', 'note'],
  notedon: ['delivery', 'note'],
  coc: ['money', 'deposit'],
  tiencoc: ['money', 'deposit'],
  shipbaokhach: ['money', 'shippingFee'],
  shipthuc: ['money', 'actualShippingFee'],
  phatsinh: ['money', 'incidentalAmount'],
  ghichuthanhtoan: ['money', 'paymentNote'],
  cod: ['money', 'codAmount'],
  donvivanchuyen: ['delivery', 'shippingProvider'],
  mavandon: ['delivery', 'shippingTrackingCode'],
}

const PRODUCT_LABELS = {
  sl: 'quantity',
  soluong: 'quantity',
  gia: 'unitPrice',
  dongia: 'unitPrice',
  mau: 'color',
  ghichusp: 'note',
  ghichusanpham: 'note',
  note: 'note',
}

const DATE_FIELDS = new Set(['orderDate', 'deliveryDate', 'shipDate'])
const MONEY_FIELDS = new Set(['deposit', 'shippingFee', 'actualShippingFee', 'incidentalAmount'])
const labelKey = (value) => nameKey(value).replace(/[^a-z0-9]/g, '')

export function getCurrentVietnamYear() {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date()))
}

function parseDate(value, currentYear) {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const withoutYear = value.trim().match(/^(\d{1,2})[\/.\-\s](\d{1,2})$/)
  const display = iso ? `${iso[3]}/${iso[2]}/${iso[1]}`
    : withoutYear ? `${withoutYear[1]}/${withoutYear[2]}/${currentYear}` : value
  return dmYToIso(display)
}

function parseAmount(value) {
  const compact = value.toLocaleLowerCase('vi-VN').replace(/\s+/g, '').replace(/[₫đ]/g, '')
  const shorthand = compact.match(/^(\d+(?:[.,]\d+)?)(k|nghìn|ngàn|tr|trieu|triệu)$/u)
  if (shorthand) {
    const amount = Number(shorthand[1].replace(',', '.')) * (['k', 'nghìn', 'ngàn'].includes(shorthand[2]) ? 1000 : 1000000)
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
  }
  if (!/^\d[\d.,]*$/.test(compact)) return null
  const amount = Number(compact.replace(/[.,]/g, ''))
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
}

function parseProduct(value, products, lineNumber, errors) {
  const [rawName, ...options] = value.split(/\s*[|;]\s*|(?:\s*,\s*|\s+-\s+)(?=(?:SL|Số lượng|Giá|Đơn giá|Màu|Ghi chú SP|Ghi chú sản phẩm|Note)\s*[:：])/iu)
  const requestedName = normalizeDisplayName(rawName)
  if (!requestedName) {
    errors.push(`Dòng ${lineNumber}: thiếu tên sản phẩm.`)
    return null
  }
  const product = findCatalogProduct(products, requestedName)
  if (!product) {
    errors.push(`Dòng ${lineNumber}: sản phẩm “${requestedName}” không có trong Catalog. Hãy chọn đúng tên hoặc mã sản phẩm đang có.`)
    return null
  }
  const fields = {}
  for (const option of options) {
    const match = option.match(/^([^:：]+)[:：]\s*(.*)$/)
    const field = match && PRODUCT_LABELS[labelKey(match[1])]
    if (!field) {
      errors.push(`Dòng ${lineNumber}: thuộc tính sản phẩm “${option}” không đúng mẫu.`)
      continue
    }
    fields[field] = match[2].trim()
  }
  const quantity = fields.quantity === undefined ? 1 : Number(fields.quantity)
  if (!Number.isSafeInteger(quantity) || quantity < 1) errors.push(`Dòng ${lineNumber}: SL phải là số nguyên lớn hơn 0.`)
  const embeddedPrice = priceFromName(requestedName)
  const unitPrice = fields.unitPrice === undefined ? (embeddedPrice ?? product?.sellPrice ?? 0) : parseAmount(fields.unitPrice)
  if (unitPrice === null) errors.push(`Dòng ${lineNumber}: giá sản phẩm không hợp lệ.`)
  return {
    productId: product.id,
    productName: product.name,
    quantity: Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1,
    unitPrice: unitPrice ?? 0,
    unitCost: product.costPrice || 0,
    color: fields.color || '',
    note: fields.note || '',
  }
}

function parseAddOn(value, accessories, lineNumber, errors) {
  const [rawName, ...options] = value.split(/\s*[|;]\s*|(?:\s*,\s*|\s+-\s+)(?=(?:Giá|Tiền)\s*[:：])/iu)
  const requestedName = normalizeDisplayName(rawName)
  if (!requestedName) {
    errors.push(`Dòng ${lineNumber}: thiếu tên yêu cầu thêm.`)
    return null
  }
  const accessory = accessories.find((item) => nameKey(item.name) === nameKey(requestedName))
  if (!accessory) {
    errors.push(`Dòng ${lineNumber}: phụ kiện/thiệp “${requestedName}” không có trong danh mục. Hãy chọn đúng tên đang có.`)
    return null
  }
  let amount = priceFromName(requestedName) ?? accessory?.price ?? null
  for (const option of options) {
    const match = option.match(/^([^:：]+)[:：]\s*(.*)$/)
    if (!match || !['gia', 'tien'].includes(labelKey(match[1]))) {
      errors.push(`Dòng ${lineNumber}: yêu cầu thêm dùng mẫu “Yêu cầu thêm: tên - Giá: số tiền”.`)
      continue
    }
    amount = parseAmount(match[2].trim())
  }
  if (amount === null) errors.push(`Dòng ${lineNumber}: giá phụ kiện không hợp lệ.`)
  return {
    name: accessory.name,
    amount: amount ?? 0,
    quantity: 1,
    accessoryId: accessory.id,
  }
}

export function parseQuickOrderFill(text, products = [], accessories = [], currentYear = getCurrentVietnamYear()) {
  const delivery = {}
  const money = {}
  const items = []
  const errors = []
  const seen = new Set()
  const lines = String(text || '').split(/\r?\n/)

  lines.forEach((line, index) => {
    if (!line.trim()) return
    const lineNumber = index + 1
    const match = line.match(/^\s*([^:：]+)[:：]\s*(.*)$/)
    if (!match) {
      errors.push(`Dòng ${lineNumber}: dùng mẫu “Tên trường: nội dung”.`)
      return
    }
    const label = labelKey(match[1])
    const value = match[2].trim()
    if (label === 'sanpham' || label === 'sp') {
      if (!value) return
      const item = parseProduct(value, products, lineNumber, errors)
      if (item) items.push(item)
      return
    }
    if (label === 'ghichusp' || label === 'ghichusanpham' || label === 'notesp') {
      if (!value) return
      if (!items.length) errors.push(`Dòng ${lineNumber}: hãy đặt “Ghi chú SP” ngay sau sản phẩm tương ứng.`)
      else items[items.length - 1].note = [items[items.length - 1].note, value].filter(Boolean).join('\n')
      return
    }
    if (label === 'yeucauthem' || label === 'phukien') {
      if (!value) return
      const addOn = parseAddOn(value, accessories, lineNumber, errors)
      if (addOn) money.addOnItems = [...(money.addOnItems || []), addOn]
      return
    }
    const mapping = LABELS[label]
    if (!mapping) {
      errors.push(`Dòng ${lineNumber}: chưa hỗ trợ trường “${match[1].trim()}”.`)
      return
    }
    const [group, field] = mapping
    if (!value) return
    if (seen.has(field)) {
      errors.push(`Dòng ${lineNumber}: “${match[1].trim()}” đã được nhập ở dòng trước.`)
      return
    }
    seen.add(field)
    if (DATE_FIELDS.has(field)) {
      const iso = parseDate(value, currentYear)
      if (!iso) errors.push(`Dòng ${lineNumber}: ngày phải đúng dạng dd/mm/yyyy hoặc dd/mm (mặc định năm ${currentYear}).`)
      else delivery[field] = iso
    } else if (MONEY_FIELDS.has(field)) {
      const amount = parseAmount(value)
      if (amount === null) errors.push(`Dòng ${lineNumber}: số tiền không hợp lệ.`)
      else money[field] = amount
    } else if (field === 'shippingProvider') {
      const provider = { ghn: 'ghn', ghtk: 'ghtk', viettelpost: 'viettel_post', vnpost: 'vnpost', khac: 'other' }[labelKey(value)]
      if (!provider) errors.push(`Dòng ${lineNumber}: đơn vị vận chuyển cần là GHN, GHTK, Viettel Post, VNPost hoặc Khác.`)
      else delivery[field] = provider
    } else if (field === 'codAmount') {
      const amount = parseAmount(value)
      if (amount === null) errors.push(`Dòng ${lineNumber}: COD không hợp lệ.`)
      else {
        money.codAmount = amount
        money.codManual = true
      }
    } else {
      delivery[field] = value
    }
  })

  if (!Object.keys(delivery).length && !Object.keys(money).length && !items.length && !errors.length) {
    errors.push('Hãy dán thông tin đơn hàng vào ô nhập.')
  }
  if (!delivery.customerName) errors.push('Cần có dòng “Tên: ...” để điền đơn hàng.')
  if (!delivery.shipDate && (delivery.orderDate || delivery.deliveryDate)) {
    delivery.shipDate = suggestOrderShipDate(delivery.orderDate, delivery.deliveryDate)
  }
  return { delivery, money, items, hasProductLines: items.length > 0, errors }
}

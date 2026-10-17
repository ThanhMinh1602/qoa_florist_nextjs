import { nameKey, normalizeDisplayName } from '../../lib/name-key.js'
import { dmYToIso } from './dateFormat.js'

export const QUICK_ORDER_SAMPLE = `Tên: Nguyễn Thanh Minh
Số điện thoại: 0901234567
Địa chỉ: 14 Lê Hoàng Phái, Gò Vấp, TP.HCM
Ngày cần: 25/10/2026
Ngày ship: 24/10/2026
Sản phẩm: Bó hoa hồng đỏ | SL: 1 | Giá: 350000 | Màu: Đỏ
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
  note: 'note',
}

const DATE_FIELDS = new Set(['orderDate', 'deliveryDate', 'shipDate'])
const MONEY_FIELDS = new Set(['deposit', 'shippingFee', 'actualShippingFee', 'incidentalAmount'])
const labelKey = (value) => nameKey(value).replace(/[^a-z0-9]/g, '')

function parseDate(value) {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return dmYToIso(iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : value)
}

function parseAmount(value) {
  const compact = value.toLocaleLowerCase('vi-VN').replace(/\s+/g, '').replace(/[₫đ]/g, '')
  const shorthand = compact.match(/^(\d+(?:[.,]\d+)?)(k|tr|trieu)$/)
  if (shorthand) {
    const amount = Number(shorthand[1].replace(',', '.')) * (shorthand[2] === 'k' ? 1000 : 1000000)
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
  }
  if (!/^\d[\d.,]*$/.test(compact)) return null
  const amount = Number(compact.replace(/[.,]/g, ''))
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
}

function parseProduct(value, products, lineNumber, errors) {
  const [rawName, ...options] = value.split(/\s*[|;]\s*/)
  const requestedName = normalizeDisplayName(rawName)
  if (!requestedName) {
    errors.push(`Dòng ${lineNumber}: thiếu tên sản phẩm.`)
    return null
  }
  const product = products.find((item) =>
    nameKey(item.name) === nameKey(requestedName) || String(item.code || '').toUpperCase() === requestedName.toUpperCase(),
  )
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
  const unitPrice = fields.unitPrice === undefined ? (product?.sellPrice ?? 0) : parseAmount(fields.unitPrice)
  if (!product && fields.unitPrice === undefined) errors.push(`Dòng ${lineNumber}: sản phẩm chưa có trong Catalog, cần thêm “Giá: ...”.`)
  if (unitPrice === null) errors.push(`Dòng ${lineNumber}: giá sản phẩm không hợp lệ.`)
  return {
    productId: product?.id || '',
    productName: product?.name || requestedName,
    quantity: Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1,
    unitPrice: unitPrice ?? 0,
    unitCost: product?.costPrice || 0,
    color: fields.color || '',
    note: fields.note || '',
  }
}

export function parseQuickOrderFill(text, products = []) {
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
      const item = parseProduct(value, products, lineNumber, errors)
      if (item) items.push(item)
      return
    }
    const mapping = LABELS[label]
    if (!mapping) {
      errors.push(`Dòng ${lineNumber}: chưa hỗ trợ trường “${match[1].trim()}”.`)
      return
    }
    const [group, field] = mapping
    if (seen.has(field)) {
      errors.push(`Dòng ${lineNumber}: “${match[1].trim()}” đã được nhập ở dòng trước.`)
      return
    }
    seen.add(field)
    if (!value) {
      errors.push(`Dòng ${lineNumber}: “${match[1].trim()}” chưa có nội dung.`)
      return
    }
    if (DATE_FIELDS.has(field)) {
      const iso = parseDate(value)
      if (!iso) errors.push(`Dòng ${lineNumber}: ngày phải đúng dạng dd/mm/yyyy.`)
      else delivery[field] = iso
    } else if (MONEY_FIELDS.has(field)) {
      const amount = parseAmount(value)
      if (amount === null) errors.push(`Dòng ${lineNumber}: số tiền không hợp lệ.`)
      else money[field] = amount
    } else if (field === 'shippingProvider') {
      const provider = { ghn: 'ghn', ghtk: 'ghtk', viettelpost: 'viettel_post', vnpost: 'vnpost', khac: 'other' }[labelKey(value)]
      if (!provider) errors.push(`Dòng ${lineNumber}: đơn vị vận chuyển cần là GHN, GHTK, Viettel Post, VNPost hoặc Khác.`)
      else delivery[field] = provider
    } else {
      delivery[field] = value
    }
  })

  if (!Object.keys(delivery).length && !Object.keys(money).length && !items.length && !errors.length) {
    errors.push('Hãy dán thông tin đơn hàng vào ô nhập.')
  }
  if (!delivery.customerName) errors.push('Cần có dòng “Tên: ...” để điền đơn hàng.')
  return { delivery, money, items, hasProductLines: items.length > 0, errors }
}

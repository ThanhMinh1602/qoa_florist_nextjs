import { nameKey, normalizeDisplayName } from './name-key.js'
import { findCatalogProduct } from './catalog-product-match.js'
import { priceFromName } from './price-in-name.js'

const singleLine = (value) => String(value ?? '').replace(/<br\s*\/?\s*>/giu, '; ').replace(/\s+/g, ' ').trim()
const optionValue = (value) => singleLine(value).replace(/[|;]/g, ',')

const COLOR_WORDS = new Set([
  'mau', 'do', 'hong', 'trang', 'vang', 'xanh', 'tim', 'cam', 'nau', 'den', 'kem', 'be',
  'bac', 'ngoc', 'duong', 'la', 'bien', 'mint', 'pastel', 'nude', 'reu', 'bo', 'ruou',
  'dam', 'nhat', 'phan', 'sua', 'troi', 'dong', 'neon', 'mix', 'va', 'canh', 'sen', 'olive',
  'dao', 'dat', 'ruby', 'lavender', 'khoi', 'ghi', 'xam', 'cobalt', 'royal', 'cay', 'nga',
])

function isPlainColor(value) {
  const words = nameKey(singleLine(value)).match(/[a-z]+/gu) || []
  return words.length > 0 && !/\d/u.test(value) && words.every((word) => COLOR_WORDS.has(word))
}

function sameDetail(left, right) {
  return nameKey(left).replace(/[^a-z0-9]/gu, '') === nameKey(right).replace(/[^a-z0-9]/gu, '')
}

function includesDetail(text, detail) {
  const cleanDetail = nameKey(detail).replace(/[^a-z0-9]/gu, '')
  return Boolean(cleanDetail) && nameKey(text).replace(/[^a-z0-9]/gu, '').includes(cleanDetail)
}

function legacyTableDetail(input, sourceName = '') {
  const rows = String(input || '').split(/\r?\n/u).filter((line) => /^\s*\|\s*\d+\s*\|/u.test(line))
  const row = rows.find((line) => {
    if (!sourceName) return true
    const cells = line.trim().replace(/^\||\|$/gu, '').split('|').map((cell) => cell.trim())
    return comparableName(cells[7]) === comparableName(sourceName)
  })
  if (!row) return ''
  const cells = row.trim().replace(/^\||\|$/gu, '').split('|').map((cell) => cell.trim())
  if (cells.length < 11 || !cells[7] || !/^\d+$/u.test(cells[8])) return ''
  return singleLine(cells[9])
}

function productAppearance(product, tableDetail) {
  let color = singleLine(product.color)
  let note = singleLine(product.note)
  if (color && !isPlainColor(color)) {
    if (!includesDetail(note, color)) note = [color, note].filter(Boolean).join('; ')
    color = ''
  }
  if (tableDetail) {
    if (isPlainColor(tableDetail)) {
      color = tableDetail
      if (sameDetail(note, tableDetail)) note = ''
    } else {
      if (!includesDetail(note, tableDetail)) note = isPlainColor(note) ? tableDetail : [tableDetail, note].filter(Boolean).join('; ')
      color = ''
    }
  }
  return { color, note }
}

function comparableName(value) {
  return nameKey(value).replace(/[^a-z0-9]+/gu, ' ').trim()
}

function withoutPriceSuffix(value) {
  return comparableName(value).replace(/\s+\d+(?:[.,]\d+)?\s*(?:k|nghin|ngan|tr|trieu|d|dong)\s*$/u, '').trim()
}

function uniqueCatalogMatch(items, requestedName, codeField = false) {
  const key = comparableName(requestedName)
  if (!key) return null
  const exact = items.filter((item) => comparableName(item.name) === key || (codeField && comparableName(item.code) === key))
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) return null
  const simplified = withoutPriceSuffix(requestedName)
  const matches = items.filter((item) => withoutPriceSuffix(item.name) === simplified)
  return matches.length === 1 ? matches[0] : null
}

function adjacentAccessoryPrice(sourceInput, sourceName) {
  const key = comparableName(sourceName)
  if (!key) return null
  const amounts = []
  for (const line of String(sourceInput || '').split(/\r?\n/u)) {
    if (!line.includes('|')) continue
    const cells = line.trim().replace(/^\||\|$/gu, '').split('|').map((cell) => cell.trim())
    for (let index = 0; index < cells.length - 1; index += 1) {
      if (comparableName(cells[index]) !== key) continue
      const next = cells[index + 1]
      const amount = priceFromName(next) ?? (/^\d[\d.,]*$/u.test(next) ? Number(next.replace(/[.,]/gu, '')) : null)
      if (Number.isSafeInteger(amount) && amount >= 0) amounts.push(amount)
    }
  }
  return amounts.length && amounts.every((amount) => amount === amounts[0]) ? amounts[0] : null
}

export function resolveAiCatalog(order, sourceInput, catalog) {
  const products = Array.isArray(catalog?.products) ? catalog.products : []
  const accessories = Array.isArray(catalog?.accessories) ? catalog.accessories : []
  const sourceKey = comparableName(sourceInput)
  const errors = []
  const matchedProducts = []
  const matchedAccessories = []
  const customProducts = []
  const customAccessories = []
  const resolvedProducts = (Array.isArray(order?.products) ? order.products : []).map((item) => {
    const sourceName = normalizeDisplayName(item?.sourceName)
    const proposedName = normalizeDisplayName(item?.name)
    const sourcePrice = priceFromName(sourceName)
    if (!sourceName || !sourceKey.includes(comparableName(sourceName))) {
      errors.push(`Không tìm thấy tên sản phẩm gốc “${sourceName || '(trống)'}” trong nội dung đơn hàng.`)
    }
    const selected = findCatalogProduct(products, sourceName)
      || findCatalogProduct(products, proposedName)
    if (selected) {
      matchedProducts.push(selected)
      return { ...item, name: selected.name, unitPrice: sourcePrice ?? item.unitPrice ?? selected.sellPrice ?? undefined }
    }
    if (sourceName) {
      customProducts.push(sourceName)
      errors.push(`Sản phẩm “${sourceName}” chưa có trong Catalog.`)
    }
    return { ...item, name: sourceName, unitPrice: sourcePrice ?? item.unitPrice ?? undefined }
  })
  const resolvedAddOns = (Array.isArray(order?.addOns) ? order.addOns : []).map((item) => {
    const sourceName = normalizeDisplayName(item?.sourceName)
    const proposedName = normalizeDisplayName(item?.name)
    const sourcePrice = priceFromName(sourceName)
    const tablePrice = adjacentAccessoryPrice(sourceInput, sourceName)
    if (!sourceName || !sourceKey.includes(comparableName(sourceName))) {
      errors.push(`Không tìm thấy tên phụ kiện gốc “${sourceName || '(trống)'}” trong nội dung đơn hàng.`)
    }
    const selected = uniqueCatalogMatch(accessories, proposedName)
      || uniqueCatalogMatch(accessories, sourceName)
    if (selected) {
      matchedAccessories.push(selected)
      return { ...item, name: selected.name, amount: sourcePrice ?? tablePrice ?? item.amount ?? undefined }
    }
    if (sourceName) {
      customAccessories.push(sourceName)
      errors.push(`Phụ kiện/thiệp “${sourceName}” chưa có trong danh mục.`)
    }
    return { ...item, name: sourceName, amount: sourcePrice ?? tablePrice ?? item.amount ?? undefined }
  })
  return { order: { ...order, products: resolvedProducts, addOns: resolvedAddOns }, matchedProducts, matchedAccessories, customProducts, customAccessories, errors }
}

function dateValue(value, currentYear) {
  const raw = singleLine(value)
  if (!raw) return ''
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const local = raw.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{4}))?$/)
  if (iso) return `${iso[3].padStart(2, '0')}/${iso[2].padStart(2, '0')}/${iso[1]}`
  if (local) return `${local[1].padStart(2, '0')}/${local[2].padStart(2, '0')}/${local[3] || currentYear}`
  return raw
}

export function serializeAiOrder(data, currentYear, sourceInput = '') {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ''
  const lines = []
  const add = (label, value) => {
    const clean = singleLine(value)
    if (clean) lines.push(`${label}: ${clean}`)
  }
  add('Tên', data.customerName)
  add('Số điện thoại', data.customerPhone)
  add('Địa chỉ', data.deliveryAddress)
  add('Ngày đặt', dateValue(data.orderDate, currentYear))
  add('Ngày cần', dateValue(data.deliveryDate, currentYear))
  add('Ngày ship', dateValue(data.shipDate, currentYear))
  add('Đơn vị vận chuyển', data.shippingProvider || 'Viettel Post')
  add('Mã vận đơn', data.trackingCode)

  const products = Array.isArray(data.products) ? data.products : []
  const tableDetail = products.length === 1 ? legacyTableDetail(sourceInput, products[0]?.sourceName) : ''
  for (const product of products) {
    const name = optionValue(product?.name)
    if (!name) continue
    const parts = [`Sản phẩm: ${name}`]
    if (product.quantity != null) parts.push(`SL: ${optionValue(product.quantity)}`)
    if (product.unitPrice != null) parts.push(`Giá: ${optionValue(product.unitPrice)}`)
    const appearance = productAppearance(product, tableDetail)
    if (appearance.color) parts.push(`Màu: ${optionValue(appearance.color)}`)
    lines.push(parts.join(' - '))
    if (appearance.note) lines.push(`Ghi chú SP: ${optionValue(appearance.note)}`)
  }
  for (const addOn of Array.isArray(data.addOns) ? data.addOns : []) {
    const name = optionValue(addOn?.name)
    if (!name) continue
    lines.push(`Yêu cầu thêm: ${name}${addOn.amount != null ? ` - Giá: ${optionValue(addOn.amount)}` : ''}`)
  }
  add('Ghi chú', tableDetail && sameDetail(singleLine(data.orderNote), tableDetail) ? '' : data.orderNote)
  for (const [label, key] of [
    ['Cọc', 'deposit'], ['Ship báo khách', 'shippingFee'], ['Ship thực', 'actualShippingFee'],
    ['Phát sinh', 'incidentalAmount'], ['COD', 'codAmount'], ['Ghi chú thanh toán', 'paymentNote'],
  ]) {
    if (data[key] != null) add(label, data[key])
  }
  return lines.join('\n')
}

// The AI preview follows the customer's import template, including empty fields.
export function serializeAiOrderTemplate(data, currentYear, sourceInput = '') {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ''
  const field = (label, value) => `${label}: ${singleLine(value)}`.trimEnd()
  const displayDate = (value) => {
    const normalized = dateValue(value, currentYear)
    return normalized.endsWith(`/${currentYear}`) ? normalized.slice(0, -5) : normalized
  }
  const lines = [
    field('Tên', data.customerName),
    field('Số điện thoại', data.customerPhone),
    field('Địa chỉ', data.deliveryAddress),
    field('Ngày cần', displayDate(data.deliveryDate)),
    field('Ngày ship', displayDate(data.shipDate)),
    field('Đơn vị vận chuyển', data.shippingProvider),
  ]
  const products = Array.isArray(data.products) ? data.products : []
  const tableDetail = products.length === 1 ? legacyTableDetail(sourceInput, products[0]?.sourceName) : ''
  if (!products.length) lines.push('Sản phẩm:', 'Ghi chú SP:')
  for (const product of products) {
    const appearance = productAppearance(product, tableDetail)
    lines.push(`Sản phẩm: ${optionValue(product?.name)} - SL: ${optionValue(product?.quantity ?? 1)} - Giá: ${optionValue(product?.unitPrice ?? '')} - Màu: ${optionValue(appearance.color)}`.trimEnd())
    lines.push(field('Ghi chú SP', optionValue(appearance.note)))
  }
  const addOns = Array.isArray(data.addOns) ? data.addOns : []
  if (!addOns.length) lines.push('Yêu cầu thêm:')
  for (const addOn of addOns) {
    lines.push(`Yêu cầu thêm: ${optionValue(addOn?.name)} - Giá: ${optionValue(addOn?.amount ?? 0)}`)
  }
  lines.push(field('Ghi chú', tableDetail && sameDetail(singleLine(data.orderNote), tableDetail) ? '' : data.orderNote))
  lines.push(field('Cọc', data.deposit ?? ''))
  return lines.join('\n')
}

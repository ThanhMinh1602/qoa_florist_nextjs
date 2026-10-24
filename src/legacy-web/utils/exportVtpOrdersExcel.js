import JSZip from 'jszip'
import { getInvoiceCode } from './invoiceCode'
import { normalizeOrderItems, summarizeItems } from './money'
import { calcOrderMoney } from './orderMoney'

const TEMPLATE_URL = '/templates/VTP_mau_excel_don_hang.xlsx'
const DATA_START_ROW = 8
const MAX_DATA_ROWS = 1030

const VTP_DEFAULTS = {
  goodsType: 'Bưu kiện',
  service: 'VSL7 - Cam kết sản lượng 07',
}

/** Style index theo đúng dòng mẫu row 8 trong file VTP. */
const CELL_STYLE = {
  A: '20',
  B: '21',
  C: '21',
  D: '22',
  E: '23',
  F: '24',
  G: '25',
  H: '26',
  I: '26',
  J: '26',
  K: '20',
  L: '20',
  M: '21',
  N: '21',
  O: '21',
  P: '20',
  Q: '20',
  R: '20',
  S: '21',
  T: '21',
  U: '27',
  V: '27',
}

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V']

/** Chuẩn hóa SĐT VTP: chỉ số; nhiều số cách nhau bằng dấu phẩy. */
export function formatVtpPhones(...candidates) {
  const seen = new Set()
  const phones = []
  candidates.forEach((raw) => {
    String(raw || '')
      .split(/[,;/|]+/)
      .forEach((part) => {
        const digits = String(part).replace(/[^\d]/g, '')
        if (digits.length < 9 || digits.length > 12) return
        if (seen.has(digits)) return
        seen.add(digits)
        phones.push(digits)
      })
  })
  return phones.join(',')
}

function orderSource(order) {
  return order?.raw && typeof order.raw === 'object' ? order.raw : order
}

function productLabel(order) {
  const items = normalizeOrderItems(order.items)
  if (items.length === 0) {
    const fallback = String(order.productsLine || '').trim()
    return fallback && fallback !== '—' ? fallback : 'Hoa'
  }
  return summarizeItems(items)
}

function orderMoney(order) {
  const items = normalizeOrderItems(order.items)
  const productsTotal =
    Number(order.productsTotal) > 0
      ? Number(order.productsTotal)
      : items.reduce(
          (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1),
          0,
        )
  return calcOrderMoney({
    productsTotal,
    addOnAmount: order.addOnAmount,
    deposit: order.deposit,
    shippingFee: order.shippingFee,
    actualShippingFee: order.actualShippingFee,
    incidentalAmount: order.incidentalAmount,
    codOverride: order.codAmount,
  })
}

/** Cột người gửi không có trong mẫu VTP; VTP lấy từ tài khoản nhập file. */
export function mapOrderToVtpRow(orderLike, stt) {
  const order = orderSource(orderLike)
  const items = normalizeOrderItems(order.items)
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0) || 1
  const money = orderMoney(order)
  const recipient =
    order.deliveryRecipientName ||
    order.recipientName ||
    order.deliveryLine ||
    order.customerName ||
    ''
  const phone = formatVtpPhones(
    order.deliveryPhone || order.customerPhone || order.secondaryPhone,
  )
  const address = order.deliveryAddress || order.addressLine || ''
  const goodsValue = Math.round(money.orderTotal || money.productsTotal || 0)

  return {
    A: stt,
    B: getInvoiceCode(order) || orderLike?.code || '',
    C: recipient,
    D: phone,
    E: address,
    F: productLabel(order),
    G: quantity,
    H: quantity > 2 ? 2000 : quantity === 2 ? 1000 : 500,
    I: goodsValue,
    J: Math.round(money.codAmount),
    K: VTP_DEFAULTS.goodsType,
    L: null,
    M: VTP_DEFAULTS.service,
    N: null,
    O: null,
    P: null,
    Q: null,
    R: null,
    S: null,
    T: null,
    U: null,
    V: null,
  }
}

function stampFilenameDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function parseSharedStrings(xml) {
  const items = []
  const re = /<si>([\s\S]*?)<\/si>/g
  let match
  while ((match = re.exec(xml))) {
    const block = match[1]
    if (block.includes('<t')) {
      const texts = [...block.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1]))
      items.push(texts.join(''))
    } else {
      items.push('')
    }
  }
  return items
}

function decodeXml(value) {
  return String(value)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function buildSharedStringsXml(items) {
  const body = items
    .map((text) => {
      const needsPreserve = /^\s|\s$/.test(text) || text.includes('\n')
      const attr = needsPreserve ? ' xml:space="preserve"' : ''
      return `<si><t${attr}>${escapeXml(text)}</t></si>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${items.length}" uniqueCount="${items.length}">${body}</sst>`
}

function sharedStringIndex(strings, value, indexMap) {
  const text = String(value ?? '')
  if (indexMap.has(text)) return indexMap.get(text)
  const index = strings.length
  strings.push(text)
  indexMap.set(text, index)
  return index
}

function buildCellXml(col, rowIndex, value, strings, indexMap) {
  const ref = `${col}${rowIndex}`
  const style = CELL_STYLE[col]
  if (value === null || value === undefined || value === '') {
    return `<c r="${ref}" s="${style}"/>`
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`
  }
  const idx = sharedStringIndex(strings, value, indexMap)
  return `<c r="${ref}" s="${style}" t="s"><v>${idx}</v></c>`
}

function buildDataRowXml(rowIndex, values, strings, indexMap) {
  const heightAttr = rowIndex === DATA_START_ROW ? ' ht="28.5" customHeight="1"' : ''
  const cells = COLS.map((col) => buildCellXml(col, rowIndex, values[col], strings, indexMap)).join('')
  // Giữ các cột W–AF trống như mẫu (style 28)
  const trailing = ['W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF']
    .map((col) => `<c r="${col}${rowIndex}" s="28"/>`)
    .join('')
  return `<row r="${rowIndex}" spans="1:32"${heightAttr}>${cells}${trailing}</row>`
}

function replaceSheetRows(sheetXml, rowXmlList, startRow, endRow) {
  let result = sheetXml
  for (let r = startRow; r <= endRow; r += 1) {
    const rowRe = new RegExp(`<row r="${r}"[\\s\\S]*?<\\/row>`)
    const replacement = rowXmlList[r - startRow]
    if (!replacement) continue
    if (rowRe.test(result)) {
      result = result.replace(rowRe, () => replacement)
    }
  }
  return result
}

/**
 * Xuất Excel VTP bằng cách ghi đè ô trên ĐÚNG file mẫu (giữ definedNames / validation).
 * Không dùng ExcelJS write — ExcelJS làm mất ~70 named ranges khiến VTP reject.
 */
export async function downloadVtpOrdersExcel(orders = [], { filename } = {}) {
  const list = (Array.isArray(orders) ? orders : []).filter(Boolean)
  if (list.length === 0) {
    throw new Error('Chưa chọn đơn để xuất Excel VTP.')
  }
  if (list.length > MAX_DATA_ROWS) {
    throw new Error(`Tối đa ${MAX_DATA_ROWS} đơn mỗi lần xuất theo mẫu VTP.`)
  }

  const response = await fetch(TEMPLATE_URL)
  if (!response.ok) {
    throw new Error('Không tải được mẫu Excel Viettel Post.')
  }

  const templateBuffer = await response.arrayBuffer()
  const zip = await JSZip.loadAsync(templateBuffer)

  const sharedXml = await zip.file('xl/sharedStrings.xml').async('string')
  const sheetXml = await zip.file('xl/worksheets/sheet1.xml').async('string')

  const strings = parseSharedStrings(sharedXml)
  const indexMap = new Map(strings.map((text, index) => [text, index]))

  const rowXmlList = list.map((order, index) => {
    const rowIndex = DATA_START_ROW + index
    const values = mapOrderToVtpRow(order, index + 1)
    if (!values.D) {
      throw new Error(`Đơn #${index + 1} thiếu SĐT người nhận — VTP bắt buộc.`)
    }
    if (!values.C) {
      throw new Error(`Đơn #${index + 1} thiếu tên người nhận — VTP bắt buộc.`)
    }
    if (!values.E) {
      throw new Error(`Đơn #${index + 1} thiếu địa chỉ nhận — VTP bắt buộc.`)
    }
    return buildDataRowXml(rowIndex, values, strings, indexMap)
  })

  const endRow = DATA_START_ROW + list.length - 1
  const nextSheetXml = replaceSheetRows(sheetXml, rowXmlList, DATA_START_ROW, endRow)
  const nextSharedXml = buildSharedStringsXml(strings)

  zip.file('xl/sharedStrings.xml', nextSharedXml)
  zip.file('xl/worksheets/sheet1.xml', nextSheetXml)

  const outName = filename || `VTP_don_hang_${stampFilenameDate()}_${list.length}don.xlsx`
  const buffer = await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = outName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)

  return { count: list.length, filename: outName }
}

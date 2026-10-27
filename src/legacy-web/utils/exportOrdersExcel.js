import ExcelJS from 'exceljs'
import { SHIPPING_STATUS_LABELS } from '../constants/customRequestDefaults'
import { ORDER_STATUS_LABELS } from '../constants/orderStatus'
import { getInvoiceCode } from './invoiceCode'
import { calcOrderMoney } from './orderMoney'
import { normalizeTrackingCode } from './trackingCode'

const HEADERS = [
  'STT',
  'Ngày đặt',
  'Ngày cần',
  'Thời gian ship',
  'Tên KH',
  'SĐT',
  'Địa chỉ',
  'Sản phẩm',
  'Số lượng',
  'Màu',
  'Note sản phẩm',
  'Tổng giá sản phẩm',
  'Thêm theo y/c',
  'Tổng giá trị đơn hàng',
  'Note đơn',
  'Cọc+ Chuyển khoản (Ny nhận)',
  'Ghi chú TT',
  'Tiền ship báo khách',
  'Ship thực tế',
  'Tiền phát sinh, đền bù',
  'COD',
  'Mã vận đơn',
  'Check cuối tháng',
  'Đơn vị vận chuyển',
  'Trạng thái giao hàng',
  'Trạng thái đơn',
  'Mã hóa đơn',
]

/** Cột theo dòng SP — không gộp. */
const ITEM_COL_INDEXES = new Set([
  HEADERS.indexOf('Sản phẩm'),
  HEADERS.indexOf('Số lượng'),
  HEADERS.indexOf('Màu'),
  HEADERS.indexOf('Note sản phẩm'),
  HEADERS.indexOf('Tổng giá sản phẩm'),
])

const MERGE_COL_INDEXES = HEADERS.map((_, index) => index).filter((index) => !ITEM_COL_INDEXES.has(index))

/** Màu nền theo trạng thái giao (ARGB không #). */
const SHIPPING_STATUS_FILL = {
  pending: 'FFF1F5F9',
  booking: 'FFCFFAFE',
  booked: 'FFE0F2FE',
  shipping: 'FFFEF3C7',
  delivered: 'FFBBF7D0',
  delivery_failed: 'FFFECDD3',
  returned: 'FFE2E8F0',
  redelivery: 'FFEDE9FE',
  cancelled: 'FFE4E4E7',
}

const HEADER_FILL = 'FF4A3020'
const BORDER = {
  top: { style: 'thin', color: { argb: 'FFD6D3D1' } },
  left: { style: 'thin', color: { argb: 'FFD6D3D1' } },
  bottom: { style: 'thin', color: { argb: 'FFD6D3D1' } },
  right: { style: 'thin', color: { argb: 'FFD6D3D1' } },
}

function toDate(value) {
  if (!value) return null
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number)
    const date = new Date(year, month - 1, day)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Ưu tiên ngày cần, rồi thời gian ship, rồi ngày đặt. */
export function getOrderMonthDate(order) {
  return (
    toDate(order.deliveryDate) ||
    toDate(order.shipDate) ||
    toDate(order.orderDate) ||
    toDate(order.createdAt)
  )
}

export function getOrderMonthKey(order) {
  const date = getOrderMonthDate(order)
  if (!date) return null
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  return {
    year,
    month,
    key: `${year}-${String(month).padStart(2, '0')}`,
    label: `Tháng ${month}/${year}`,
  }
}

export function listOrderMonths(orders = []) {
  const map = new Map()
  orders.forEach((order) => {
    const info = getOrderMonthKey(order)
    if (!info) return
    const current = map.get(info.key) || { ...info, count: 0 }
    current.count += 1
    map.set(info.key, current)
  })
  return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key))
}

export function filterOrdersByMonth(orders, year, month) {
  const y = Number(year)
  const m = Number(month)
  return orders.filter((order) => {
    const info = getOrderMonthKey(order)
    return info && info.year === y && info.month === m
  })
}

function formatSheetDate(value) {
  const date = toDate(value)
  if (!date) return ''
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function moneyValue(value) {
  const num = Number(value)
  return Number.isFinite(num) ? Math.round(num) : 0
}

function orderMoney(order) {
  const productsTotal =
    Number(order.productsTotal) > 0
      ? Number(order.productsTotal)
      : (order.items || []).reduce(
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

function statusLabel(map, value) {
  return (typeof map[value] === 'string' ? map[value] : map[value]?.label) || value || ''
}

function orderStatusLabel(value) {
  const key = value === 'reviewed' ? 'arranging' : value
  return statusLabel(ORDER_STATUS_LABELS, key || 'pending')
}

/**
 * Build AOA rows (không merge) — dùng cho test / preview.
 * Dòng SP nối tiếp để trống cột đơn; tổng đơn chỉ ở dòng đầu.
 */
export function buildOrdersExportRows(orders = []) {
  const sorted = [...orders].sort((a, b) => {
    const aTime = getOrderMonthDate(a)?.getTime() || 0
    const bTime = getOrderMonthDate(b)?.getTime() || 0
    return aTime - bTime
  })

  const rows = [HEADERS]
  let stt = 0

  sorted.forEach((order) => {
    stt += 1
    const money = orderMoney(order)
    const items = Array.isArray(order.items) && order.items.length
      ? order.items
      : [
          {
            productName: '—',
            quantity: 1,
            unitPrice: money.productsTotal,
            color: '',
            note: '',
          },
        ]

    items.forEach((item, itemIndex) => {
      const qty = Math.max(1, Number(item.quantity) || 1)
      const lineTotal = Math.round((Number(item.unitPrice) || 0) * qty)
      const isPrimary = itemIndex === 0

      rows.push([
        isPrimary ? stt : '',
        isPrimary ? formatSheetDate(order.orderDate || order.createdAt) : '',
        isPrimary
          ? formatSheetDate(order.deliveryDate) || String(order.deliveryDate || '')
          : '',
        isPrimary
          ? formatSheetDate(order.shipDate) ||
            formatSheetDate(order.deliveryTimeSlot) ||
            String(order.deliveryTimeSlot || '')
          : '',
        isPrimary ? order.customerName || '' : '',
        isPrimary ? order.customerPhone || '' : '',
        isPrimary ? order.deliveryAddress || '' : '',
        item.productName || '',
        qty,
        item.color || '',
        item.note || '',
        lineTotal || (isPrimary ? money.productsTotal : ''),
        isPrimary ? moneyValue(order.addOnAmount) : '',
        isPrimary ? money.orderTotal : '',
        isPrimary ? order.note || '' : '',
        isPrimary ? money.deposit : '',
        isPrimary ? order.paymentNote || '' : '',
        isPrimary ? money.shippingFee : '',
        isPrimary ? money.actualShippingFee : '',
        isPrimary ? moneyValue(order.incidentalAmount) : '',
        isPrimary ? money.codAmount : '',
        isPrimary ? normalizeTrackingCode(order.shippingTrackingCode) : '',
        isPrimary ? (order.monthEndChecked ? 'Đã check' : '') : '',
        isPrimary ? order.shippingProvider || '' : '',
        isPrimary
          ? statusLabel(SHIPPING_STATUS_LABELS, order.shippingStatus || 'pending')
          : '',
        isPrimary ? orderStatusLabel(order.status) : '',
        isPrimary ? getInvoiceCode(order) : '',
      ])
    })
  })

  return rows
}

function stampFilenameDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function downloadBlob(buffer, filename) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function applyCellStyle(cell, { fillArgb, bold = false, align } = {}) {
  cell.border = BORDER
  cell.alignment = {
    vertical: 'middle',
    wrapText: true,
    horizontal: align || cell.alignment?.horizontal || 'left',
  }
  if (bold) cell.font = { ...(cell.font || {}), bold: true }
  if (fillArgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: fillArgb },
    }
  }
}

function fillSheet(worksheet, orders = []) {
  const sorted = [...orders].sort((a, b) => {
    const aTime = getOrderMonthDate(a)?.getTime() || 0
    const bTime = getOrderMonthDate(b)?.getTime() || 0
    return aTime - bTime
  })

  worksheet.columns = HEADERS.map((header) => ({
    header,
    width: Math.min(36, Math.max(12, String(header).length + 2)),
  }))

  const headerRow = worksheet.getRow(1)
  headerRow.height = 22
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: HEADER_FILL },
    }
    cell.border = BORDER
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  })

  let excelRow = 2
  let stt = 0

  sorted.forEach((order) => {
    stt += 1
    const money = orderMoney(order)
    const shippingStatus = order.shippingStatus || 'pending'
    const orderStatus = order.status || 'pending'
    const fillArgb = SHIPPING_STATUS_FILL[shippingStatus] || SHIPPING_STATUS_FILL.pending
    const items = Array.isArray(order.items) && order.items.length
      ? order.items
      : [
          {
            productName: '—',
            quantity: 1,
            unitPrice: money.productsTotal,
            color: '',
            note: '',
          },
        ]

    const startRow = excelRow
    const endRow = excelRow + items.length - 1

    items.forEach((item, itemIndex) => {
      const qty = Math.max(1, Number(item.quantity) || 1)
      const lineTotal = Math.round((Number(item.unitPrice) || 0) * qty)
      const isPrimary = itemIndex === 0
      const row = worksheet.getRow(excelRow)

      const values = [
        isPrimary ? stt : null,
        isPrimary ? formatSheetDate(order.orderDate || order.createdAt) : null,
        isPrimary
          ? formatSheetDate(order.deliveryDate) || String(order.deliveryDate || '') || null
          : null,
        isPrimary
          ? formatSheetDate(order.shipDate) ||
            formatSheetDate(order.deliveryTimeSlot) ||
            String(order.deliveryTimeSlot || '') ||
            null
          : null,
        isPrimary ? order.customerName || null : null,
        isPrimary ? order.customerPhone || null : null,
        isPrimary ? order.deliveryAddress || null : null,
        item.productName || '',
        qty,
        item.color || '',
        item.note || '',
        lineTotal || (isPrimary ? money.productsTotal : 0),
        isPrimary ? moneyValue(order.addOnAmount) : null,
        isPrimary ? money.orderTotal : null,
        isPrimary ? order.note || null : null,
        isPrimary ? money.deposit : null,
        isPrimary ? order.paymentNote || null : null,
        isPrimary ? money.shippingFee : null,
        isPrimary ? money.actualShippingFee : null,
        isPrimary ? moneyValue(order.incidentalAmount) : null,
        isPrimary ? money.codAmount : null,
        isPrimary ? normalizeTrackingCode(order.shippingTrackingCode) || null : null,
        isPrimary ? (order.monthEndChecked ? 'Đã check' : null) : null,
        isPrimary ? order.shippingProvider || null : null,
        isPrimary ? statusLabel(SHIPPING_STATUS_LABELS, shippingStatus) : null,
        isPrimary ? orderStatusLabel(orderStatus) : null,
        isPrimary ? getInvoiceCode(order) || null : null,
      ]

      values.forEach((value, colIndex) => {
        const cell = row.getCell(colIndex + 1)
        if (value !== null && value !== undefined && value !== '') {
          cell.value = value
        }
        const align =
          colIndex === 0 || colIndex === 8 || (colIndex >= 11 && colIndex <= 20)
            ? 'center'
            : undefined
        applyCellStyle(cell, { fillArgb, align })
      })

      // Mã vận đơn / hóa đơn luôn text
      const trackingCell = row.getCell(HEADERS.indexOf('Mã vận đơn') + 1)
      if (trackingCell.value != null) {
        trackingCell.numFmt = '@'
        trackingCell.value = String(trackingCell.value)
      }
      const invoiceCell = row.getCell(HEADERS.indexOf('Mã hóa đơn') + 1)
      if (invoiceCell.value != null) {
        invoiceCell.numFmt = '@'
        invoiceCell.value = String(invoiceCell.value)
      }

      row.height = 18
      excelRow += 1
    })

    if (endRow > startRow) {
      MERGE_COL_INDEXES.forEach((colIndex) => {
        worksheet.mergeCells(startRow, colIndex + 1, endRow, colIndex + 1)
        const cell = worksheet.getCell(startRow, colIndex + 1)
        cell.alignment = {
          ...(cell.alignment || {}),
          vertical: 'middle',
          wrapText: true,
        }
      })
    }
  })

  worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  return sorted.length
}

async function writeWorkbookFile(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(buffer, filename)
}

export async function downloadOrdersExcel({ orders, year, month, filename }) {
  const y = Number(year)
  const m = Number(month)
  const sheetOrders = filterOrdersByMonth(orders, y, m)
  if (!sheetOrders.length) {
    throw new Error(`Không có đơn nào trong tháng ${m}/${y}.`)
  }

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'QOA Florist'
  const worksheet = workbook.addWorksheet(`Tháng ${m}`.slice(0, 31))
  fillSheet(worksheet, sheetOrders)

  const outName =
    filename ||
    `DON_HANG_QOA_Thang_${String(m).padStart(2, '0')}_${y}.xlsx`
  await writeWorkbookFile(workbook, outName)

  return {
    count: sheetOrders.length,
    filename: outName,
    month: m,
    year: y,
    mode: 'month',
  }
}

/** Xuất toàn bộ đơn: mỗi tháng 1 tab (+ tab Khác nếu thiếu ngày). */
export async function downloadAllOrdersExcel({ orders, filename } = {}) {
  const list = Array.isArray(orders) ? orders : []
  if (!list.length) {
    throw new Error('Không có đơn nào để xuất.')
  }

  const months = listOrderMonths(list)
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'QOA Florist'
  let totalCount = 0
  const usedNames = new Set()

  function uniqueSheetName(base) {
    let name = String(base || 'Sheet').slice(0, 31)
    if (!usedNames.has(name)) {
      usedNames.add(name)
      return name
    }
    let i = 2
    while (usedNames.has(`${name.slice(0, 28)}_${i}`)) i += 1
    name = `${name.slice(0, 28)}_${i}`
    usedNames.add(name)
    return name
  }

  if (months.length === 0) {
    const worksheet = workbook.addWorksheet(uniqueSheetName('Tất cả'))
    totalCount = fillSheet(worksheet, list)
  } else {
    const allSheet = workbook.addWorksheet(uniqueSheetName('Tất cả'))
    totalCount = fillSheet(allSheet, list)

    months
      .slice()
      .sort((a, b) => a.key.localeCompare(b.key))
      .forEach((item) => {
        const monthOrders = filterOrdersByMonth(list, item.year, item.month)
        if (!monthOrders.length) return
        const worksheet = workbook.addWorksheet(
          uniqueSheetName(`Tháng ${item.month}-${item.year}`),
        )
        fillSheet(worksheet, monthOrders)
      })

    const orphanOrders = list.filter((order) => !getOrderMonthKey(order))
    if (orphanOrders.length) {
      const worksheet = workbook.addWorksheet(uniqueSheetName('Khác'))
      fillSheet(worksheet, orphanOrders)
    }
  }

  const outName = filename || `DON_HANG_QOA_Tat_ca_${stampFilenameDate()}.xlsx`
  await writeWorkbookFile(workbook, outName)

  return {
    count: totalCount,
    filename: outName,
    sheets: workbook.worksheets.length,
    mode: 'all',
  }
}

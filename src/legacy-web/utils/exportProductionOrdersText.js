import { editableAddOnItems } from '../../lib/order-add-ons'
import { normalizeOrderItems } from './money'

const HEADERS = ['Tên', 'SĐT', 'Sản phẩm', 'Phụ Kiện', 'Ghi chú sản phẩm', 'Ghi chú đơn']

function orderSource(order) {
  return order?.raw && typeof order.raw === 'object' ? order.raw : order
}

function productLabel(item) {
  const quantity = Math.max(1, Number(item.quantity) || 1)
  const color = item.color ? ` (${item.color})` : ''
  return `${quantity}× ${item.productName || 'Sản phẩm'}${color}`
}

export function buildProductionOrdersRows(orders = []) {
  return [
    HEADERS,
    ...(Array.isArray(orders) ? orders : []).map((order) => {
      const source = orderSource(order)
      const items = normalizeOrderItems(source.items || order.items)
      const addOnItems = Array.isArray(order.addOnItems) ? order.addOnItems : editableAddOnItems(source)

      return [
        String(source.customerName || order.primaryName || '').trim(),
        String(source.customerPhone || order.secondaryPhone || '').trim(),
        items.map(productLabel).join('\n'),
        addOnItems.map((item) => {
          const name = String(item.name || '').trim()
          if (!name) return ''
          const quantity = Math.max(1, Number(item.quantity) || 1)
          return quantity > 1 ? `${quantity}× ${name}` : name
        }).filter(Boolean).join('\n'),
        items.filter((item) => item.note).map((item) => `${productLabel(item)}: ${item.note}`).join('\n'),
        String(source.note || order.note || '').trim(),
      ]
    }),
  ]
}

function filenameDate() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

function formatField(label, value) {
  const lines = String(value || '').split('\n').map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) return `${label}: —`
  if (lines.length === 1) return `${label}: ${lines[0]}`
  return `${label}:\n${lines.map((line) => `- ${line}`).join('\n')}`
}

function countNeededProducts(orders = []) {
  let productQuantity = 0
  let productLines = 0
  let addOnCount = 0

  for (const order of Array.isArray(orders) ? orders : []) {
    const source = orderSource(order)
    const items = normalizeOrderItems(source.items || order.items)
    const addOnItems = Array.isArray(order.addOnItems) ? order.addOnItems : editableAddOnItems(source)
    for (const item of items) {
      productLines += 1
      productQuantity += Math.max(1, Number(item.quantity) || 1)
    }
    addOnCount += addOnItems.reduce((sum, item) => {
      if (!String(item?.name || '').trim()) return sum
      return sum + Math.max(1, Number(item.quantity) || 1)
    }, 0)
  }

  return { productQuantity, productLines, addOnCount, orderCount: Array.isArray(orders) ? orders.length : 0 }
}

export function buildProductionOrdersText(orders = []) {
  const summary = countNeededProducts(orders)
  const header = [
    'QOA — SẢN PHẨM CẦN LÀM',
    `Cần ${summary.productQuantity} sản phẩm (${summary.productLines} dòng SP) · ${summary.orderCount} đơn${summary.addOnCount ? ` · ${summary.addOnCount} phụ kiện thêm` : ''}`,
    '==============================',
    '',
  ].join('\n')

  const body = buildProductionOrdersRows(orders)
    .slice(1)
    .map((row) => row.map((value, index) => formatField(HEADERS[index], value)).join('\n'))
    .join('\n\n------------------------------\n\n')

  return `${header}${body}`.replace(/\n/g, '\r\n')
}

export function downloadProductionOrdersText(orders = [], { filename } = {}) {
  if (!Array.isArray(orders) || orders.length === 0) {
    throw new Error('Chưa chọn đơn để xuất danh sách sản phẩm cần làm.')
  }

  const outName = filename || `QOA_san_pham_can_lam_${filenameDate()}_${orders.length}don.txt`
  const blob = new Blob(['\uFEFF', buildProductionOrdersText(orders)], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = outName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)

  return { count: orders.length, filename: outName }
}

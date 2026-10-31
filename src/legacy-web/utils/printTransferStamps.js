import { SHIPPING_PROVIDERS, SHIPPING_STATUS_LABELS } from '../constants/customRequestDefaults'
import { ORDER_STATUS_LABELS } from '../constants/orderStatus'
import { formatDeliverySlotDisplay, formatViDate, isoToDmY, toIsoDateInput } from './dateFormat'
import { exportElementToPdf } from './exportRequestPdf'
import { formatMoney, toDateInputValue } from './money'
import { normalizeTrackingCode } from './trackingCode'

function productLabel(item) {
  const name = item?.productName || item?.name || 'Sản phẩm'
  const qty = item?.quantity || 1
  const color = item?.color ? ` · ${item.color}` : ''
  return `${qty}× ${name}${color}`
}

function formatProductLines(items = []) {
  if (!Array.isArray(items) || items.length === 0) return ['—']
  return items.map((item) => {
    const price = Number(item?.unitPrice) > 0
      ? ` — ${formatMoney(Number(item.unitPrice) * Math.max(1, Number(item?.quantity) || 1))}`
      : ''
    return `${productLabel(item)}${price}`
  })
}

function formatProductNoteLines(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const note = String(item?.note || '').trim()
      if (!note) return ''
      return `${productLabel(item)}: ${note}`
    })
    .filter(Boolean)
}

function formatDay(value) {
  const iso = toDateInputValue(value) || toIsoDateInput(value)
  return isoToDmY(iso) || formatViDate(value) || String(value || '').trim() || ''
}

function providerLabel(id) {
  if (!id) return ''
  return SHIPPING_PROVIDERS.find((item) => item.id === id)?.label ?? id
}

function stampFilenameDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function moneyText(value) {
  const amount = Number(value) || 0
  return amount > 0 ? formatMoney(amount) : ''
}

const sheetStyle = {
  width: '794px',
  backgroundColor: '#ffffff',
  color: '#111111',
  fontFamily: "'Segoe UI', system-ui, sans-serif",
  padding: '28px',
  boxSizing: 'border-box',
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '16px',
  alignItems: 'start',
}

const stampStyle = {
  border: '1.5px solid #111111',
  borderRadius: '6px',
  padding: '12px 14px',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff',
  breakInside: 'avoid',
  pageBreakInside: 'avoid',
}

function buildStampElement(order) {
  const article = document.createElement('article')
  Object.assign(article.style, stampStyle)

  const raw = order.raw || {}
  const deliveryDate = formatDay(order.neededDate || raw.deliveryDate)
  const shipDate = formatDay(order.shipDate || raw.shipDate || raw.deliveryTimeSlot)
  const deliverySlot = formatDeliverySlotDisplay(raw.deliveryTimeSlot || order.shipTime)
  const orderStatus = ORDER_STATUS_LABELS[order.status || raw.status]?.label || ''
  const shippingStatus = SHIPPING_STATUS_LABELS[order.shippingStatus || raw.shippingStatus] || ''
  const tracking = order.trackingCode || normalizeTrackingCode(raw.shippingTrackingCode) || ''
  const shippingProvider = providerLabel(raw.shippingProvider)
  const deliveryNote = String(raw.deliveryNote || '').trim()
  const note = String(order.note || raw.note || '').trim()
  const paymentNote = String(order.paymentNote || raw.paymentNote || '').trim()
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : (Array.isArray(raw.items) ? raw.items : [])
  const addOnItems = Array.isArray(order.addOnItems) ? order.addOnItems : []
  const productNoteLines = formatProductNoteLines(items)

  const label = document.createElement('p')
  Object.assign(label.style, {
    margin: '0',
    fontSize: '10px',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: '#555555',
  })
  label.textContent = 'Tem vận chuyển'

  const code = document.createElement('p')
  Object.assign(code.style, {
    margin: '4px 0 8px',
    fontSize: '18px',
    fontWeight: '700',
    letterSpacing: '0.04em',
    wordBreak: 'break-all',
    color: '#111111',
  })
  code.textContent = order.code || '—'

  function addRow(key, value) {
    const text = String(value || '').trim()
    if (!text || text === '—') return null
    const row = document.createElement('div')
    Object.assign(row.style, {
      display: 'grid',
      gridTemplateColumns: '78px 1fr',
      gap: '6px',
      marginTop: '4px',
      alignItems: 'start',
    })
    const keyEl = document.createElement('span')
    Object.assign(keyEl.style, {
      fontSize: '10px',
      color: '#555555',
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
      lineHeight: '1.35',
    })
    keyEl.textContent = key
    const valueEl = document.createElement('span')
    Object.assign(valueEl.style, {
      fontSize: '12px',
      fontWeight: '700',
      wordBreak: 'break-word',
      color: '#111111',
      lineHeight: '1.35',
      whiteSpace: 'pre-wrap',
    })
    valueEl.textContent = text
    row.append(keyEl, valueEl)
    return row
  }

  function addBlock(title, lines) {
    const list = (lines || []).map((line) => String(line || '').trim()).filter(Boolean)
    if (!list.length) return null
    const wrap = document.createElement('div')
    Object.assign(wrap.style, {
      marginTop: '8px',
      paddingTop: '6px',
      borderTop: '1px dashed #999999',
    })
    const key = document.createElement('span')
    Object.assign(key.style, {
      display: 'block',
      marginBottom: '3px',
      fontSize: '10px',
      color: '#555555',
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
    })
    key.textContent = title
    const ul = document.createElement('ul')
    Object.assign(ul.style, {
      margin: '0',
      paddingLeft: '16px',
    })
    list.forEach((line) => {
      const li = document.createElement('li')
      Object.assign(li.style, {
        fontSize: '12px',
        lineHeight: '1.35',
        margin: '1px 0',
        color: '#111111',
        wordBreak: 'break-word',
      })
      li.textContent = line
      ul.appendChild(li)
    })
    wrap.append(key, ul)
    return wrap
  }

  const statusParts = [orderStatus, shippingStatus].filter(Boolean).join(' · ')
  const moneyParts = [
    moneyText(order.productsTotal) ? `SP ${moneyText(order.productsTotal)}` : '',
    moneyText(order.addOnAmount) ? `Thêm ${moneyText(order.addOnAmount)}` : '',
    moneyText(order.subtotal) ? `Tổng ${moneyText(order.subtotal)}` : '',
    moneyText(order.shippingFee) ? `Ship ${moneyText(order.shippingFee)}` : '',
    moneyText(order.deposit) ? `Cọc ${moneyText(order.deposit)}` : '',
    moneyText(order.codAmount) ? `COD ${moneyText(order.codAmount)}` : '',
  ].filter(Boolean).join(' · ')

  const rows = [
    addRow('Người đặt', order.primaryName),
    addRow('SĐT đặt', order.secondaryPhone),
    addRow('Người nhận', order.deliveryLine || order.primaryName),
    addRow('SĐT nhận', order.deliveryPhone || order.secondaryPhone),
    addRow('Địa chỉ', order.addressLine || raw.deliveryAddress),
    addRow('Ngày giao', deliveryDate),
    addRow('Ngày ship', shipDate && shipDate !== deliveryDate ? shipDate : ''),
    addRow('Khung giờ', deliverySlot && deliverySlot !== deliveryDate ? deliverySlot : ''),
    addRow('ĐVVC', shippingProvider),
    addRow('Mã vận đơn', tracking),
    addRow('Trạng thái', statusParts),
    addRow('Tiền', moneyParts),
    addRow('Ghi chú TT', paymentNote),
  ].filter(Boolean)

  const productsBlock = addBlock('Sản phẩm', formatProductLines(items))
  const addOnBlock = addBlock(
    'Yêu cầu thêm',
    addOnItems.map((item) => {
      const quantity = Math.max(1, Number(item?.quantity) || 1)
      const lineTotal = (Number(item?.amount) || 0) * quantity
      const amount = lineTotal > 0 ? ` — ${formatMoney(lineTotal)}` : ''
      return `${item?.name || 'Yêu cầu thêm'}${quantity > 1 ? ` ×${quantity}` : ''}${amount}`
    }),
  )
  const orderNoteBlock = addBlock('Ghi chú đơn', [
    note,
    deliveryNote ? `Giao hàng: ${deliveryNote}` : '',
  ].filter(Boolean))
  const productNotesBlock = addBlock('Ghi chú sản phẩm', productNoteLines)

  article.append(label, code, ...rows)
  if (productsBlock) article.appendChild(productsBlock)
  if (addOnBlock) article.appendChild(addOnBlock)
  if (orderNoteBlock) article.appendChild(orderNoteBlock)
  if (productNotesBlock) article.appendChild(productNotesBlock)
  return article
}

/**
 * Xuất PDF tem vận chuyển cho các đơn đã chọn (đủ nội dung đơn).
 * @param {Array} orders
 */
export async function printTransferStamps(orders = [], { filename } = {}) {
  const list = Array.isArray(orders) ? orders.filter(Boolean) : []
  if (list.length === 0) {
    throw new Error('Chưa chọn đơn để xuất stamp.')
  }

  const host = document.createElement('div')
  Object.assign(host.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    pointerEvents: 'none',
    zIndex: '-1',
  })

  const sheet = document.createElement('div')
  sheet.setAttribute('data-pdf-sheet', '')
  Object.assign(sheet.style, sheetStyle)
  list.forEach((order) => sheet.appendChild(buildStampElement(order)))
  host.appendChild(sheet)
  document.body.appendChild(host)

  const outName = filename || `qoa-stamp-${stampFilenameDate()}-${list.length}don.pdf`

  try {
    await new Promise((resolve) => window.setTimeout(resolve, 50))
    await exportElementToPdf(sheet, outName)
  } finally {
    host.remove()
  }

  return { count: list.length, filename: outName }
}

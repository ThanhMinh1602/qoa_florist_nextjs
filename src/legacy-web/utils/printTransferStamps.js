import { exportElementToPdf } from './exportRequestPdf'
import { normalizeTrackingCode } from './trackingCode'

function productLabel(item) {
  const name = item?.productName || item?.name || 'Sản phẩm'
  const qty = item?.quantity || 1
  const color = item?.color ? ` · ${item.color}` : ''
  return `${qty}× ${name}${color}`
}

function formatProductLines(items = []) {
  if (!Array.isArray(items) || items.length === 0) return ['—']
  return items.map((item) => productLabel(item))
}

function stampFilenameDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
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
  const name =
    String(order.deliveryLine || order.primaryName || raw.deliveryRecipientName || raw.customerName || '')
      .trim() || '—'
  const tracking = order.trackingCode || normalizeTrackingCode(raw.shippingTrackingCode) || ''
  const note = String(order.note || raw.note || '').trim()
  const deliveryNote = String(raw.deliveryNote || '').trim()
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : (Array.isArray(raw.items) ? raw.items : [])
  const productNotes = (Array.isArray(items) ? items : [])
    .map((item) => {
      const itemNote = String(item?.note || '').trim()
      if (!itemNote) return ''
      return `${productLabel(item)}: ${itemNote}`
    })
    .filter(Boolean)
  const noteLines = [
    note,
    deliveryNote ? `Giao hàng: ${deliveryNote}` : '',
    ...productNotes,
  ].filter(Boolean)

  function addRow(key, value) {
    const text = String(value || '').trim()
    if (!text || text === '—') return null
    const row = document.createElement('div')
    Object.assign(row.style, {
      display: 'grid',
      gridTemplateColumns: '88px 1fr',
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
      fontSize: '13px',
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

  const rows = [
    addRow('Tên', name),
    addRow('Mã vận đơn', tracking),
  ].filter(Boolean)

  const productsBlock = addBlock('Sản phẩm', formatProductLines(items))
  const notesBlock = addBlock('Ghi chú', noteLines)

  article.append(...rows)
  if (productsBlock) article.appendChild(productsBlock)
  if (notesBlock) article.appendChild(notesBlock)
  return article
}

/**
 * Xuất PDF tem vận chuyển: tên, mã vận đơn, sản phẩm, ghi chú.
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

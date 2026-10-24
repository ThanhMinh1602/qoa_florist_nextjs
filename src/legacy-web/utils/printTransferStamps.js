import { exportElementToPdf } from './exportRequestPdf'

function formatProductLines(items = []) {
  if (!Array.isArray(items) || items.length === 0) return ['—']
  return items.map((item) => {
    const name = item?.productName || item?.name || 'Sản phẩm'
    const qty = item?.quantity || 1
    const color = item?.color ? ` · ${item.color}` : ''
    return `${qty}× ${name}${color}`
  })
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
  padding: '32px',
  boxSizing: 'border-box',
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '20px',
}

const stampStyle = {
  border: '1.5px solid #111111',
  borderRadius: '6px',
  padding: '14px 16px',
  minHeight: '160px',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff',
}

function buildStampElement(order) {
  const article = document.createElement('article')
  Object.assign(article.style, stampStyle)

  const label = document.createElement('p')
  Object.assign(label.style, {
    margin: '0',
    fontSize: '11px',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: '#555555',
  })
  label.textContent = 'Tem vận chuyển'

  const code = document.createElement('p')
  Object.assign(code.style, {
    margin: '6px 0 12px',
    fontSize: '20px',
    fontWeight: '700',
    letterSpacing: '0.04em',
    wordBreak: 'break-all',
    color: '#111111',
  })
  code.textContent = order.code || '—'

  function addRow(key, value) {
    const row = document.createElement('div')
    Object.assign(row.style, {
      display: 'grid',
      gridTemplateColumns: '72px 1fr',
      gap: '8px',
      marginTop: '6px',
      alignItems: 'start',
    })
    const keyEl = document.createElement('span')
    Object.assign(keyEl.style, {
      fontSize: '11px',
      color: '#555555',
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
    })
    keyEl.textContent = key
    const valueEl = document.createElement('span')
    Object.assign(valueEl.style, {
      fontSize: '13px',
      fontWeight: '700',
      wordBreak: 'break-word',
      color: '#111111',
    })
    valueEl.textContent = value
    row.append(keyEl, valueEl)
    return row
  }

  const productsWrap = document.createElement('div')
  Object.assign(productsWrap.style, {
    marginTop: '10px',
    paddingTop: '8px',
    borderTop: '1px dashed #999999',
  })
  const productsKey = document.createElement('span')
  Object.assign(productsKey.style, {
    display: 'block',
    marginBottom: '4px',
    fontSize: '11px',
    color: '#555555',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  })
  productsKey.textContent = 'Sản phẩm'
  const list = document.createElement('ul')
  Object.assign(list.style, {
    margin: '0',
    paddingLeft: '18px',
  })
  formatProductLines(order.items).forEach((line) => {
    const li = document.createElement('li')
    Object.assign(li.style, {
      fontSize: '13px',
      lineHeight: '1.35',
      margin: '2px 0',
      color: '#111111',
    })
    li.textContent = line
    list.appendChild(li)
  })
  productsWrap.append(productsKey, list)

  article.append(
    label,
    code,
    addRow('Người nhận', order.deliveryLine || order.primaryName || '—'),
    addRow('SĐT', order.deliveryPhone || order.secondaryPhone || '—'),
    productsWrap,
  )
  return article
}

/**
 * Xuất PDF tem vận chuyển cho các đơn đã chọn.
 * @param {Array<{ code?: string, deliveryLine?: string, primaryName?: string, deliveryPhone?: string, secondaryPhone?: string, items?: Array }>} orders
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

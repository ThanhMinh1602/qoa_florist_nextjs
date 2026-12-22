function triggerDownload(dataUrl, filename) {
  const link = document.createElement('a')
  link.download = filename
  link.href = dataUrl
  link.click()
}

/** Vẽ thêm tên khách bên dưới mã QR (nếu có `label`). Không có tên → trả lại chính canvas. */
function composeQrCanvas(canvas, label) {
  const name = typeof label === 'string' ? label.trim() : ''
  if (!name) return canvas

  const padding = Math.round(canvas.width * 0.08)
  const fontSize = Math.max(20, Math.round(canvas.width * 0.075))
  const labelBlock = Math.round(fontSize * 1.6)

  const out = document.createElement('canvas')
  out.width = canvas.width + padding * 2
  out.height = canvas.height + padding * 2 + labelBlock

  const ctx = out.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)

  ctx.drawImage(canvas, padding, padding)

  ctx.fillStyle = '#1f2937'
  ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const maxTextWidth = out.width - padding * 2
  let text = name
  while (ctx.measureText(text).width > maxTextWidth && text.length > 4) {
    text = text.slice(0, -2)
  }
  if (text !== name) text = `${text}…`

  ctx.fillText(text, out.width / 2, canvas.height + padding + labelBlock / 2 + padding * 0.1)
  return out
}

/**
 * Tải ảnh QR. Nếu có `label` (tên khách hàng), vẽ tên bên dưới mã QR.
 */
export function downloadQrImage(canvas, filename, label) {
  if (!canvas) return false
  triggerDownload(composeQrCanvas(canvas, label).toDataURL('image/png'), filename)
  return true
}

/** Cùng ảnh như downloadQrImage nhưng trả Blob PNG (để nén ZIP hàng loạt). */
export function qrImageBlob(canvas, label) {
  return new Promise((resolve, reject) => {
    composeQrCanvas(canvas, label).toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không tạo được ảnh QR.'))), 'image/png')
  })
}

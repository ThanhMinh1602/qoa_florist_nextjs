import { createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeCanvas } from 'qrcode.react'
import { buildGreetingUrl } from '../../../constants/app'
import { QR_BG_COLOR, QR_FG_COLOR, qrHeartImageSettings } from '../../../constants/qrStyle'
import { qrImageBlob } from '../../../utils/downloadQr'

const SIZE = 512
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const cardDisplayName = (card) => (card.label || card.recipientName || '').replace(/\s*·\s*web$/i, '').trim()

function fileSlug(card) {
  const slug = cardDisplayName(card).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
  return `qoa-qr-${[card.code, slug].filter(Boolean).join('-') || card.id}.png`
}

/** qrcode.react vẽ trái tim sau khi ảnh tải xong: đợi ô giữa chuyển từ trắng sang màu QR. */
async function waitForHeart(canvas) {
  const ctx = canvas.getContext('2d')
  const mid = Math.floor(canvas.width / 2)
  for (let i = 0; i < 40; i += 1) {
    const [r, g] = ctx.getImageData(mid, mid, 1, 1).data
    if (r > 150 && g < 100) return
    await wait(50)
  }
}

/**
 * Dựng QR của các thiệp trong một root React tạm ngoài màn hình, rồi nén thành 1 file ZIP.
 * onProgress(done, total) để hiện tiến độ. Trả Blob ZIP.
 */
export async function buildQrZip(cards, onProgress) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;pointer-events:none'
  document.body.append(host)
  const root = createRoot(host)
  const refs = cards.map(() => createRef())
  try {
    root.render(
      cards.map((card, index) => (
        <QRCodeCanvas
          key={card.id}
          ref={refs[index]}
          value={buildGreetingUrl(card.id)}
          size={SIZE}
          level="H"
          includeMargin
          bgColor={QR_BG_COLOR}
          fgColor={QR_FG_COLOR}
          imageSettings={qrHeartImageSettings(SIZE)}
        />
      )),
    )
    for (let i = 0; i < 40 && refs.some((ref) => !ref.current); i += 1) await wait(25)
    if (refs.some((ref) => !ref.current)) throw new Error('Không dựng được mã QR để tải.')

    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    const used = new Set()
    for (let index = 0; index < cards.length; index += 1) {
      const card = cards[index]
      const canvas = refs[index].current
      await waitForHeart(canvas)
      let name = fileSlug(card)
      for (let n = 2; used.has(name); n += 1) name = fileSlug(card).replace(/\.png$/, `-${n}.png`)
      used.add(name)
      zip.file(name, await qrImageBlob(canvas, cardDisplayName(card)))
      onProgress?.(index + 1, cards.length)
    }
    return await zip.generateAsync({ type: 'blob' })
  } finally {
    root.unmount()
    host.remove()
  }
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

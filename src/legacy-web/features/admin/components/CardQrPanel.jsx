import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeCanvas } from 'qrcode.react'
import { buildGreetingUrl, isPublicBaseUrlUnreachable } from '../../../constants/app'
import { getTopicById } from '../../../constants/topics'
import { getEffectById } from '../../../constants/effects'
import { resolveCardTheme } from '../../../constants/occasions'
import { downloadQrImage } from '../../../utils/downloadQr'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, useToast } from '../../../components/ui'
import { QR_BG_COLOR, QR_FG_COLOR, qrHeartImageSettings } from '../../../constants/qrStyle'

/** Cảnh báo khi QR trỏ về localhost/LAN/preview — khách quét bằng điện thoại sẽ không mở được. */
export function PublicUrlWarning({ className = '' }) {
  if (!isPublicBaseUrlUnreachable()) return null
  return (
    <div role="alert" className={`flex items-start gap-2 rounded-field border border-warning-line bg-warning-soft px-3.5 py-3 text-body text-warning ${className}`}>
      <MaterialIcon name="warning" className="mt-0.5 shrink-0 text-lg" />
      <p>
        <strong>QR này sẽ không mở được trên điện thoại khách.</strong>{' '}
        Link đang trỏ về <span className="break-all font-mono text-xs">{window.location.origin}</span> (máy nội bộ / bản thử). Hãy cấu hình <code className="font-mono text-xs">NEXT_PUBLIC_PUBLIC_BASE_URL</code> là tên miền thật hoặc tạo QR từ trang chính thức.
      </p>
    </div>
  )
}

function CardQrPanel({ card, embedded = false, qrSize = 200 }) {
  const canvasRef = useRef(null)
  const [copied, setCopied] = useState(false)
  const toast = useToast()
  const topic = getTopicById(card.topicId)
  const { effectId } = resolveCardTheme(card)
  const effectName = effectId !== card.topicId ? getEffectById(effectId)?.name : ''
  const greetingUrl = buildGreetingUrl(card.id)

  function handleCopyUrl() {
    navigator.clipboard.writeText(greetingUrl).then(
      () => {
        setCopied(true)
        toast.success('Đã sao chép link QR')
        window.setTimeout(() => setCopied(false), 2000)
      },
      () => toast.error('Không sao chép được link', { description: 'Trình duyệt chặn quyền clipboard.' }),
    )
  }

  function handleDownloadQr() {
    const name = card.label || card.recipientName || ''
    const slug = name ? name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') : card.id
    if (downloadQrImage(canvasRef.current, `qoa-qr-${slug || card.id}.png`, name)) toast.success('Đã tải ảnh QR')
  }

  return (
    <div
      className={
        embedded
          ? 'rounded-panel border border-line bg-warm-50 p-4'
          : 'mt-8 rounded-panel border border-success-line bg-success-soft/60 p-5 sm:p-6'
      }
    >
      {!embedded ? (
        <div className="flex items-start gap-3">
          <MaterialIcon name="check_circle" className="text-2xl text-success" filled />
          <div>
            <h4 className="text-title-sm font-semibold text-on-surface">Đã tạo thiệp & mã QR</h4>
            <p className="mt-1 text-sm text-on-surface-variant">
              {card.label ? (
                <>
                  <span className="font-medium">{card.label}</span>
                  {' · '}
                </>
              ) : null}
              Chủ đề: <span className="font-medium">{topic?.name ?? card.topicId}{effectName ? ` · ${effectName}` : ''}</span>
              {effectId === 'galaxy_love' ? (
                <>
                  {' — '}
                  {(card.keywords || []).filter(Boolean).slice(0, 3).join(' · ') || 'Galaxy'}
                </>
              ) : (
                <>
                  {' — Người nhận: '}
                  <span className="font-medium">{card.recipientName}</span>
                </>
              )}
            </p>
          </div>
        </div>
      ) : (
        <h4 className="text-body font-semibold text-on-surface">Mã QR thiệp</h4>
      )}

      <PublicUrlWarning className="mt-4" />

      <div
        className={[
          'flex flex-col items-center gap-4 md:flex-row md:items-start',
          embedded ? 'mt-4' : 'mt-6',
        ].join(' ')}
      >
        <div className="rounded-panel bg-white p-3 shadow-e1 ring-1 ring-line sm:p-4">
          <QRCodeCanvas
            ref={canvasRef}
            value={greetingUrl}
            size={qrSize}
            level="H"
            includeMargin
            bgColor={QR_BG_COLOR}
            fgColor={QR_FG_COLOR}
            imageSettings={qrHeartImageSettings(qrSize)}
          />
        </div>

        <div className="w-full flex-1 space-y-3">
          <div>
            <p className="text-dense text-warm-600">ID thiệp</p>
            <p className="mt-1 break-all font-mono text-sm text-on-surface">{card.id}</p>
          </div>

          <div>
            <p className="text-dense text-warm-600">Link quét QR</p>
            <p className="mt-1 break-all text-body text-primary">{greetingUrl}</p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="secondary" icon={copied ? 'check' : 'content_copy'} onClick={handleCopyUrl}>
              {copied ? 'Đã sao chép!' : 'Sao chép link'}
            </Button>
            <Button icon="download" onClick={handleDownloadQr}>Tải ảnh QR</Button>
            {!embedded ? (
              <Button as={Link} to="/admin/qr" variant="secondary">Danh sách QR</Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

export default CardQrPanel

import { useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { PrimaryCTA, SecondaryCTA, useShopContact } from '../../../components/public'
import { getEffectById } from '../../../constants/effects'
import { getOccasionById } from '../../../constants/occasions'
import { openFacebookMessenger } from '../../../utils/facebook'
import { buildZaloChatUrlTo } from '../../../utils/zalo'
import {
  LIMITS,
  SAMPLE_RECIPIENT,
  buildOrderMessage,
  buildOrderMessageShort,
  clampText,
  stripDiacritics,
} from '../cardGallery'

function TextField({ id, label, value, max, multiline = false, onChange, ...rest }) {
  const used = Array.from(value).length
  const Control = multiline ? 'textarea' : 'input'
  return (
    <div className="qc-field">
      <label htmlFor={id} className="qc-field__label">
        {label}
        <span className={`qc-count ${used >= max ? 'is-full' : ''}`} aria-hidden>{used}/{max}</span>
      </label>
      <Control
        id={id}
        className="qc-field__control"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        {...(multiline ? { rows: 3 } : { type: 'text', enterKeyHint: 'next' })}
        {...rest}
      />
    </div>
  )
}

/**
 * "Thử tên của bạn" — chỉ là state trên trình duyệt, KHÔNG gửi đi đâu.
 * typed = { recipientName, senderName, message }; onChange(field, value).
 */
export function PersonalizeFields({ typed, onChange, occasionId, idPrefix = 'qc' }) {
  const occasion = getOccasionById(occasionId)
  return (
    <div className="qc-fields">
      <TextField
        id={`${idPrefix}-recipient`}
        label="Người nhận"
        value={typed.recipientName}
        max={LIMITS.recipientName}
        placeholder={`VD: ${SAMPLE_RECIPIENT}`}
        onChange={(value) => onChange('recipientName', clampText(value, LIMITS.recipientName, { singleLine: true }))}
      />
      <TextField
        id={`${idPrefix}-sender`}
        label="Người gửi"
        value={typed.senderName}
        max={LIMITS.senderName}
        placeholder="VD: Minh"
        onChange={(value) => onChange('senderName', clampText(value, LIMITS.senderName, { singleLine: true }))}
      />
      <TextField
        id={`${idPrefix}-message`}
        label="Lời chúc ngắn"
        multiline
        value={typed.message}
        max={LIMITS.message}
        placeholder={occasion?.defaultMessage}
        onChange={(value) => onChange('message', clampText(value, LIMITS.message))}
      />
      <p className="qc-privacy">
        <MaterialIcon name="lock" className="text-base" />
        Chỉ để xem thử trên máy bạn, không lưu và không gửi đi đâu.
      </p>
    </div>
  )
}

function isTouchDevice() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * CTA duy nhất của trang: nhắn shop (Messenger / Zalo) với tin soạn sẵn dịp + hiệu ứng (+ tên).
 * Shop tạo QR thật trong admin — trang này không gửi yêu cầu nào lên server.
 */
export function OrderCta({ theme, typed }) {
  const [note, setNote] = useState('')
  const { zaloPhone } = useShopContact()
  const occasion = getOccasionById(theme.occasionId)
  const effect = getEffectById(theme.effectId)
  const recipient = typed.recipientName.trim()

  async function handleMessenger() {
    await openFacebookMessenger(buildOrderMessageShort(theme, typed), { clipboardText: buildOrderMessage(theme, typed) })
    setNote('Đã sao chép tin nhắn. Nếu khung chat trống, bạn dán vào rồi gửi nhé.')
  }

  async function handleZalo() {
    const url = buildZaloChatUrlTo(zaloPhone, stripDiacritics(buildOrderMessageShort(theme, typed)))
    const full = buildOrderMessage(theme, typed)
    let copied
    // Desktop: mở tab trước khi await (tránh chặn popup); mobile: copy xong mới rời trang.
    if (isTouchDevice()) {
      copied = await copyToClipboard(full)
      window.location.href = url
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
      copied = await copyToClipboard(full)
    }
    setNote(copied ? 'Đã sao chép tin nhắn. Nếu khung chat trống, bạn dán vào rồi gửi nhé.' : '')
  }

  return (
    <section className="qc-cta">
      <h3 className="qc-cta__title">Đặt hoa kèm thiệp này</h3>
      <p className="qc-cta__summary">
        {occasion?.name}, hiệu ứng {effect?.name}
        {recipient ? `, gửi ${recipient}` : ''}
      </p>
      <div className="qc-cta__actions">
        <PrimaryCTA icon="chat" onClick={handleMessenger} magnetic={false}>
          Nhắn qua Messenger
        </PrimaryCTA>
        {zaloPhone ? (
          <SecondaryCTA icon="sms" onClick={handleZalo} magnetic={false}>
            Nhắn qua Zalo
          </SecondaryCTA>
        ) : null}
      </div>
      <p className="qc-cta__note" role="status">
        {note || 'Tin nhắn có sẵn dịp và hiệu ứng bạn chọn. Shop tư vấn hoa và tạo mã QR thiệp cho bạn.'}
      </p>
    </section>
  )
}

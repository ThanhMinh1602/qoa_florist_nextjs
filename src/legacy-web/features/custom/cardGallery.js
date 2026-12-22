import { OCCASIONS, defaultHeadline, getOccasionById } from '../../constants/occasions.js'
import { getEffectById } from '../../constants/effects.js'

/**
 * Logic thuần cho trang xem thử "Thiệp QR 3D" (/shop/card) — khách CHỈ xem trước,
 * không tạo thiệp/QR. Tên & lời chúc khách gõ chỉ ở state trình duyệt, đi ra ngoài
 * duy nhất qua tin nhắn Messenger/Zalo do chính khách bấm gửi.
 */

export const LIMITS = { recipientName: 24, senderName: 24, message: 160 }

/** Tên mẫu khi khách chưa gõ — để cảnh 3D có chữ mà hiện. */
export const SAMPLE_RECIPIENT = 'Mai Anh'

/** ?occasion= & ?effect= → { occasionId, effectId } hợp lệ (chỉ có effect → dịp đầu tiên chứa nó). */
export function resolveGalleryTheme(occasionParam, effectParam) {
  let occasion = getOccasionById(occasionParam)
  if (!occasion && getEffectById(effectParam)) {
    occasion = OCCASIONS.find((item) => item.effects.includes(effectParam))
  }
  occasion ??= OCCASIONS[0]
  const effectId = occasion.effects.includes(effectParam) ? effectParam : occasion.effects[0]
  return { occasionId: occasion.id, effectId }
}

/** Hiệu ứng kế/trước trong cùng dịp (vòng tròn). dir = 1 | -1. */
export function stepEffect(occasionId, effectId, dir) {
  const list = getOccasionById(occasionId)?.effects ?? []
  if (list.length === 0) return effectId
  const index = Math.max(0, list.indexOf(effectId))
  return list[(index + dir + list.length) % list.length]
}

/** Cắt theo ký tự (không cắt đôi emoji/dấu tổ hợp kiểu surrogate). Tên: gộp khoảng trắng, bỏ xuống dòng. */
export function clampText(value, max, { singleLine = false } = {}) {
  let text = String(value ?? '')
  if (singleLine) text = text.replace(/\s+/g, ' ').replace(/^\s+/, '')
  return Array.from(text).slice(0, max).join('')
}

/** Dữ liệu khách gõ → props cho TopicGreetingScreen (điền mẫu khi để trống). */
export function buildPreviewProps({ occasionId, effectId }, { recipientName, senderName, message }) {
  const occasion = getOccasionById(occasionId)
  const recipient = String(recipientName ?? '').trim() || SAMPLE_RECIPIENT
  const sender = String(senderName ?? '').trim()
  const text = String(message ?? '').trim() || occasion?.defaultMessage || ''
  return {
    topicId: occasionId,
    effectId,
    headline: defaultHeadline(occasionId, effectId),
    recipientName: recipient,
    senderName: sender,
    message: text,
    // Ngân hà dùng keywords/messages thay cho tên + lời chúc.
    keywords: [recipient, sender].filter(Boolean),
    messages: text ? [text] : [],
  }
}

function describeChoice({ occasionId, effectId }) {
  const occasion = getOccasionById(occasionId)
  const effect = getEffectById(effectId)
  return { occasionName: occasion?.name ?? occasionId, effectName: effect?.name ?? effectId }
}

/** Tin đầy đủ (copy vào clipboard) — shop đọc là tạo được QR thật. */
export function buildOrderMessage(theme, typed = {}) {
  const { occasionName, effectName } = describeChoice(theme)
  const recipient = String(typed.recipientName ?? '').trim()
  const sender = String(typed.senderName ?? '').trim()
  const message = String(typed.message ?? '').trim()
  return [
    'Xin chào QOA Florist, mình muốn đặt hoa kèm thiệp QR 3D.',
    `- Dịp: ${occasionName}`,
    `- Hiệu ứng: ${effectName}`,
    recipient ? `- Người nhận: ${recipient}` : null,
    sender ? `- Người gửi: ${sender}` : null,
    message ? `- Lời chúc: ${message}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Tin một dòng cho ?text= (Messenger/Zalo hay cắt URL dài). */
export function buildOrderMessageShort(theme, typed = {}) {
  const { occasionName, effectName } = describeChoice(theme)
  const recipient = String(typed.recipientName ?? '').trim()
  const sender = String(typed.senderName ?? '').trim()
  return [
    `Xin chào QOA, mình muốn đặt hoa kèm thiệp QR 3D: dịp ${occasionName}, hiệu ứng ${effectName}`,
    recipient ? `gửi ${recipient}` : null,
    sender ? `từ ${sender}` : null,
  ]
    .filter(Boolean)
    .join(', ')
}

/** Bỏ dấu tiếng Việt — link Zalo giữ ngắn như các tin Zalo khác trong app (utils/zalo.js). */
export function stripDiacritics(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
}

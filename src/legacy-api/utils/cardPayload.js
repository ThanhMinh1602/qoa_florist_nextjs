/**
 * Chuẩn hoá + validate nội dung thiệp QR theo chủ đề (dùng cho POST/PATCH /cards).
 * Trả `fields` = các cột nội dung sẽ ghi vào Card (senderName, recipientName, message, keywords, messages, music).
 */

/** Chủ đề chạy qua GreetingStage (scene 3D) — khớp với stage/sceneRegistry.js (có test). */
export const SCENE_TOPIC_IDS = [
  'rose_bloom',
  'petal_rain',
  'starry_sky',
  'fireworks',
  'lanterns',
  'giftbox',
  'cake',
]

const MAX_MESSAGES = 10
const MAX_KEYWORDS = 6

export function normalizePhraseList(value, max) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? '').trim()).filter(Boolean).slice(0, max)
  }
  const str = String(value ?? '')
  const bracketMatches = [...str.matchAll(/\[([^\]]*)\]/g)].map((match) => match[1].trim())
  if (bracketMatches.length > 0) {
    return bracketMatches.filter(Boolean).slice(0, max)
  }
  return str
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max)
}

const text = (value) => String(value ?? '').trim()

/** Validate theo chủ đề — mở rộng khi thêm anim mới */
export function validateTopicPayload(topicId, body) {
  const label = text(body.label)
  if (!label) {
    return {
      ok: false,
      message:
        topicId === 'galaxy_love'
          ? 'Vui lòng nhập tên khách hàng.'
          : 'Vui lòng nhập tên gợi nhớ cho QR.',
    }
  }

  if (topicId === 'galaxy_love') {
    const keywords = normalizePhraseList(body.keywords, MAX_KEYWORDS)
    const messages = normalizePhraseList(body.messages, MAX_MESSAGES)
    if (keywords.length === 0) {
      return { ok: false, message: 'Nhập ít nhất 1 keyword bay quanh ngân hà (tối đa 6).' }
    }
    if (messages.length === 0) {
      return { ok: false, message: 'Nhập ít nhất 1 lời nhắn trong ngân hà (tối đa 10).' }
    }
    return {
      ok: true,
      label,
      fields: {
        senderName: '',
        recipientName: label,
        message: messages.join('\n'),
        keywords,
        messages,
        music: text(body.music),
      },
    }
  }

  const recipientName = text(body.recipientName)
  const message = text(body.message)

  if (SCENE_TOPIC_IDS.includes(topicId)) {
    if (!recipientName || !message) {
      return { ok: false, message: 'Cần tên người nhận và lời chúc chính.' }
    }
    if (normalizePhraseList(body.messages, Infinity).length > MAX_MESSAGES) {
      return { ok: false, message: `Lời nhắn phụ tối đa ${MAX_MESSAGES} dòng.` }
    }
    return {
      ok: true,
      label,
      fields: {
        senderName: text(body.senderName),
        recipientName,
        message,
        keywords: normalizePhraseList(body.keywords, MAX_KEYWORDS),
        messages: normalizePhraseList(body.messages, MAX_MESSAGES),
        music: text(body.music),
      },
    }
  }

  if (!recipientName || !message) {
    return {
      ok: false,
      message:
        topicId === 'birthday'
          ? 'Sinh nhật cần tên người nhận và lời chúc.'
          : 'Vui lòng nhập đủ thông tin thiệp theo chủ đề.',
    }
  }

  return {
    ok: true,
    label,
    fields: { senderName: text(body.senderName), recipientName, message, keywords: [], messages: [], music: '' },
  }
}

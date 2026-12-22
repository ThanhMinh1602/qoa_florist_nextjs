/**
 * Chuẩn hoá + validate nội dung thiệp QR theo dịp/hiệu ứng (dùng cho POST/PATCH /cards).
 * card.topicId = dịp (hoặc topicId cũ), card.effectId = hiệu ứng.
 * Trả `fields` = các cột nội dung sẽ ghi vào Card (effectId, headline, senderName, recipientName, message, keywords, messages, music).
 */

/** Dịp → hiệu ứng — khớp constants/occasions.js + effects.js phía web (có test). */
export const OCCASION_EFFECTS = {
  sinh_nhat: ['cake', 'birthday_particles', 'giftbox', 'balloons'],
  tinh_yeu: [
    'galaxy_love',
    'beating_heart',
    'particle_morph',
    'rose_bloom',
    'love_letter',
    'red_string',
    'neon_heart',
    'love_code',
    'sakura_heart',
    'butterfly_heart',
    'heart_tunnel',
    'infinity_ribbon',
    'love_lock',
    'petal_rain',
  ],
  ky_niem: ['starry_sky', 'lanterns', 'wedding_rings', 'love_lock', 'infinity_ribbon', 'red_string'],
  cuoi: ['wedding_rings', 'petal_rain', 'rose_bloom', 'love_lock', 'infinity_ribbon', 'red_string'],
  tot_nghiep: ['graduation_caps', 'diploma_scroll', 'fireworks'],
  nha_giao: ['chalkboard', 'paper_cranes', 'rose_bloom'],
  phu_nu: ['rose_bloom', 'petal_rain', 'giftbox'],
  tet: ['tet_blossoms', 'fireworks', 'lanterns'],
  trung_thu: ['mid_autumn', 'lanterns'],
  giang_sinh: ['christmas_snow', 'giftbox', 'starry_sky'],
  cam_on: ['paper_cranes', 'rose_bloom', 'balloons', 'love_letter'],
  xin_loi: ['rainbow_after_rain', 'paper_cranes', 'love_letter'],
  chuc_mung: ['balloons', 'fireworks'],
  me_cha: ['rose_bloom', 'lanterns'],
}

/** topicId cũ (thiệp tạo trước khi tách dịp/hiệu ứng, không có effectId) → [dịp, hiệu ứng]. */
export const LEGACY_TOPICS = {
  birthday: ['sinh_nhat', 'birthday_particles'],
  galaxy_love: ['tinh_yeu', 'galaxy_love'],
  rose_bloom: ['tinh_yeu', 'rose_bloom'],
  petal_rain: ['tinh_yeu', 'petal_rain'],
  starry_sky: ['ky_niem', 'starry_sky'],
  fireworks: ['chuc_mung', 'fireworks'],
  lanterns: ['ky_niem', 'lanterns'],
  giftbox: ['sinh_nhat', 'giftbox'],
  cake: ['sinh_nhat', 'cake'],
}

export const EFFECT_IDS = [...new Set(Object.values(OCCASION_EFFECTS).flat())]

/** Hiệu ứng không chạy qua GreetingStage (scene 3D). */
const NON_STAGE_EFFECTS = ['galaxy_love', 'birthday_particles']

/** Hiệu ứng chạy qua GreetingStage — khớp với stage/sceneRegistry.js (có test). */
export const SCENE_TOPIC_IDS = EFFECT_IDS.filter((id) => !NON_STAGE_EFFECTS.includes(id))

const MAX_HEADLINE = 60

/** effectId gửi lên, hoặc suy từ topicId (thiệp cũ → hiệu ứng cũ; dịp → hiệu ứng đầu). */
export function resolveEffectId(topicId, effectId) {
  return String(effectId ?? '').trim() || LEGACY_TOPICS[topicId]?.[1] || OCCASION_EFFECTS[topicId]?.[0] || ''
}

/** Lọc danh sách theo dịp: gồm cả thiệp cũ có topicId thuộc dịp đó. */
export function topicIdsForFilter(topicId) {
  const legacy = Object.keys(LEGACY_TOPICS).filter((id) => LEGACY_TOPICS[id][0] === topicId)
  return [topicId, ...legacy]
}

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

/** Validate theo dịp + hiệu ứng (trường bắt buộc tuỳ hiệu ứng). */
export function validateTopicPayload(topicId, body) {
  const isOccasion = Object.hasOwn(OCCASION_EFFECTS, topicId)
  if (!isOccasion && !Object.hasOwn(LEGACY_TOPICS, topicId)) {
    return { ok: false, message: 'Chủ đề thiệp không hợp lệ.' }
  }
  const effectId = resolveEffectId(topicId, body.effectId)
  if (!EFFECT_IDS.includes(effectId)) {
    return { ok: false, message: 'Hiệu ứng thiệp không hợp lệ.' }
  }
  if (isOccasion && !OCCASION_EFFECTS[topicId].includes(effectId)) {
    return { ok: false, message: 'Hiệu ứng này không thuộc dịp đã chọn.' }
  }

  const label = text(body.label)
  if (!label) {
    return {
      ok: false,
      message:
        effectId === 'galaxy_love'
          ? 'Vui lòng nhập tên khách hàng.'
          : 'Vui lòng nhập tên gợi nhớ cho QR.',
    }
  }

  if (effectId === 'galaxy_love') {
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
        effectId,
        headline: '',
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

  if (SCENE_TOPIC_IDS.includes(effectId)) {
    if (!recipientName || !message) {
      return { ok: false, message: 'Cần tên người nhận và lời chúc chính.' }
    }
    if (normalizePhraseList(body.messages, Infinity).length > MAX_MESSAGES) {
      return { ok: false, message: `Lời nhắn phụ tối đa ${MAX_MESSAGES} dòng.` }
    }
    const headline = text(body.headline)
    if (headline.length > MAX_HEADLINE) {
      return { ok: false, message: `Tiêu đề lớn tối đa ${MAX_HEADLINE} ký tự.` }
    }
    return {
      ok: true,
      label,
      fields: {
        effectId,
        headline,
        senderName: text(body.senderName),
        recipientName,
        message,
        keywords: normalizePhraseList(body.keywords, MAX_KEYWORDS),
        messages: normalizePhraseList(body.messages, MAX_MESSAGES),
        music: text(body.music),
      },
    }
  }

  // birthday_particles
  if (!recipientName || !message) {
    return { ok: false, message: 'Sinh nhật cần tên người nhận và lời chúc.' }
  }

  return {
    ok: true,
    label,
    fields: { effectId, headline: '', senderName: text(body.senderName), recipientName, message, keywords: [], messages: [], music: '' },
  }
}

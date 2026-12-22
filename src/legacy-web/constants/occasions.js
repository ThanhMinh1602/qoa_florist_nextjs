/**
 * Dịp tặng thiệp (card.topicId) → danh sách hiệu ứng (card.effectId, constants/effects.js) theo thứ tự hiển thị.
 * - headline: "Tiêu đề lớn" mặc định; headlines[effectId] ghi đè cho riêng một hiệu ứng.
 * - thumb: CSS background (chỉ gradient) cho ô chọn dịp.
 * Backend giữ bản sao OCCASION_EFFECTS / LEGACY_TOPICS ở src/legacy-api/utils/cardPayload.js (test so khớp).
 */
export const OCCASIONS = [
  {
    id: 'sinh_nhat',
    name: 'Sinh nhật',
    icon: 'cake',
    accent: '#f59e0b',
    description: 'Thổi nến, bóng bay, hộp quà cho ngày của riêng họ.',
    defaultMessage: 'Chúc bạn một ngày sinh nhật thật rực rỡ, ngập tràn yêu thương và những điều tốt đẹp nhất!',
    headline: 'Chúc mừng sinh nhật',
    effects: ['cake', 'birthday_particles', 'giftbox', 'balloons'],
    thumb: 'radial-gradient(circle at 28% 30%, #fde68a 0 5%, transparent 6%), radial-gradient(circle at 72% 64%, #f9a8d4 0 6%, transparent 7%), linear-gradient(150deg, #7c2d12, #f59e0b 55%, #fcd34d)',
  },
  {
    id: 'tinh_yeu',
    name: 'Tình yêu',
    icon: 'favorite',
    accent: '#f43f5e',
    description: 'Một khoảnh khắc lãng mạn gửi người thương.',
    defaultMessage: 'Mỗi ngày bên nhau đều là một món quà. Yêu thương thật nhiều!',
    headline: 'Gửi người thương',
    headlines: { particle_morph: 'Anh yêu em', love_code: 'Hello, my love', love_lock: 'Khoá chặt yêu thương', red_string: 'Định mệnh của nhau', infinity_ribbon: 'Mãi mãi bên nhau' },
    effects: [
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
    thumb: 'radial-gradient(circle at 50% 46%, #fda4af 0 9%, #e11d48 20%, transparent 40%), conic-gradient(from 40deg, #1f0414, #5b1048, #1f0414, #3b0a3a, #1f0414)',
  },
  {
    id: 'ky_niem',
    name: 'Kỷ niệm',
    icon: 'event',
    accent: '#93c5fd',
    description: 'Đánh dấu cột mốc đáng nhớ bên nhau.',
    defaultMessage: 'Cảm ơn vì tất cả những ngày đã qua — và những ngày còn ở phía trước.',
    headline: 'Kỷ niệm của chúng mình',
    headlines: { infinity_ribbon: 'Mãi mãi bên nhau' },
    effects: ['starry_sky', 'lanterns', 'wedding_rings', 'love_lock', 'infinity_ribbon', 'red_string'],
    thumb: 'radial-gradient(circle at 25% 30%, #fff 0 1.5%, transparent 2.5%), radial-gradient(circle at 68% 40%, #fff 0 1%, transparent 2%), radial-gradient(ellipse at 60% 78%, #fdba74 0 4%, transparent 12%), linear-gradient(180deg, #020617, #1e3a8a 75%, #6d28d9)',
  },
  {
    id: 'cuoi',
    name: 'Đám cưới',
    icon: 'diamond',
    accent: '#e8c07d',
    description: 'Chúc phúc cho đôi uyên ương.',
    defaultMessage: 'Chúc hai bạn trăm năm hạnh phúc, luôn yêu thương nhau như ngày đầu.',
    headline: 'Chúc mừng hạnh phúc',
    headlines: { love_lock: 'Trăm năm khoá chặt', red_string: 'Duyên trời se', infinity_ribbon: 'Trăm năm hạnh phúc' },
    effects: ['wedding_rings', 'petal_rain', 'rose_bloom', 'love_lock', 'infinity_ribbon', 'red_string'],
    thumb: 'radial-gradient(circle at 42% 50%, transparent 0 12%, #fcd34d 13% 16%, transparent 17%), radial-gradient(circle at 58% 50%, transparent 0 12%, #fef3c7 13% 16%, transparent 17%), linear-gradient(160deg, #3f1d2b, #9f1239 60%, #fbcfe8)',
  },
  {
    id: 'tot_nghiep',
    name: 'Tốt nghiệp',
    icon: 'school',
    accent: '#fbbf24',
    description: 'Chúc mừng thành tích và chặng đường mới.',
    defaultMessage: 'Bao nỗ lực đã đơm hoa. Chúc chặng đường mới phía trước thật rực rỡ!',
    headline: 'Chúc mừng tốt nghiệp',
    effects: ['graduation_caps', 'diploma_scroll', 'fireworks'],
    thumb: 'radial-gradient(circle at 30% 28%, #fde047 0 1.5%, transparent 2.5%), conic-gradient(from 225deg at 50% 48%, #0f172a 0 90deg, transparent 90deg), linear-gradient(180deg, #0f172a, #1e3a8a 70%, #f59e0b)',
  },
  {
    id: 'nha_giao',
    name: 'Nhà giáo 20/11',
    icon: 'history_edu',
    accent: '#4ade80',
    description: 'Tri ân thầy cô ngày 20/11.',
    defaultMessage: 'Kính chúc thầy cô luôn mạnh khoẻ, hạnh phúc và mãi giữ lửa với nghề.',
    headline: 'Tri ân thầy cô',
    effects: ['chalkboard', 'paper_cranes', 'rose_bloom'],
    thumb: 'linear-gradient(170deg, transparent 46%, rgba(255,255,255,0.6) 47% 48.5%, transparent 49.5%), radial-gradient(ellipse at 30% 25%, rgba(255,255,255,0.16), transparent 55%), linear-gradient(180deg, #14532d, #052e16)',
  },
  {
    id: 'phu_nu',
    name: 'Phụ nữ 8/3 · 20/10',
    icon: 'local_florist',
    accent: '#ec4899',
    description: 'Hoa và lời chúc cho một nửa thế giới.',
    defaultMessage: 'Chúc bạn luôn xinh đẹp, rạng rỡ và được yêu thương mỗi ngày.',
    headline: 'Chúc mừng ngày Phụ nữ',
    effects: ['rose_bloom', 'petal_rain', 'giftbox'],
    thumb: 'radial-gradient(circle at 22% 30%, #fbcfe8 0 4%, transparent 5%), radial-gradient(circle at 70% 26%, #fda4af 0 3%, transparent 4%), radial-gradient(circle at 50% 62%, #f472b6 0 10%, #be185d 20%, transparent 36%), linear-gradient(160deg, #3b0d1f, #9d174d 70%, #fbcfe8)',
  },
  {
    id: 'tet',
    name: 'Tết',
    icon: 'festival',
    accent: '#ef4444',
    description: 'Chúc năm mới an khang, vạn sự như ý.',
    defaultMessage: 'Chúc bạn và gia đình một năm mới an khang thịnh vượng, vạn sự như ý.',
    headline: 'Chúc mừng năm mới',
    headlines: { lanterns: 'Đón xuân an lành' },
    effects: ['tet_blossoms', 'fireworks', 'lanterns'],
    thumb: 'radial-gradient(circle at 30% 30%, #fef08a 0 3%, #eab308 5%, transparent 9%), radial-gradient(circle at 66% 56%, #fecdd3 0 3%, #f43f5e 5%, transparent 10%), linear-gradient(160deg, #450a0a, #b91c1c 60%, #f59e0b)',
  },
  {
    id: 'trung_thu',
    name: 'Trung thu',
    icon: 'bedtime',
    accent: '#fbbf24',
    description: 'Đoàn viên dưới trăng rằm.',
    defaultMessage: 'Chúc một mùa trăng tròn đầy, gia đình sum vầy và thật nhiều niềm vui.',
    headline: 'Trung thu đoàn viên',
    effects: ['mid_autumn', 'lanterns'],
    thumb: 'radial-gradient(circle at 62% 32%, #fef9c3 0 13%, #fde68a 16%, transparent 28%), radial-gradient(circle at 28% 74%, #fdba74 0 4%, #ea580c 7%, transparent 13%), linear-gradient(180deg, #0c0a2e, #312e81 70%, #7c2d12)',
  },
  {
    id: 'giang_sinh',
    name: 'Giáng sinh',
    icon: 'ac_unit',
    accent: '#f87171',
    description: 'Tuyết rơi, quà ấm và lời chúc an lành.',
    defaultMessage: 'Chúc bạn một mùa Giáng sinh an lành, ấm áp bên những người thương yêu.',
    headline: 'Merry Christmas',
    effects: ['christmas_snow', 'giftbox', 'starry_sky'],
    thumb: 'radial-gradient(circle at 20% 25%, #fff 0 1.5%, transparent 2.5%), radial-gradient(circle at 74% 38%, #fff 0 1.2%, transparent 2.2%), radial-gradient(circle at 50% 28%, #fde047 0 2.5%, transparent 3.5%), conic-gradient(from 150deg at 50% 30%, #15803d 0 60deg, transparent 60deg), linear-gradient(180deg, #450a0a, #7f1d1d 70%, #fee2e2)',
  },
  {
    id: 'cam_on',
    name: 'Cảm ơn',
    icon: 'volunteer_activism',
    accent: '#fb7185',
    description: 'Một lời cảm ơn thật lòng.',
    defaultMessage: 'Cảm ơn bạn vì tất cả. Có bạn, mọi thứ đều tốt đẹp hơn.',
    headline: 'Cảm ơn bạn',
    headlines: { love_letter: 'Thư cảm ơn' },
    effects: ['paper_cranes', 'rose_bloom', 'balloons', 'love_letter'],
    thumb: 'linear-gradient(135deg, transparent 42%, #fda4af 42% 50%, transparent 50%), linear-gradient(45deg, transparent 47%, #fff1f2 47% 55%, transparent 55%), linear-gradient(180deg, #4c0519, #be123c 65%, #fed7aa)',
  },
  {
    id: 'xin_loi',
    name: 'Xin lỗi · Động viên',
    icon: 'healing',
    accent: '#38bdf8',
    description: 'Sau cơn mưa trời lại sáng.',
    defaultMessage: 'Mọi chuyện rồi sẽ ổn thôi. Mình vẫn luôn ở đây, bên cạnh bạn.',
    headline: 'Sau cơn mưa trời lại sáng',
    headlines: { love_letter: 'Cho mình xin lỗi nhé' },
    effects: ['rainbow_after_rain', 'paper_cranes', 'love_letter'],
    thumb: 'radial-gradient(circle at 50% 100%, transparent 0 34%, #f87171 35% 39%, #fbbf24 40% 44%, #4ade80 45% 49%, #60a5fa 50% 54%, #a78bfa 55% 59%, transparent 60%), linear-gradient(180deg, #475569, #bae6fd)',
  },
  {
    id: 'chuc_mung',
    name: 'Chúc mừng · Khai trương',
    icon: 'storefront',
    accent: '#fbbf24',
    description: 'Khai trương, thăng chức, mọi tin vui.',
    defaultMessage: 'Chúc mừng thành công mới! Chúc mọi việc hanh thông, phát đạt.',
    headline: 'Chúc mừng',
    headlines: { balloons: 'Hồng phát, đại cát' },
    effects: ['balloons', 'fireworks'],
    thumb: 'radial-gradient(circle at 35% 35%, #fde047 0 3%, #f97316 9%, transparent 24%), radial-gradient(ellipse 12% 16% at 68% 60%, #f43f5e 0 85%, transparent 100%), linear-gradient(180deg, #1c0a00, #7c2d12 65%, #fbbf24)',
  },
  {
    id: 'me_cha',
    name: 'Cha mẹ',
    icon: 'family_restroom',
    accent: '#fda4af',
    description: 'Lời yêu thương gửi đấng sinh thành.',
    defaultMessage: 'Con cảm ơn bố mẹ vì tất cả. Chúc bố mẹ luôn mạnh khoẻ và bình an.',
    headline: 'Gửi bố mẹ yêu thương',
    effects: ['rose_bloom', 'lanterns'],
    thumb: 'radial-gradient(circle at 50% 44%, #fecdd3 0 8%, #fb7185 18%, transparent 36%), radial-gradient(ellipse at 70% 30%, #fdba74 0 3%, transparent 10%), linear-gradient(180deg, #1f0a12, #7f1d1d 70%, #fdba74)',
  },
]

/**
 * Thiệp cũ (trước khi tách dịp/hiệu ứng): topicId là hiệu ứng, chưa có effectId.
 * topicId cũ → [dịp, hiệu ứng].
 */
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

const OCCASION_BY_ID = Object.fromEntries(OCCASIONS.map((occasion) => [occasion.id, occasion]))

export function getOccasionById(occasionId) {
  return OCCASION_BY_ID[occasionId] ?? null
}

/** "Tiêu đề lớn" mặc định cho cặp dịp + hiệu ứng. */
export function defaultHeadline(occasionId, effectId) {
  const occasion = getOccasionById(occasionId)
  return occasion?.headlines?.[effectId] ?? occasion?.headline ?? ''
}

/**
 * Card (hoặc { topicId, effectId, headline }) → { occasion, effectId, headline }.
 * Thiệp cũ: effectId = topicId cũ (birthday → birthday_particles), headline rỗng → hiển thị y như trước.
 */
export function resolveCardTheme(card) {
  // card có thể null (sheet chưa chọn thiệp) — default param không áp cho null.
  const { topicId, effectId, headline } = card || {}
  const legacy = LEGACY_TOPICS[topicId]
  const occasion = getOccasionById(topicId) ?? getOccasionById(legacy?.[0])
  return {
    occasion,
    effectId: effectId || legacy?.[1] || occasion?.effects[0] || 'birthday_particles',
    headline: String(headline ?? '').trim(),
  }
}

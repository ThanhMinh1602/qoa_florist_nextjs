import { defaultHeadline, getOccasionById, LEGACY_TOPICS, resolveCardTheme } from './occasions.js'

/**
 * Form tạo QR theo từng hiệu ứng (key = effectId, constants/effects.js).
 * Thêm hiệu ứng mới → khai báo fields tương ứng tại đây.
 */

/**
 * Chuẩn hoá list cụm từ từ:
 * - mảng string
 * - chuỗi dạng [cụm 1][cụm 2]
 * - chuỗi xuống dòng (fallback)
 */
export function normalizePhraseList(value, max = 10) {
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

/** Đếm số cặp [] trong chuỗi nhập */
export function countBracketPhrases(value) {
  const str = String(value ?? '')
  return [...str.matchAll(/\[[^\]]*\]/g)].length
}

/** Mảng cụm từ → chuỗi [a][b] để điền form */
export function phrasesToBracket(value) {
  const items = normalizePhraseList(value, 99)
  if (items.length === 0) return '[]'
  return items.map((item) => `[${item}]`).join('')
}

/** Card từ API → giá trị form theo hiệu ứng (kèm effectId để PATCH giữ đúng hiệu ứng). */
export function cardToFormValues(card) {
  if (!card) return getEmptyFormValues('birthday_particles', 'sinh_nhat')
  const { effectId, headline } = resolveCardTheme(card)
  if (effectId === 'galaxy_love') {
    const messages =
      Array.isArray(card.messages) && card.messages.length > 0
        ? card.messages
        : card.message
          ? [card.message]
          : []
    return {
      label: card.label || '',
      keywords: phrasesToBracket(card.keywords),
      messages: phrasesToBracket(messages),
      music: card.music || '',
      phone: card.phone || '',
      effectId,
    }
  }
  const values = {
    label: card.label || '',
    senderName: card.senderName || '',
    recipientName: card.recipientName || '',
    phone: card.phone || '',
    message: card.message || '',
    effectId,
  }
  if (TOPIC_QR_FORMS[effectId]?.scene) {
    values.messages = normalizePhraseList(card.messages, 10).join('\n')
    values.keywords = phrasesToBracket(card.keywords)
    values.music = card.music || ''
    values.headline = headline
  }
  return values
}

/**
 * Form chung cho thiệp 3D (GreetingStage). `extraFields` chèn trước ô nhạc.
 * scene: true → CardsContext gửi kèm messages/keywords/music.
 */
function sceneForm({ title, hint, message, senderLabel, extraFields = [] }) {
  return {
    title,
    hint,
    scene: true,
    defaults: {
      label: '',
      recipientName: '',
      senderName: '',
      phone: '',
      headline: '',
      message,
      messages: '',
      keywords: '[]',
      music: '',
    },
    fields: [
      {
        name: 'label',
        label: 'Tên gợi nhớ',
        required: true,
        placeholder: 'VD: Hoa hồng cho Mai — 20/10',
        help: 'Chỉ shop thấy — dùng để tìm QR trong danh sách.',
      },
      { name: 'recipientName', label: 'Người nhận', required: true, placeholder: 'VD: Mai Anh' },
      senderLabel
        ? {
            name: 'senderName',
            label: senderLabel,
            required: false,
            placeholder: 'VD: Minh',
            help: 'Để trống thì thiệp hiện “Anh”.',
          }
        : { name: 'senderName', label: 'Người gửi', required: false, placeholder: 'VD: Anh Minh' },
      {
        name: 'phone',
        label: 'SĐT (tuỳ chọn)',
        required: false,
        type: 'tel',
        placeholder: '0901 234 567',
        help: 'Không hiện trên thiệp — chỉ để tra cứu.',
      },
      {
        name: 'headline',
        label: 'Tiêu đề lớn',
        required: false,
        maxLength: 60,
        placeholder: 'VD: Chúc mừng năm mới',
        help: 'Dòng chữ lớn trên thiệp, gợi ý sẵn theo dịp. Để trống nếu không cần.',
      },
      {
        name: 'message',
        label: 'Lời chúc chính',
        required: true,
        type: 'textarea',
        placeholder: 'Lời chúc hiện từng chữ sau hiệu ứng...',
      },
      {
        name: 'messages',
        label: 'Lời nhắn thêm (tuỳ chọn)',
        required: false,
        type: 'textarea',
        placeholder: 'Mỗi dòng một câu, tối đa 10 dòng',
        help: 'Hiện lần lượt bên dưới lời chúc chính, mỗi câu ~3 giây.',
      },
      ...extraFields,
      {
        name: 'music',
        label: 'Nhạc nền',
        required: false,
        type: 'music',
        help: 'Nhạc phát khi người nhận chạm mở thiệp.',
      },
    ],
  }
}

export const TOPIC_QR_FORMS = {
  birthday_particles: {
    title: 'Thiệp sinh nhật',
    hint: 'Hiển thị animation particle chữ chúc mừng sinh nhật.',
    defaults: {
      label: '',
      senderName: '',
      recipientName: '',
      phone: '',
      message:
        'Chúc bạn một ngày sinh nhật thật rực rỡ, ngập tràn yêu thương và những điều tốt đẹp nhất!',
    },
    fields: [
      {
        name: 'label',
        label: 'Tên gợi nhớ',
        required: true,
        placeholder: 'VD: Sinh nhật Mai — 15/08',
        help: 'Chỉ shop thấy — dùng để tìm QR trong danh sách.',
      },
      {
        name: 'recipientName',
        label: 'Nhật Ny',
        required: true,
        placeholder: 'VD: Nhật Ny',
      },
      {
        name: 'senderName',
        label: 'Người gửi',
        required: false,
        placeholder: 'VD: Anh Minh',
      },
      {
        name: 'phone',
        label: 'SĐT (tuỳ chọn)',
        required: false,
        type: 'tel',
        placeholder: '0901 234 567',
        help: 'Không hiện trên thiệp — chỉ để tra cứu.',
      },
      {
        name: 'message',
        label: 'Lời chúc',
        required: true,
        type: 'textarea',
        placeholder: 'Nhập lời chúc sinh nhật...',
      },
    ],
  },
  galaxy_love: {
    title: 'Ngân hà yêu thương',
    hint: 'Galaxy 3D + trái tim particle. Keyword bay quanh ngân hà; lời nhắn hiện tuần tự sau khi tim nổ.',
    defaults: {
      label: '',
      keywords: '[]',
      messages: '[]',
      music: '',
      phone: '',
    },
    fields: [
      {
        name: 'label',
        label: 'Tên khách hàng',
        required: true,
        placeholder: 'VD: Chị Lan Anh',
        help: 'Chỉ shop thấy — dùng để tìm QR trong danh sách.',
      },
      {
        name: 'keywords',
        label: 'Keyword bay quanh ngân hà',
        required: true,
        type: 'phraseList',
        maxItems: 6,
        placeholder: '[I LOVE YOU][MY LOVE]',
        help: 'Mỗi cụm trong một cặp dấu [ ]. Enter hoặc bấm “Thêm cụm từ” để tạo cặp mới. Tối đa 6 cụm.',
      },
      {
        name: 'messages',
        label: 'Lời nhắn trong ngân hà',
        required: true,
        type: 'phraseList',
        maxItems: 10,
        placeholder: '[Cụm 1][Cụm 2]',
        help: 'Mỗi cụm trong một cặp dấu [ ]. Enter hoặc bấm “Thêm cụm từ” để tạo cặp mới. Tối đa 10 cụm — mỗi cụm giữ ~2 giây rồi chuyển tiếp. Cụm cuối giữ nguyên, không nổ.',
      },
      {
        name: 'music',
        label: 'Nhạc nền',
        required: false,
        type: 'music',
        help: 'Chọn một bài — nghe thử trước khi lưu. Nhạc sẽ phát cùng lúc mở thiệp ngân hà.',
      },
      {
        name: 'phone',
        label: 'SĐT khách (tuỳ chọn)',
        required: false,
        type: 'tel',
        placeholder: '0901 234 567',
      },
    ],
  },
}

TOPIC_QR_FORMS.rose_bloom = sceneForm({
  title: 'Hoa hồng nở',
  hint: 'Nụ hồng 3D nở dần, sương lấp lánh; tên người nhận kết từ hạt sáng rồi hiện lời chúc.',
  message: 'Gửi em một đoá hồng — mong mỗi ngày của em đều nở rộ như thế này.',
})
TOPIC_QR_FORMS.petal_rain = sceneForm({
  title: 'Mưa cánh hoa',
  hint: 'Hàng nghìn cánh hoa bay; chạm mở thiệp → xoáy thành trái tim, rồi thành tên người nhận.',
  message: 'Cảm ơn vì đã luôn ở đây. Chúc bạn một ngày dịu dàng như cánh hoa.',
})
TOPIC_QR_FORMS.starry_sky = sceneForm({
  title: 'Bầu trời sao',
  hint: 'Các vì sao nối thành chòm sao mang tên người nhận; keyword thành những ngôi sao có tên.',
  message: 'Giữa hàng tỉ vì sao, mình vẫn tìm thấy bạn.',
  extraFields: [
    {
      name: 'keywords',
      label: 'Tên các ngôi sao (tuỳ chọn)',
      required: false,
      type: 'phraseList',
      maxItems: 6,
      placeholder: '[Kỷ niệm đầu][Đà Lạt 2024]',
      help: 'Mỗi cụm trong một cặp [ ] thành một ngôi sao nhỏ có tên. Tối đa 6.',
    },
  ],
})
TOPIC_QR_FORMS.fireworks = sceneForm({
  title: 'Pháo hoa',
  hint: 'Pháo hoa bung nở trên trời đêm, rồi hiện lời chúc.',
  message: 'Chúc mừng! Mong mọi điều rực rỡ nhất đến với bạn.',
})
TOPIC_QR_FORMS.lanterns = sceneForm({
  title: 'Đèn lồng ước nguyện',
  hint: 'Đèn lồng bay lên mang theo lời ước, rồi hiện lời chúc.',
  message: 'Gửi lên trời một điều ước: mong bạn luôn bình an và hạnh phúc.',
  extraFields: [
    {
      name: 'keywords',
      label: 'Điều ước trên đèn lồng (tuỳ chọn)',
      required: false,
      type: 'phraseList',
      maxItems: 6,
      placeholder: '[Bình an][Hạnh phúc]',
      help: 'Mỗi cụm trong một cặp [ ] được viết lên một chiếc đèn. Tối đa 6.',
    },
  ],
})
TOPIC_QR_FORMS.giftbox = sceneForm({
  title: 'Hộp quà bất ngờ',
  hint: 'Hộp quà 3D mở nắp, bung điều bất ngờ, rồi hiện lời chúc.',
  message: 'Một món quà nhỏ cho một người rất đặc biệt.',
})
TOPIC_QR_FORMS.cake = sceneForm({
  title: 'Bánh kem thổi nến',
  hint: 'Bánh kem 3D với nến lung linh, thổi nến rồi hiện lời chúc.',
  message: 'Chúc mừng sinh nhật! Thổi nến và ước một điều thật lớn nhé.',
})

TOPIC_QR_FORMS.balloons = sceneForm({
  title: 'Bóng bay',
  hint: 'Chùm bóng bay nhiều màu bay lên kéo theo tên người nhận, rồi hiện lời chúc.',
  message: 'Gửi bạn cả một bầu trời niềm vui!',
})
TOPIC_QR_FORMS.graduation_caps = sceneForm({
  title: 'Tung mũ tốt nghiệp',
  hint: 'Mũ cử nhân tung lên trời giữa kim tuyến, rồi hiện lời chúc.',
  message: 'Chúc mừng tốt nghiệp! Chặng đường mới đang chờ bạn.',
})
TOPIC_QR_FORMS.diploma_scroll = sceneForm({
  title: 'Cuộn bằng tốt nghiệp',
  hint: 'Cuộn bằng mở ra, tên người nhận hiện bằng nét mực vàng, rồi hiện lời chúc.',
  message: 'Tấm bằng này là thành quả của biết bao nỗ lực. Tự hào về bạn!',
})
TOPIC_QR_FORMS.chalkboard = sceneForm({
  title: 'Bảng phấn',
  hint: 'Lời tri ân được viết dần bằng phấn trên bảng xanh.',
  message: 'Kính chúc thầy cô luôn mạnh khoẻ, hạnh phúc và mãi giữ lửa với nghề.',
})
TOPIC_QR_FORMS.paper_cranes = sceneForm({
  title: 'Hạc giấy',
  hint: 'Đàn hạc giấy bay lên thành tên người nhận, rồi hiện lời chúc.',
  message: 'Gấp tặng bạn những cánh hạc — mỗi cánh một lời chúc bình an.',
})
TOPIC_QR_FORMS.tet_blossoms = sceneForm({
  title: 'Mai đào ngày Tết',
  hint: 'Mai, đào nở rộ cùng câu chúc xuân, rồi hiện lời chúc.',
  message: 'Chúc bạn và gia đình một năm mới an khang thịnh vượng, vạn sự như ý.',
})
TOPIC_QR_FORMS.mid_autumn = sceneForm({
  title: 'Trăng rằm',
  hint: 'Trăng tròn, đèn ông sao và mây bay, rồi hiện lời chúc.',
  message: 'Chúc một mùa trăng tròn đầy, gia đình sum vầy.',
})
TOPIC_QR_FORMS.christmas_snow = sceneForm({
  title: 'Tuyết Giáng sinh',
  hint: 'Tuyết rơi quanh cây thông, ngôi sao trên đỉnh sáng lên, rồi hiện lời chúc.',
  message: 'Chúc bạn một mùa Giáng sinh an lành và ấm áp.',
})
TOPIC_QR_FORMS.wedding_rings = sceneForm({
  title: 'Nhẫn cưới',
  hint: 'Đôi nhẫn xoay rồi lồng vào nhau giữa ánh sáng, rồi hiện lời chúc.',
  message: 'Chúc hai bạn trăm năm hạnh phúc.',
})
TOPIC_QR_FORMS.rainbow_after_rain = sceneForm({
  title: 'Cầu vồng sau mưa',
  hint: 'Mưa ngớt, mây tan, cầu vồng hiện ra, rồi hiện lời nhắn.',
  message: 'Mọi chuyện rồi sẽ ổn thôi. Mình vẫn luôn ở đây.',
})


// Hiệu ứng tình yêu (dịp tinh_yeu; vài hiệu ứng dùng cả cho ky_niem / cuoi / cam_on / xin_loi)
const PAIR_SENDER = 'Tên người gửi (hiện cùng tên người nhận)'
TOPIC_QR_FORMS.beating_heart = sceneForm({
  title: 'Trái tim đập',
  hint: 'Trái tim thuỷ tinh đập, mỗi nhịp toả vòng sáng; đường điện tim viết thành tên người nhận.',
  message: 'Mỗi nhịp tim của anh đều gọi tên em.',
})
TOPIC_QR_FORMS.particle_morph = sceneForm({
  title: 'Hạt biến hình',
  hint: 'Hàng vạn hạt sáng biến hình: ngân hà → trái tim → tên người nhận → tiêu đề lớn (mặc định “Anh yêu em”).',
  message: 'Dù vũ trụ có đổi thay, trái tim này vẫn chỉ hướng về em.',
})
TOPIC_QR_FORMS.love_letter = sceneForm({
  title: 'Thư tình',
  hint: 'Phong bì niêm sáp mở ra, lá thư trải ra và tự viết tên người nhận cùng dòng đầu lời chúc.',
  message: 'Có những điều anh chưa từng nói thành lời — nên anh viết vào đây cho em.',
})
TOPIC_QR_FORMS.red_string = sceneForm({
  title: 'Sợi chỉ đỏ',
  hint: 'Hai đốm sáng mang tên người nhận và người gửi trôi xa nhau, sợi chỉ đỏ kéo lại và thắt nơ.',
  message: 'Có một sợi chỉ đỏ vô hình nối hai ta — dù xa đến đâu cũng sẽ tìm về nhau.',
  senderLabel: PAIR_SENDER,
})
TOPIC_QR_FORMS.neon_heart = sceneForm({
  title: 'Trái tim neon',
  hint: 'Biển neon trái tim chập chờn bật sáng trên phố đêm, tên người nhận rực lên.',
  message: 'Giữa cả thành phố sáng đèn, em vẫn là ánh sáng rực rỡ nhất.',
})
TOPIC_QR_FORMS.love_lock = sceneForm({
  title: 'Ổ khoá tình yêu',
  hint: 'Ổ khoá khắc tên hai người khoá lên cầu, chìa khoá ném xuống sông.',
  message: 'Khoá lại ở đây, để mình mãi là của nhau.',
  senderLabel: PAIR_SENDER,
})
TOPIC_QR_FORMS.sakura_heart = sceneForm({
  title: 'Trái tim anh đào',
  hint: 'Cánh anh đào bay trong gió xuân rồi kết thành trái tim mềm mại.',
  message: 'Gặp em như gặp mùa xuân — dịu dàng và rực rỡ.',
})
TOPIC_QR_FORMS.love_code = sceneForm({
  title: 'Mã tình yêu',
  hint: 'Màn hình code chạy từng dòng, biên dịch xong thì trái tim và tên người nhận hiện ra.',
  message: 'while (true) { love(you) } — vòng lặp duy nhất anh không muốn thoát.',
})
TOPIC_QR_FORMS.butterfly_heart = sceneForm({
  title: 'Bướm tình yêu',
  hint: 'Đàn bướm phát sáng bay lượn rồi đậu lại thành trái tim.',
  message: 'Mỗi lần nghĩ về em, lòng anh lại như có ngàn cánh bướm.',
})
TOPIC_QR_FORMS.heart_tunnel = sceneForm({
  title: 'Đường hầm trái tim',
  hint: 'Bay xuyên đường hầm những vòng tim ánh sáng, cuối đường là tên người nhận.',
  message: 'Mọi con đường anh đi rồi cũng dẫn về em.',
})
TOPIC_QR_FORMS.infinity_ribbon = sceneForm({
  title: 'Dải lụa vô cực',
  hint: 'Dải lụa ánh sáng uốn thành dấu vô cực, tên người nhận và người gửi ở hai vòng.',
  message: 'Mãi mãi là bao lâu? Là từ hôm nay, cùng em.',
  senderLabel: PAIR_SENDER,
})

/** effectId (hoặc topicId cũ, vd 'birthday') → form. topicId mới là dịp → null: dùng getCardQrForm(card). */
export function getTopicQrForm(effectId) {
  return TOPIC_QR_FORMS[effectId] || TOPIC_QR_FORMS[LEGACY_TOPICS[effectId]?.[1]] || null
}

/** Card { topicId, effectId } → form của hiệu ứng (đúng cả thiệp cũ lẫn mới). */
export function getCardQrForm(card) {
  return getTopicQrForm(resolveCardTheme(card).effectId)
}

/** Giá trị mặc định: lời chúc + tiêu đề lớn lấy theo dịp (nếu có). */
export function getEmptyFormValues(effectId, occasionId) {
  const config = getTopicQrForm(effectId)
  if (!config) {
    return { label: '', senderName: '', recipientName: '', phone: '', message: '' }
  }
  const values = { ...config.defaults }
  const occasion = getOccasionById(occasionId)
  if (occasion && 'message' in values) values.message = occasion.defaultMessage
  if ('headline' in values) values.headline = defaultHeadline(occasionId, effectId)
  return values
}

/**
 * Đổi dịp/hiệu ứng: giữ những gì người dùng đã gõ (khác mặc định cũ), còn lại lấy mặc định mới.
 * prev/next: { occasionId, effectId }.
 */
export function carryFormValues(values, prev, next) {
  const oldDefaults = getEmptyFormValues(prev.effectId, prev.occasionId)
  const result = getEmptyFormValues(next.effectId, next.occasionId)
  for (const key of Object.keys(result)) {
    const value = values?.[key]
    if (typeof value === 'string' && value.trim() && value.trim() !== '[]' && value !== oldDefaults[key]) {
      result[key] = value
    }
  }
  return result
}

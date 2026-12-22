/**
 * Form tạo QR theo từng chủ đề anim.
 * Thêm topic mới → khai báo fields tương ứng tại đây.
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

/** Card từ API → giá trị form theo chủ đề */
export function cardToFormValues(card) {
  if (!card) return getEmptyFormValues('birthday')
  if (card.topicId === 'galaxy_love') {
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
    }
  }
  const values = {
    label: card.label || '',
    senderName: card.senderName || '',
    recipientName: card.recipientName || '',
    phone: card.phone || '',
    message: card.message || '',
  }
  if (TOPIC_QR_FORMS[card.topicId]?.scene) {
    values.messages = normalizePhraseList(card.messages, 10).join('\n')
    values.keywords = phrasesToBracket(card.keywords)
    values.music = card.music || ''
  }
  return values
}

/**
 * Form chung cho thiệp 3D (GreetingStage). `extraFields` chèn trước ô nhạc.
 * scene: true → CardsContext gửi kèm messages/keywords/music.
 */
function sceneForm({ title, hint, message, extraFields = [] }) {
  return {
    title,
    hint,
    scene: true,
    defaults: {
      label: '',
      recipientName: '',
      senderName: '',
      phone: '',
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
      { name: 'senderName', label: 'Người gửi', required: false, placeholder: 'VD: Anh Minh' },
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
  birthday: {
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

export function getTopicQrForm(topicId) {
  return TOPIC_QR_FORMS[topicId] || null
}

export function getEmptyFormValues(topicId) {
  const config = getTopicQrForm(topicId)
  if (!config) {
    return { label: '', senderName: '', recipientName: '', phone: '', message: '' }
  }
  return { ...config.defaults }
}

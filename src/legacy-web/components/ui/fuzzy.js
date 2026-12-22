/** Bỏ dấu tiếng Việt + chữ thường: "Sổ Đơn" → "so don" */
export function normalizeVi(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

const WORD_BREAK = /[\s\-/#.(_]/

/**
 * Điểm khớp 1 từ khoá với 1 chuỗi đã normalize; null = không khớp.
 * Chỉ khớp ở ĐẦU TỪ — bỏ dấu xong "hong" (hồng) nằm giữa "thong" (thông) là khớp sai.
 * Ngoại lệ: từ khoá có chữ số (mã đơn, SĐT) được khớp giữa chuỗi.
 */
function tokenScore(token, text) {
  if (!token) return 0
  if (text.startsWith(token)) return 100
  let index = text.indexOf(token)
  while (index > 0 && !WORD_BREAK.test(text[index - 1])) index = text.indexOf(token, index + 1)
  if (index > 0) return 80
  if (/\d/.test(token) && text.includes(token)) return 50
  // Viết tắt: mỗi ký tự là đầu từ hoặc nối liền ký tự trước — "sdt" → "so don thang", "sodo" → "so don"
  let score = 0
  let last = -2
  for (const char of token) {
    let found = -1
    if (last >= 0 && text[last + 1] === char) found = last + 1
    else {
      for (let i = last + 1; i < text.length; i += 1) {
        if (text[i] === char && (i === 0 || WORD_BREAK.test(text[i - 1]))) {
          found = i
          break
        }
      }
    }
    if (found < 0) return null
    score += found === last + 1 ? 3 : 2
    last = found
  }
  return Math.min(45, score * 2)
}

/**
 * Điểm khớp query với 1 hoặc nhiều chuỗi (label, keywords…). Mọi từ trong query phải khớp → không thì null.
 * fuzzyScore('so don', 'Sổ đơn tháng') > fuzzyScore('so don', 'Đơn đã xoá')
 */
export function fuzzyScore(query, texts) {
  const tokens = normalizeVi(query).split(/\s+/).filter(Boolean)
  if (!tokens.length) return 0
  const haystacks = (Array.isArray(texts) ? texts : [texts]).map(normalizeVi).filter(Boolean)
  if (!haystacks.length) return null
  let total = 0
  for (const token of tokens) {
    let best = null
    haystacks.forEach((text, index) => {
      const score = tokenScore(token, text)
      // chuỗi đầu (label) nặng hơn keywords
      if (score !== null) best = Math.max(best ?? -1, index === 0 ? score : score * 0.8)
    })
    if (best === null) return null
    total += best
  }
  // ưu tiên nhãn ngắn khi điểm bằng nhau
  return total - haystacks[0].length * 0.05
}

/** Lọc + xếp hạng: rankFuzzy('don', items, (item) => [item.label, ...(item.keywords || [])]) */
export function rankFuzzy(query, items, getTexts) {
  if (!normalizeVi(query)) return items
  return items
    .map((item, index) => ({ item, index, score: fuzzyScore(query, getTexts(item)) }))
    .filter((entry) => entry.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item)
}

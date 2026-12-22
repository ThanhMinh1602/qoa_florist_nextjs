// Ánh xạ mã trạng thái Viettel Post -> trạng thái giao hàng của đơn QOA. Pure, không import server.

const MAP = {
  101: ['VTP hủy lấy hàng', null, true],
  102: ['Lấy hàng thất bại', 'booked'],
  103: ['Điều phối bưu cục lấy hàng', 'booked'],
  // Doc VTP đánh dấu 104 là cuối, nhưng thực tế vẫn tiếp tục lấy hàng -> không coi là final.
  104: ['Điều phối bưu tá lấy hàng', 'booked'],
  107: ['Đối tác hủy đơn', null, true],
  200: ['Lấy hàng thành công', 'shipping'],
  201: ['VTP hủy vận đơn', null, true],
  202: ['Sửa phiếu gửi', 'shipping'],
  300: ['Khai thác đi', 'shipping'],
  400: ['Khai thác đến', 'shipping'],
  500: ['Giao bưu tá đi phát', 'shipping'],
  501: ['Phát thành công', 'delivered', true],
  503: ['Tiêu hủy', null, true],
  504: ['Chuyển hoàn thành công', 'returned', true],
  505: ['Yêu cầu chuyển hoàn', 'returned'],
  506: ['Phát thất bại', 'delivery_failed'],
  507: ['Khách đến bưu cục nhận', 'delivery_failed'],
  508: ['Phát tiếp', 'shipping'],
  509: ['Chuyển tiếp bưu cục', 'shipping'],
  515: ['Duyệt hoàn', 'returned'],
  550: ['Phát tiếp', 'shipping'],
}

export const VTP_STATUS_NAMES = Object.fromEntries(Object.entries(MAP).map(([code, v]) => [code, v[0]]))

export const REASON_LABELS = {
  20: 'Sai màu', 21: 'Sai kích thước', 22: 'Sai kiểu dáng', 23: 'Chất lượng kém', 24: 'Không cho xem hàng',
  25: 'Sai số lượng', 26: 'Sai tiền thu hộ', 27: 'Sai SĐT', 30: 'Không có nhu cầu', 31: 'Không đặt đơn',
  32: 'Sai địa chỉ', 35: 'Người nhận hẹn phát lại', 36: 'Không liên lạc được', 37: 'Bưu tá hẹn phát lại',
  38: 'Khách đến bưu cục nhận', 43: 'Người gửi yêu cầu hoàn', 46: 'Hẹn lại nhiều lần', 47: 'Không liên lạc được nhiều lần',
}

/** @returns {{shippingStatus: string|null, final: boolean, label: string, needsAttention: boolean}} */
export function mapVtpStatus(code) {
  const entry = MAP[Number(code)]
  if (!entry) return { shippingStatus: null, final: false, label: `Mã ${code}`, needsAttention: false }
  const [label, shippingStatus, final = false] = entry
  return { shippingStatus, final, label, needsAttention: shippingStatus === null }
}

// Chỉ dùng để chặn lùi trạng thái; delivery_failed -> shipping (phát tiếp) được xử lý riêng.
const RANK = { pending: 0, booking: 0, booked: 1, shipping: 2, redelivery: 2, delivery_failed: 3, returned: 4, delivered: 5 }

/** Có nên chuyển từ `current` sang `next` không (forward-only, delivered/returned bị khóa). */
export function canAdvance(current, next) {
  if (!next || current === next) return false
  if (current === 'cancelled') return false
  if (current === 'delivered') return false
  if (current === 'returned') return false // 504/505/515 cùng ra returned; không đi lại
  if (current === 'delivery_failed' && next === 'shipping') return true
  return (RANK[next] ?? 0) > (RANK[current] ?? 0)
}

/** Chuẩn hóa tên VN: bỏ dấu, thường, gọn khoảng trắng. */
export function normalizeName(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim()
}

const NAME_TO_CODE = new Map()
for (const [code, name] of Object.entries(VTP_STATUS_NAMES)) {
  const key = normalizeName(name)
  if (!NAME_TO_CODE.has(key)) NAME_TO_CODE.set(key, Number(code)) // «Phát tiếp» -> 508
}

// Tên trạng thái trong file «Quản lý vận đơn → Xuất Excel» (khác tên của webhook).
const EXPORT_NAME_RULES = [
  [/^giao thanh cong|^phat thanh cong/, 501],
  [/^da tra|chuyen hoan thanh cong|da hoan/, 504],
  [/dang chuyen hoan|cho duyet hoan|duyet hoan|yeu cau chuyen hoan/, 505],
  [/giao (khong thanh cong|that bai)|phat that bai/, 506],
  [/den buu cuc nhan/, 507],
  [/dang (giao|phat)/, 500],
  [/dang van chuyen|khai thac/, 300],
  [/lay (hang )?thanh cong|da lay hang/, 200],
  [/lay (hang )?(khong thanh cong|that bai)/, 102],
  [/huy/, 201],
  [/cho lay|da tiep nhan|dang lay/, 103],
]

export function codeFromStatusName(name) {
  const key = normalizeName(name)
  if (!key) return null
  const exact = NAME_TO_CODE.get(key)
  if (exact != null) return exact
  return EXPORT_NAME_RULES.find(([re]) => re.test(key))?.[1] ?? null
}

/** "dd/MM/yyyy HH:mm:ss" (giờ VN) -> Date, hoặc null. */
export function parseVtpDate(value) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(value || '').trim())
  if (!m) return null
  const [, d, mo, y, h = 0, mi = 0, s = 0] = m.map((x, i) => (i === 0 ? x : Number(x) || 0))
  return new Date(Date.UTC(y, mo - 1, d, h - 7, mi, s))
}

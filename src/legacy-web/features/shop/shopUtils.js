import { formatMoney } from '../../utils/money.js'
import { normalizeSearchText } from '../../utils/searchText.js'

/** Chữ display của khu shop: Fraunces (token public Atelier hoa). */
export const SHOP_DISPLAY = 'font-editorial'

/** Còn hàng nếu không có màu nào, hoặc còn ít nhất một màu inStock !== false. */
export function isProductInStock(product) {
  const colors = Array.isArray(product?.colors) ? product.colors : []
  if (!colors.length) return true
  return colors.some((color) => color.inStock !== false)
}

export function priceLabel(value) {
  return Number(value) > 0 ? formatMoney(value) : 'Liên hệ'
}

/** Bản rút gọn để lưu localStorage (yêu thích / đã xem). */
export function slimProduct(product) {
  return {
    id: product.id,
    name: product.name || '',
    code: product.code || '',
    price: Number(product.price) || 0,
    listPrice: Number(product.listPrice) || 0,
    mainImage: product.mainImage || product.images?.[0]?.url || '',
    colors: Array.isArray(product.colors)
      ? product.colors.map((color) => ({ id: color.id, inStock: color.inStock !== false }))
      : [],
  }
}

export function clampQuantity(value) {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n)) return 1
  return Math.min(99, Math.max(1, n))
}

/** Gợi ý danh mục theo dịp tặng thiệp — khớp từ khoá (bỏ dấu) với tên danh mục thật, không có thì trả []. */
const OCCASION_KEYWORDS = {
  sinh_nhat: ['sinh nhat', 'birthday'],
  tinh_yeu: ['hong', 'tinh yeu', 'valentine', 'love'],
  ky_niem: ['ky niem', 'tinh yeu', 'hong'],
  cuoi: ['cuoi', 'cuoi hoi', 'cam tay', 'wedding'],
  tot_nghiep: ['tot nghiep', 'huong duong', 'graduation'],
  nha_giao: ['20/11', 'nha giao', 'thay co', 'huong duong'],
  phu_nu: ['8/3', '20/10', 'phu nu', 'hong'],
  tet: ['tet', 'xuan', 'mai', 'dao'],
  trung_thu: ['trung thu'],
  giang_sinh: ['giang sinh', 'noel', 'christmas'],
  cam_on: ['cam on', 'thank'],
  xin_loi: ['xin loi', 'dong vien', 'an ui'],
  chuc_mung: ['chuc mung', 'khai truong', 'lang hoa'],
  me_cha: ['cha me', 'bo me', 'gia dinh', 'ngay cua me', 'ngay cua cha'],
}

export function suggestCategoriesForOccasion(occasionId, categories = []) {
  const keywords = OCCASION_KEYWORDS[occasionId]
  if (!keywords || !Array.isArray(categories)) return []
  return categories
    .filter((category) => {
      // Từ khoá ≤3 ký tự (vd "tet") chỉ khớp nguyên từ, tránh bắt nhầm "tetra".
      const words = normalizeSearchText(category.name).split(/[^a-z0-9/]+/).filter(Boolean)
      const text = words.join(' ')
      return keywords.some((keyword) =>
        keyword.length <= 3 ? words.includes(keyword) : text.includes(keyword),
      )
    })
    .slice(0, 5)
}

/** Tin nhắn đầy đủ (hiện + copy). */
export function buildOrderMessage({ product, color, quantity = 1, url = '', withCard = false, shopName = 'QOA Florist' }) {
  const qty = clampQuantity(quantity)
  const unit = Number(product?.price) || 0
  const colorLabel = color ? [color.name, color.hex].filter(Boolean).join(' ').trim() : ''
  const lines = [
    `Xin chào ${shopName},`,
    'Mình muốn đặt bó hoa:',
    `- Tên: ${product?.name || 'bó hoa'}`,
    product?.code ? `- Mã: ${product.code}` : null,
    colorLabel ? `- Màu: ${colorLabel}` : null,
    `- Số lượng: ${qty}`,
    unit > 0 ? `- Giá: ${formatMoney(unit)}${qty > 1 ? ` (tạm tính ${formatMoney(unit * qty)})` : ''}` : null,
    withCard ? '- Kèm thiệp QR 3D: có (shop sẽ nhắn để chốt mẫu thiệp và lời chúc)' : null,
    url ? `- Link: ${url}` : null,
    '',
    'Ghi chú thêm: ',
  ]
  return lines.filter((line) => line !== null).join('\n')
}

const SHORT_MAX = 270

/** Tin ngắn 1 dòng cho ?text= (Messenger/Zalo hay cắt) — luôn giữ link ở cuối, rút gọn tên nếu dài. */
export function buildOrderMessageShort({ product, color, quantity = 1, url = '', withCard = false, shopName = 'QOA Florist' }) {
  const qty = clampQuantity(quantity)
  const build = (name) =>
    [
      `Xin chào ${shopName}, mình muốn đặt ${qty} x ${name}`,
      product?.code ? `(mã ${product.code})` : null,
      color?.name ? `màu ${color.name}` : null,
      Number(product?.price) > 0 ? `- ${formatMoney(product.price)}` : null,
      withCard ? '+ thiệp QR 3D' : null,
      url || null,
    ]
      .filter(Boolean)
      .join(' ')
  let name = product?.name || 'bó hoa'
  let message = build(name)
  while (message.length > SHORT_MAX && name.length > 12) {
    name = `${name.slice(0, Math.max(10, name.length - 8)).trim()}…`
    message = build(name)
  }
  return message
}

/** Thêm id vào đầu danh sách, bỏ trùng, giới hạn độ dài. */
export function pushRecent(list, item, max = 12) {
  return [item, ...list.filter((entry) => entry.id !== item.id)].slice(0, max)
}

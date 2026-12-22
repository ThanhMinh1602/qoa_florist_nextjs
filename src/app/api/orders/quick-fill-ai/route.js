import { verifyTokenCurrent } from '../../../../legacy-api/services/authService.js'
import { Product } from '../../../../legacy-api/models/Product.js'
import { Category } from '../../../../legacy-api/models/Category.js'
import { Accessory } from '../../../../legacy-api/models/Accessory.js'
import { connectDB } from '../../../../lib/db/mongoose.js'
import { resolveAiCatalog, serializeAiOrderTemplate } from '../../../../lib/quick-order-ai.js'

export const runtime = 'nodejs'

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const noStoreHeaders = { 'Cache-Control': 'no-store' }
const importPrompt = `Bạn là trợ lý xử lý đơn hàng. Trích xuất chính xác thông tin từ văn bản thô. Chỉ trả JSON theo schema: orders là mảng, mỗi đơn hàng là một object riêng; không thêm lời giải thích. Hệ thống sẽ chuyển JSON sang ĐÚNG mẫu sau, với một dòng trống giữa các đơn:
Tên: [Tên khách hàng]
Số điện thoại: [Số điện thoại]
Địa chỉ: [Địa chỉ]
Ngày cần: [Ngày/Tháng]
Ngày ship: [Ngày/Tháng]
Đơn vị vận chuyển: [Tên ĐVVC]
Sản phẩm: [Tên SP] - SL: [Số lượng] - Giá: [Đơn giá số nguyên] - Màu: [Màu sắc]
Ghi chú SP: [Ghi chú riêng của sản phẩm]
Yêu cầu thêm: [Tên yêu cầu] - Giá: [Giá số nguyên]
Ghi chú: [Ghi chú giao hàng]
Cọc: [Tiền cọc số nguyên]

QUY TẮC BẮT BUỘC:
1. Mỗi đơn trong đầu vào là một phần tử orders khác nhau. Không trộn khách, sản phẩm hay ghi chú giữa các đơn.
2. Tiền k/nghìn/ngàn đổi thành số nguyên đồng: 99k = 99000, 30 nghìn = 30000. Không giữ đơn vị trong trường giá. Giá nằm trong tên như “Hộp 99k” vẫn là giá 99000, nhưng 20/10 trên tag là chữ, không phải ngày giao hay giá. Không gán các cột tiền thiếu nhãn vào Cọc, COD hay ship.
3. Viết hoa chữ cái đầu tên người và địa chỉ, giữ đúng số điện thoại kể cả số 0 đầu. Bỏ từ giao tiếp thừa như “ạ”, “nhé”, “dchi:”, “sdt:”, “đã cọc” khỏi các trường văn bản; vẫn trích tiền cọc nếu có.
4. Mỗi sản phẩm là một object products riêng để hệ thống in thêm cặp dòng Sản phẩm và Ghi chú SP tương ứng. sourceName phải có nguyên văn trong đầu vào, name là tên trong Catalog nếu khớp; quantity mặc định 1; unitPrice là ĐƠN GIÁ; color là màu sắc thuần; note là ghi chú riêng cho sản phẩm. Màu không rõ thì để trống. Phân biệt “1 thỏ xanh; 1 thỏ hồng” (note về biến thể) với màu chung. “gói giấy đỏ, kèm nơ trắng” là note, không phải color. <br> trong ô bảng là dấu ngắt dòng cùng một ô. Không đưa note sản phẩm sang orderNote.
5. Đọc TOÀN BỘ Catalog sản phẩm, danh mục và phụ kiện trước khi chọn. Đối chiếu mã, tên không dấu, đảo thứ tự từ, viết tắt, lỗi gõ, đồng nghĩa Việt/Anh và cách ghi giá. “box 99”, “hộp 99”, “hộp 99k” là ví dụ, áp dụng cho mọi mặt hàng. Chọn id và đúng tên Catalog nếu cùng sản phẩm hoặc tương đương rõ ràng. Không bịa id, tên hay mục Catalog. Nếu không tìm thấy sản phẩm trong Catalog, giữ sourceName để hệ thống báo lỗi cho người dùng. Danh mục chỉ giúp so sánh, không tạo danh mục mới. Nếu nguồn không có giá và khớp Catalog sản phẩm, có thể bỏ unitPrice để dùng giá Catalog; không bịa giá.
6. Mỗi phụ kiện/yêu cầu thêm là một object addOns với sourceName nguyên văn. Khớp Catalog phụ kiện tương tự sản phẩm. Nếu miễn phí hoặc không ghi giá, để amount = 0 (hoặc đưa yêu cầu miễn phí thật sự vào note của sản phẩm tương ứng). Nếu có giá, amount là số nguyên. Nếu tên có giá hoặc ô bảng kế bên chứa giá, lấy giá đó.
7. Trường thiếu trong văn bản gốc để trống/không khai báo trong JSON. Hệ thống vẫn in nhãn trống trong mẫu. Không mặc định Viettel Post, không đoán ngày ship, tiền cọc, ghi chú hay phương thức vận chuyển. Nếu ngày chỉ có ngày/tháng, dùng năm hiện tại được cung cấp. Nếu có năm, giữ năm đó. “hôm nay/ngày mai” tính theo ngày hiện tại tại Việt Nam.
8. Với bảng Markdown/Excel, mỗi dấu | là ranh giới một ô kể cả ô rỗng. Bỏ dòng căn lề chỉ gồm gạch. Nếu có tiêu đề, dựa vào tiêu đề. Với bảng đơn cũ không có tiêu đề, thứ tự thường là STT, Ngày đặt, Ngày cần, Thời gian ship, Tên KH, SĐT, Địa chỉ, Sản phẩm, Số lượng, Màu hoặc ghi chú SP, Tổng giá sản phẩm, tiếp đến phụ kiện và giá. Không chuyển Ngày đặt thành Ngày cần. Nếu tổng giá sản phẩm rõ ràng và có số lượng, chỉ chia khi phép tính chắc chắn.
9. Chỉ trích dữ kiện thật có trong đầu vào. Ghi chú chung cho giao nhận vào orderNote. Không thêm lời chào hay giải thích.`

const optionalString = { type: 'string' }
const optionalAmount = { type: 'integer' }
const orderSchema = {
  type: 'object',
  properties: {
    customerName: optionalString, customerPhone: optionalString, deliveryAddress: optionalString,
    deliveryDate: optionalString, shipDate: optionalString, shippingProvider: optionalString,
    products: { type: 'array', items: { type: 'object', properties: {
      sourceName: optionalString, name: optionalString, catalogProductId: optionalString, quantity: optionalAmount, unitPrice: optionalAmount,
      color: optionalString, note: optionalString,
    }, required: ['sourceName', 'name'] } },
    addOns: { type: 'array', items: { type: 'object', properties: {
      sourceName: optionalString, name: optionalString, catalogAccessoryId: optionalString, amount: optionalAmount,
    }, required: ['sourceName', 'name'] } },
    orderNote: optionalString, deposit: optionalAmount,
  },
  required: ['products', 'addOns'],
}
const responseSchema = {
  type: 'object',
  properties: { orders: { type: 'array', items: orderSchema } },
  required: ['orders'],
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: noStoreHeaders })
}

export async function POST(request) {
  const authorization = request.headers.get('authorization') || ''
  if (!authorization.startsWith('Bearer ')) return json({ message: 'Vui lòng đăng nhập.' }, 401)
  try {
    await connectDB()
    await verifyTokenCurrent(authorization.slice(7))
  } catch {
    return json({ message: 'Phiên đăng nhập đã hết hạn.' }, 401)
  }

  if (!process.env.GEMINI_API_KEY) {
    return json({ message: 'Chưa cấu hình GEMINI_API_KEY trên server.' }, 503)
  }

  let body
  try {
    body = await request.json()
  } catch {
    return json({ message: 'Nội dung gửi lên không hợp lệ.' }, 400)
  }
  const input = typeof body?.input === 'string' ? body.input.trim() : ''
  if (!input || input.length > 6000) {
    return json({ message: 'Vui lòng nhập thông tin đơn hàng (tối đa 6.000 ký tự).' }, 400)
  }

  let catalog
  try {
    await connectDB()
    const [products, categories, accessories] = await Promise.all([
      Product.find({ active: true, deletedAt: null }).select('id code name sellPrice costPrice categoryIds materials description -_id').sort({ name: 1 }).lean(),
      Category.find({ active: true }).select('id name -_id').sort({ name: 1 }).lean(),
      Accessory.find({ active: true }).select('id name price -_id').sort({ name: 1 }).lean(),
    ])
    catalog = { products, categories, accessories }
  } catch (error) {
    console.error('Cannot load quick-fill catalog', error)
    return json({ message: 'Không thể tải catalog để đối chiếu đơn hàng. Vui lòng thử lại.' }, 503)
  }
  const todayInVietnam = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date())

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
    const response = await fetch(`${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': process.env.GEMINI_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: `${importPrompt}\n\nNgày hiện tại tại Việt Nam: ${todayInVietnam}. Năm mặc định: ${todayInVietnam.slice(-4)}.` }],
        },
        contents: [
          { role: 'user', parts: [{ text: `Danh mục: ${JSON.stringify(catalog.categories)}\nCatalog sản phẩm (categoryIds tham chiếu danh mục): ${JSON.stringify(catalog.products.map(({ id, code, name, sellPrice, categoryIds, materials, description }) => ({ id, code, name, sellPrice, categoryIds, materials, description })))}\nCatalog phụ kiện: ${JSON.stringify(catalog.accessories)}\n\nThông tin đơn hàng:\n${input}` }] },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 5000,
          responseFormat: {
            text: {
              mimeType: 'APPLICATION_JSON',
              schema: responseSchema,
            },
          },
        },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    })

    if (!response.ok) {
      if (response.status === 429) return json({ message: 'Google AI Studio đang giới hạn lượt gọi. Vui lòng thử lại sau.' }, 429)
      if (response.status === 401 || response.status === 403) return json({ message: 'GEMINI_API_KEY không hợp lệ hoặc chưa có quyền sử dụng model.' }, 502)
      if (response.status === 404) return json({ message: 'Model Gemini chưa khả dụng. Vui lòng kiểm tra GEMINI_MODEL.' }, 502)
      if (response.status === 400) {
        const providerError = await response.json().catch(() => ({}))
        console.error('Gemini rejected quick-fill request', providerError?.error?.message || 'HTTP 400')
        return json({ message: 'Google AI Studio từ chối cấu hình yêu cầu (400). Vui lòng kiểm tra log server.' }, 502)
      }
      return json({ message: 'Không thể phân tích đơn hàng lúc này. Vui lòng thử lại.' }, 502)
    }

    const payload = await response.json()
    const parts = payload?.candidates?.[0]?.content?.parts
    const raw = Array.isArray(parts) ? parts.map((part) => part.text || '').join('') : ''
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      return json({ message: 'AI trả về dữ liệu không đúng định dạng. Vui lòng thử lại.' }, 502)
    }
    const orders = Array.isArray(parsed?.orders) ? parsed.orders : []
    if (!orders.length) return json({ message: 'AI chưa tìm thấy đơn hàng hợp lệ trong nội dung.' }, 422)
    const resolvedOrders = orders.map((order) => resolveAiCatalog(order, input, catalog))
    const errors = resolvedOrders.flatMap((resolved, index) => resolved.errors.map((error) => `Đơn ${index + 1}: ${error}`))
    if (errors.length) {
      return json({ message: 'Có sản phẩm, thiệp hoặc phụ kiện chưa khớp danh mục. Hãy kiểm tra tên trong Catalog.', details: errors }, 422)
    }
    const text = resolvedOrders.map((resolved) => serializeAiOrderTemplate(resolved.order, todayInVietnam.slice(-4), input)).join('\n\n')
    if (typeof text !== 'string' || !text.trim() || text.length > 10000) {
      return json({ message: 'AI chưa trả về nội dung đơn hàng hợp lệ. Vui lòng thử lại.' }, 502)
    }
    return json({
      text,
      matchedProducts: [...new Map(resolvedOrders.flatMap((item) => item.matchedProducts).map((product) => [product.id, product])).values()].map(({ id, name, code, sellPrice, costPrice }) => ({ id, name, code, sellPrice, costPrice })),
      matchedAccessories: [...new Map(resolvedOrders.flatMap((item) => item.matchedAccessories).map((accessory) => [accessory.id, accessory])).values()].map(({ id, name, price }) => ({ id, name, price })),
      customProducts: resolvedOrders.flatMap((item) => item.customProducts),
      customAccessories: resolvedOrders.flatMap((item) => item.customAccessories),
    })
  } catch (error) {
    if (error?.name === 'TimeoutError') return json({ message: 'Gemini phản hồi quá lâu. Vui lòng thử lại.' }, 504)
    return json({ message: 'Không thể kết nối đến Google AI Studio. Vui lòng thử lại.' }, 502)
  }
}

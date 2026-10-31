import { verifyToken } from '../../../../legacy-api/services/authService.js'

export const runtime = 'nodejs'

const ENDPOINT = 'https://api.viettelpost.vn/api/setting/getOrderDetailForWeb'

export async function POST(request) {
  const authorization = request.headers.get('authorization') || ''
  try {
    if (!authorization.startsWith('Bearer ')) throw new Error('Missing admin token')
    verifyToken(authorization.slice(7))
  } catch {
    return Response.json({ success: false, message: 'Cần đăng nhập quản trị QOA.' }, { status: 401 })
  }

  let input
  try {
    input = await request.json()
  } catch {
    return Response.json({ success: false, message: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 })
  }
  const orderNumber = String(input?.orderNumber || '').trim()
  const token = String(input?.token || '').trim()
  const xToken = String(input?.xToken || '').trim()
  const deviceId = String(input?.deviceId || '').trim()
  if (!/^\d{8,30}$/.test(orderNumber) || !token || !xToken || !/^[\w-]{1,100}$/.test(deviceId)) {
    return Response.json({ success: false, message: 'Thiếu hoặc sai mã vận đơn, token, x-token hoặc deviceid.' }, { status: 400 })
  }
  if (token.length > 4096 || xToken.length > 4096) {
    return Response.json({ success: false, message: 'Token quá dài.' }, { status: 400 })
  }

  try {
    const url = new URL(ENDPOINT)
    url.searchParams.set('OrderNumber', orderNumber)
    const upstream = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
      headers: {
        Accept: 'application/json, text/plain, */*',
        Origin: 'https://viettelpost.vn',
        Referer: 'https://viettelpost.vn/',
        deviceid: deviceId,
        token,
        'x-token': xToken,
      },
    })
    const raw = await upstream.text()
    let data
    try {
      data = JSON.parse(raw)
    } catch {
      data = null
    }
    const contentType = upstream.headers.get('content-type') || 'không rõ'
    const success = upstream.ok && data != null
    return Response.json({
      success,
      httpStatus: upstream.status,
      contentType,
      edgeRequestId: upstream.headers.get('cf-ray') || null,
      data,
      message: data ? undefined : upstream.status === 403
        ? 'HTTP 403 với phản hồi không phải JSON. Không thể xác định từ phản hồi này token sai hay request bị chặn trước API; x-token dùng lại cũng có thể đã hết hiệu lực.'
        : 'ViettelPost không trả JSON.',
    }, { status: success ? 200 : 502, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return Response.json({
      success: false,
      message: error?.name === 'TimeoutError' ? 'ViettelPost không phản hồi trong 15 giây.' : 'Không kết nối được tới ViettelPost.',
    }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}

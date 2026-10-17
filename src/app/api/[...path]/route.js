import { connectDB } from '../../../lib/db/mongoose'
import { legacyApiHandler } from '../../../lib/legacy-api-app'

export const runtime = 'nodejs'

async function handle(request) {
  const url = new URL(request.url)
  if (url.pathname === '/api/health') {
    return Response.json({ success: true, message: 'QOA Florist API is running' })
  }

  try {
    const bytes = request.method === 'GET' || request.method === 'HEAD'
      ? null
      : Buffer.from(await request.arrayBuffer())
    const requestHeaders = Object.fromEntries(request.headers)
    const declaredLength = Number(requestHeaders['content-length'])
    if (bytes && requestHeaders['content-length'] !== undefined && declaredLength !== bytes.length) {
      console.warn(`${request.method} ${url.pathname}: incomplete request body (${bytes.length}/${requestHeaders['content-length']} bytes)`)
      return Response.json(
        { success: false, message: 'Dữ liệu gửi lên không đầy đủ. Vui lòng thử lại.' },
        { status: 400 },
      )
    }
    delete requestHeaders['transfer-encoding']
    if (bytes) requestHeaders['content-length'] = String(bytes.length)
    else delete requestHeaders['content-length']
    await connectDB()
    const event = {
      httpMethod: request.method,
      path: url.pathname,
      headers: requestHeaders,
      queryStringParameters: Object.fromEntries(url.searchParams),
      body: bytes?.toString('base64') ?? null,
      isBase64Encoded: Boolean(bytes),
      requestContext: {},
    }
    const result = await legacyApiHandler(event, {})
    const headers = new Headers(result.headers || {})
    for (const [name, values] of Object.entries(result.multiValueHeaders || {})) {
      headers.delete(name)
      for (const value of values) headers.append(name, value)
    }
    headers.delete('transfer-encoding')
    const status = result.statusCode || 500
    const noBody = status === 204 || status === 205 || status === 304
    if (noBody) headers.delete('content-length')
    const body = noBody || result.body == null
      ? null
      : result.isBase64Encoded
        ? Buffer.from(result.body, 'base64')
        : result.body
    return new Response(body, { status, headers })
  } catch (error) {
    console.error(`${request.method} ${url.pathname}`, error)
    return Response.json(
      { success: false, message: 'Dịch vụ tạm thời không khả dụng.' },
      { status: 503 },
    )
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as OPTIONS }

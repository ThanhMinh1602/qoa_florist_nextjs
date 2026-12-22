const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '/api'

/**
 * Khách gửi yêu cầu thiệp QR — POST công khai, KHÔNG gắn token:
 * backend ép source 'custom' và bỏ qua mọi trường tiền.
 */
export async function submitCardRequest(body) {
  const response = await fetch(`${API_BASE}/custom-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    body: JSON.stringify({ ...body, source: 'custom', withQr: false }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.message || 'Yêu cầu thất bại.')
  return payload
}

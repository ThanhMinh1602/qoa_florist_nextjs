'use client'

import { useState } from 'react'
import { getAuthToken } from '../../../legacy-web/utils/authStorage'

export default function ViettelPostWebTestPage() {
  const [orderNumber, setOrderNumber] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [token, setToken] = useState('')
  const [xToken, setXToken] = useState('')
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState(null)

  async function testRequest(event) {
    event.preventDefault()
    setPending(true)
    setResult(null)
    try {
      const adminToken = getAuthToken()
      if (!adminToken) throw new Error('Hãy đăng nhập quản trị QOA trước.')
      const response = await fetch('/api/viettel-post/web-order-test', {
        method: 'POST',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, deviceId, token, xToken }),
      })
      setResult(await response.json())
    } catch (error) {
      setResult({ success: false, message: error.message || 'Không thể gửi request.' })
    } finally {
      setPending(false)
    }
  }

  return <main className="mx-auto max-w-3xl px-4 py-10">
    <a href="/admin" className="text-sm underline">← Quay về quản trị</a>
    <h1 className="mt-5 text-3xl font-semibold">Test request web ViettelPost</h1>
    <p className="mt-3 text-on-surface-variant">Gọi đúng endpoint <code>GET /api/setting/getOrderDetailForWeb</code> trên <code>api.viettelpost.vn</code> qua máy chủ QOA. Trang này chỉ đọc chi tiết vận đơn.</p>
    <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-on-surface-variant">
      <li>Trên tab <code>viettelpost.vn</code> đã đăng nhập, mở DevTools (F12) → Network → Fetch/XHR; bật Preserve log.</li>
      <li>Mở chi tiết vận đơn trên ViettelPost, lọc <code>getOrderDetailForWeb</code>, chọn request vừa phát sinh.</li>
      <li>Trong Headers → Request Headers, lấy <code>deviceid</code>, <code>token</code> và <code>x-token</code>. Tab Initiator cho biết đoạn JavaScript nào tạo request.</li>
    </ol>
    <p className="mt-3 text-sm text-on-surface-variant"><code>x-token</code> là proof ký riêng cho request và có thể hết hạn hoặc bị từ chối khi dùng lại. Website QOA không thể tự đọc phiên đăng nhập hoặc bộ nhớ của tab ViettelPost.</p>

    <form onSubmit={testRequest} className="mt-7 space-y-4 rounded-2xl bg-surface-container-low p-5">
      <label className="block">Mã vận đơn
        <input required inputMode="numeric" value={orderNumber} onChange={e => setOrderNumber(e.target.value)} className="mt-1 w-full rounded-xl border border-outline-variant bg-white px-3 py-2" placeholder="OrderNumber" />
      </label>
      <label className="block">deviceid
        <input required autoComplete="off" value={deviceId} onChange={e => setDeviceId(e.target.value)} className="mt-1 w-full rounded-xl border border-outline-variant bg-white px-3 py-2" />
      </label>
      <label className="block">token
        <input required type="password" autoComplete="off" spellCheck="false" value={token} onChange={e => setToken(e.target.value)} className="mt-1 w-full rounded-xl border border-outline-variant bg-white px-3 py-2" />
      </label>
      <label className="block">x-token
        <input required type="password" autoComplete="off" spellCheck="false" value={xToken} onChange={e => setXToken(e.target.value)} className="mt-1 w-full rounded-xl border border-outline-variant bg-white px-3 py-2" />
      </label>
      <p className="text-xs text-on-surface-variant">Trang không lưu các giá trị này vào localStorage hay cơ sở dữ liệu. Đừng chụp hoặc chia sẻ token trong Network.</p>
      <button disabled={pending} className="rounded-xl bg-primary px-5 py-3 font-medium text-on-primary disabled:opacity-50">{pending ? 'Đang gọi…' : 'Test request'}</button>
    </form>

    {result && <section aria-live="polite" className="mt-6 rounded-2xl border border-outline-variant p-5">
      <h2 className="font-semibold">{result.success ? 'Thành công' : 'Chưa thành công'}{result.httpStatus ? ` · ViettelPost HTTP ${result.httpStatus}` : ''}</h2>
      {result.message && <p className="mt-2">{result.message}</p>}
      {result.contentType && <p className="mt-2 text-sm">Content-Type: {result.contentType}</p>}
      {result.edgeRequestId && <p className="mt-2 text-xs">Cloudflare Ray ID: {result.edgeRequestId}</p>}
      {result.data != null && <pre className="mt-4 max-h-[600px] overflow-auto whitespace-pre-wrap break-all rounded-xl bg-white p-4 text-xs">{JSON.stringify(result.data, null, 2)}</pre>}
    </section>}
  </main>
}

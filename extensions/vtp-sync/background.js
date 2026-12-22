// Gom dòng từ trang VTP, gửi lên QOA theo lô. Chỉ gửi tới URL QOA đã cấu hình.
const pending = new Map()
let timer = null

async function getConfig() {
  const { baseUrl = '', extensionKey = '' } = await chrome.storage.local.get(['baseUrl', 'extensionKey'])
  return { baseUrl: baseUrl.replace(/\/+$/, ''), extensionKey }
}

async function setStatus(patch) {
  const { status = {} } = await chrome.storage.local.get('status')
  const next = { ...status, ...patch, at: new Date().toISOString() }
  await chrome.storage.local.set({ status: next })
  chrome.action.setBadgeText({ text: patch.error ? '!' : patch.applied ? String(patch.applied) : '' })
  chrome.action.setBadgeBackgroundColor({ color: patch.error ? '#ba1a1a' : '#4a3020' })
}

async function flush() {
  timer = null
  const rows = [...pending.values()]
  pending.clear()
  if (!rows.length) return
  const { baseUrl, extensionKey } = await getConfig()
  if (!baseUrl || !extensionKey) {
    await setStatus({ error: 'Chưa cấu hình URL QOA và khoá extension (mở Cài đặt).' })
    return
  }
  try {
    const res = await fetch(`${baseUrl}/api/viettel-post/import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-qoa-extension-key': extensionKey },
      body: JSON.stringify({ rows, apply: true }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || !body.success) throw new Error(body.message || `HTTP ${res.status}`)
    const d = body.data || {}
    await setStatus({ error: '', received: d.received, matched: d.matched, applied: d.applied, duplicates: d.duplicates, codMismatch: d.codMismatch })
  } catch (error) {
    await setStatus({ error: `Gửi lên QOA lỗi: ${error.message}` })
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'vtp-rows' || !sender.url?.startsWith('https://viettelpost.vn/')) return
  for (const row of message.rows) pending.set(`${row.orderNumber}:${row.statusCode}`, row)
  if (!timer) timer = setTimeout(flush, 1500) // gom các trang tải liền nhau
})

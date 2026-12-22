// Content script (world ISOLATED): nhận dòng từ page-hook.js, chuyển cho background.
window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return
  const data = event.data
  if (!data || data.source !== 'qoa-vtp-sync' || !Array.isArray(data.rows)) return
  const rows = data.rows
    .filter((r) => /^[A-Za-z0-9]{6,30}$/.test(r.orderNumber) && Number.isFinite(r.statusCode))
    .slice(0, 500)
  if (rows.length) chrome.runtime.sendMessage({ type: 'vtp-rows', rows }).catch(() => {})
})

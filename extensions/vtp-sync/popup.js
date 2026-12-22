const box = document.getElementById('status')
chrome.storage.local.get(['status', 'baseUrl']).then(({ status, baseUrl }) => {
  if (!baseUrl) {
    box.textContent = 'Chưa cấu hình URL QOA.'
    return
  }
  if (!status) return
  const time = new Date(status.at).toLocaleString('vi-VN')
  box.innerHTML = ''
  const lines = status.error
    ? [`⚠ ${status.error}`, time]
    : [
        `Lần gần nhất: ${time}`,
        `Nhận ${status.received ?? 0} vận đơn · khớp ${status.matched ?? 0} đơn`,
        `Cập nhật ${status.applied ?? 0} · bỏ qua trùng ${status.duplicates ?? 0}`,
        status.codMismatch ? `Lệch COD: ${status.codMismatch} đơn (xem thông báo trên QOA)` : '',
      ]
  for (const line of lines.filter(Boolean)) {
    const p = document.createElement('p')
    p.textContent = line
    if (status.error) p.className = 'error'
    box.appendChild(p)
  }
})
document.getElementById('settings').addEventListener('click', () => chrome.runtime.openOptionsPage())

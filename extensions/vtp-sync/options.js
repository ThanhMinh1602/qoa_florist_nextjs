const $ = (id) => document.getElementById(id)

chrome.storage.local.get(['baseUrl', 'extensionKey']).then(({ baseUrl = '', extensionKey = '' }) => {
  $('baseUrl').value = baseUrl
  $('extensionKey').value = extensionKey
})

$('form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const baseUrl = $('baseUrl').value.trim().replace(/\/+$/, '')
  const extensionKey = $('extensionKey').value.trim()
  let origin
  try {
    origin = new URL(baseUrl).origin
  } catch {
    $('msg').textContent = 'URL không hợp lệ.'
    return
  }
  // Chỉ xin quyền gửi tới đúng domain QOA này.
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] })
  if (!granted) {
    $('msg').textContent = 'Cần cho phép extension gửi dữ liệu tới domain QOA.'
    return
  }
  await chrome.storage.local.set({ baseUrl: origin, extensionKey })
  $('msg').textContent = `Đã lưu. Dữ liệu sẽ gửi tới ${origin}.`
})

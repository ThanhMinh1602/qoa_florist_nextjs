import { apiRequest } from './client'

export function fetchVtpEventsApi(orderId) {
  return apiRequest(`/viettel-post/orders/${encodeURIComponent(orderId)}/events`)
}

/** rows: dòng chuẩn hóa từ file Xuất Excel của VTP; apply=false chỉ xem trước. */
export function importVtpRowsApi(rows, apply = false) {
  return apiRequest('/viettel-post/import', { method: 'POST', body: JSON.stringify({ rows, apply }) })
}

export const fetchVtpSettingsApi = () => apiRequest('/viettel-post/settings')
export const saveVtpSettingsApi = (settings) => apiRequest('/viettel-post/settings', { method: 'PUT', body: JSON.stringify(settings) })

export const fetchVtpInventoryApi = () => apiRequest('/viettel-post/inventory')

const post = (path, body) => apiRequest(`/viettel-post/orders/${path}`, { method: 'POST', body: JSON.stringify(body) })
/** body: { orderIds, mode:'confirm'|'draft', senderId?, validateOnly? } */
export const createVtpOrdersApi = (body) => post('create', body)
export const confirmVtpOrdersApi = (orderIds) => post('confirm', { orderIds })
export const cancelVtpOrdersApi = (orderIds, note) => post('cancel', { orderIds, note })
export const printVtpOrdersApi = (orderIds) => post('print', { orderIds })

/** In tem: mở link in VTP ở tab mới. Trả { printed, skipped }. */
export async function openVtpLabels(orderIds) {
  const win = window.open('', '_blank') // mở sẵn để tránh bị chặn popup sau await
  try {
    const { data } = await printVtpOrdersApi(orderIds)
    if (win) win.location.href = data.url
    else window.location.href = data.url
    return data
  } catch (err) {
    win?.close()
    throw err
  }
}

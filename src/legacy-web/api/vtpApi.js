import { apiRequest } from './client'

export function fetchVtpEventsApi(orderId) {
  return apiRequest(`/viettel-post/orders/${encodeURIComponent(orderId)}/events`)
}

/** rows: dòng chuẩn hóa từ file Xuất Excel của VTP; apply=false chỉ xem trước. */
export function importVtpRowsApi(rows, apply = false) {
  return apiRequest('/viettel-post/import', { method: 'POST', body: JSON.stringify({ rows, apply }) })
}

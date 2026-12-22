import { apiRequest } from './client'

export function fetchVtpEventsApi(orderId) {
  return apiRequest(`/viettel-post/orders/${encodeURIComponent(orderId)}/events`)
}

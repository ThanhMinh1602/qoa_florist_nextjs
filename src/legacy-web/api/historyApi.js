import { apiRequest } from './client'

/** Nhật ký thay đổi của đơn, mới nhất trước. */
export function fetchOrderHistoryApi(orderId, { limit = 200 } = {}) {
  return apiRequest(`/custom-requests/${orderId}/history?limit=${limit}`)
}

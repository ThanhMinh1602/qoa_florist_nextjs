import { apiRequest } from './client'

/** Lịch sử biến động tồn kho của 1 sản phẩm, mới nhất trước. */
export function fetchStockMovementsApi(productId, { page = 1, limit = 100 } = {}) {
  return apiRequest(`/products/${productId}/stock-movements?page=${page}&limit=${limit}`)
}

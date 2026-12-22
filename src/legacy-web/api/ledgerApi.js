import { apiRequest } from './client'

export function fetchLedgerApi(month, basis = 'orderDate') {
  return apiRequest(`/ledger?month=${encodeURIComponent(month)}&basis=${basis}`)
}

export function fetchLedgerMonthsApi(basis = 'orderDate') {
  return apiRequest(`/ledger/months?basis=${basis}`)
}

/** Sửa nhanh 1 đơn (ship thực tế, mã vận đơn, check cuối tháng). Lỗi 409 mang `duplicates`. */
export function patchLedgerOrderApi(id, patch) {
  return apiRequest(`/custom-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

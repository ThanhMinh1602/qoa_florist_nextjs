import { apiRequest } from './client'
import { getAuthToken } from '../utils/authStorage'

export function fetchCashbookApi(params = {}) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, value)
    }
  })
  const suffix = query.toString() ? `?${query}` : ''
  return apiRequest(`/cashbook${suffix}`)
}

export function createCashEntryApi(data) {
  return apiRequest('/cashbook', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateCashEntryApi(id, data) {
  return apiRequest(`/cashbook/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export function deleteCashEntryApi(id) {
  return apiRequest(`/cashbook/${id}`, { method: 'DELETE' })
}

export function fetchCashCategoriesApi() {
  return apiRequest('/cashbook/categories')
}

/** Tải sổ quỹ tháng (YYYY-MM) dạng .xlsx. */
export async function downloadCashbookExcelApi(month) {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '/api'
  const response = await fetch(`${base}/cashbook/export?month=${encodeURIComponent(month)}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}`, 'ngrok-skip-browser-warning': 'true' },
    cache: 'no-store',
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.message || 'Không xuất được sổ quỹ.')
  }
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = `so-quy-${month}.xlsx`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

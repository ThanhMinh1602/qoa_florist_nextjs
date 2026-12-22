import { apiRequest } from './client'

/** params: { q, page, limit, sort: 'recent' | 'spend' | 'orders' } */
export function fetchCustomersApi(params = {}) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') search.set(key, String(value))
  })
  const suffix = search.toString() ? `?${search}` : ''
  return apiRequest(`/customers${suffix}`)
}

export function fetchCustomerByPhoneApi(phone) {
  return apiRequest(`/customers/${encodeURIComponent(phone)}`)
}

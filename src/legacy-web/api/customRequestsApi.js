import { apiRequest } from './client'

export function submitCustomRequestApi(data) {
  return apiRequest('/custom-requests', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function checkTrackingDuplicatesApi(code, { excludeId = '' } = {}) {
  const search = new URLSearchParams()
  search.set('code', String(code || '').trim())
  if (excludeId) search.set('excludeId', String(excludeId))
  return apiRequest(`/custom-requests/tracking-duplicates?${search.toString()}`)
}

export function importCustomRequestsBulkApi(payload) {
  return apiRequest('/custom-requests/bulk', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** set: { status?, shippingStatus?, paymentStatus?, monthEndChecked? }; extra: { confirmNegativeStock?, confirmColorFallback? } */
export function bulkUpdateCustomRequestsApi(ids, set, extra = {}) {
  return apiRequest('/custom-requests/bulk-update', {
    method: 'POST',
    body: JSON.stringify({ ids, set, ...extra }),
  })
}

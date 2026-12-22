import { apiRequest as request } from './client'

export function fetchNotificationsApi(limit = 20) {
  return request(`/notifications?limit=${limit}`)
}

export function fetchUnreadCountApi() {
  return request('/notifications/unread-count')
}

export function markNotificationReadApi(id) {
  return request(`/notifications/${id}/read`, { method: 'PATCH' })
}

export function markAllNotificationsReadApi() {
  return request('/notifications/read-all', { method: 'PATCH' })
}

export function fetchCustomRequestsApi(params = {}) {
  const queryParams = typeof params === 'string' ? { status: params } : { ...params }
  const search = new URLSearchParams()

  // Luôn gửi page/limit để phân trang server-side
  const page = Math.max(1, Number(queryParams.page) || 1)
  const limit = Math.max(1, Number(queryParams.limit) || 25)
  search.set('page', String(page))
  search.set('limit', String(limit))

  Object.entries(queryParams).forEach(([key, value]) => {
    if (key === 'page' || key === 'limit') return
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value))
    }
  })

  return request(`/custom-requests?${search.toString()}`)
}

export function fetchCustomRequestByIdApi(id) {
  return request(`/custom-requests/${id}`)
}

export function updateCustomRequestStatusApi(id, status) {
  return request(`/custom-requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function updateCustomRequestApi(id, data) {
  return request(`/custom-requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export function recordOrderPaymentApi(id, data) {
  return request(`/custom-requests/${id}/payments`, {
    method: 'POST',
    body: JSON.stringify({ ...data, idempotencyKey: crypto.randomUUID() }),
  })
}

export function deleteCustomRequestApi(id) {
  return request(`/custom-requests/${id}`, {
    method: 'DELETE',
  })
}

export function bulkDeleteCustomRequestsApi(ids) {
  return request('/custom-requests/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export function fetchDeletedOrdersApi(params = {}) {
  const search = new URLSearchParams()
  const page = Math.max(1, Number(params.page) || 1)
  const limit = Math.max(1, Number(params.limit) || 25)
  search.set('page', String(page))
  search.set('limit', String(limit))
  if (params.q?.trim()) search.set('q', params.q.trim())
  return request(`/custom-requests/trash?${search.toString()}`)
}

export function restoreDeletedOrdersApi(ids, extra = {}) {
  return request('/custom-requests/trash/restore', {
    method: 'POST',
    body: JSON.stringify({ ids, ...extra }),
  })
}

export function purgeDeletedOrdersApi(ids) {
  return request('/custom-requests/trash/purge', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export function emptyOrderTrashApi() {
  return request('/custom-requests/trash/empty', {
    method: 'POST',
    body: JSON.stringify({}),
  })
}


/** Dọn thông báo đã đọc cũ hơn 30 ngày. */
export function clearReadNotificationsApi() {
  return request('/notifications/read', { method: 'DELETE' })
}

import { apiRequest } from './client'

export const fetchAccessoriesApi = (activeOnly = false) =>
  apiRequest(`/accessories${activeOnly ? '?active=true' : ''}`)

export const createAccessoryApi = (data) =>
  apiRequest('/accessories', { method: 'POST', body: JSON.stringify(data) })

export const updateAccessoryApi = (id, data) =>
  apiRequest(`/accessories/${id}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteAccessoryApi = (id) =>
  apiRequest(`/accessories/${id}`, { method: 'DELETE' })

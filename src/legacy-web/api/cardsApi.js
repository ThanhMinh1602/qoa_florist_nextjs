import { apiRequest } from './client'

async function request(path, options = {}) {
  return apiRequest(path, options)
}

export function fetchCards(filters = {}) {
  const params = new URLSearchParams()

  Object.entries(filters).forEach(([key, value]) => {
    if (value?.toString().trim()) {
      params.set(key, value.toString().trim())
    }
  })

  const query = params.toString()
  return request(`/cards${query ? `?${query}` : ''}`)
}

export function fetchCardById(id) {
  return request(`/cards/${id}`)
}

export function createCardApi(cardData) {
  return request('/cards', {
    method: 'POST',
    body: JSON.stringify(cardData),
  })
}

export function updateCardApi(id, cardData) {
  return request(`/cards/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(cardData),
  })
}

export function deleteCardApi(id) {
  return request(`/cards/${id}`, {
    method: 'DELETE',
  })
}

export function bulkDeleteCardsApi(ids) {
  return request('/cards/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

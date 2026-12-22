import { getAuthToken, getAuthUsername, notifyAuthExpired, saveAuthSession } from '../utils/authStorage'

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '/api'

function getAuthHeaders() {
  const token = getAuthToken()
  if (!token) return {}

  return {
    Authorization: `Bearer ${token}`,
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      ...getAuthHeaders(),
      ...options.headers,
    },
    ...options,
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    const error = new Error(payload.message || 'Yêu cầu thất bại.')
    error.status = response.status
    if (response.status === 401) notifyAuthExpired(path)
    throw error
  }

  return payload
}

export function loginApi(username, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function fetchMeApi() {
  return request('/auth/me')
}

export async function changePasswordApi({ currentPassword, newPassword, confirmPassword }) {
  const result = await request('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
  })
  // Token cũ bị thu hồi sau khi đổi mật khẩu → giữ phiên bằng token mới.
  if (result?.data?.token) saveAuthSession(result.data.token, getAuthUsername())
  return result
}


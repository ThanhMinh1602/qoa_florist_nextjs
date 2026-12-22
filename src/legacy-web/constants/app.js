export function getPublicBaseUrl() {
  if (process.env.NEXT_PUBLIC_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_PUBLIC_BASE_URL.replace(/\/$/, '')
  }

  if (typeof window !== 'undefined') {
    return window.location.origin
  }

  return ''
}

/**
 * true khi chưa cấu hình NEXT_PUBLIC_PUBLIC_BASE_URL và origin hiện tại là localhost / mạng LAN / bản preview
 * — QR sinh ra sẽ trỏ về địa chỉ khách không mở được.
 */
export function isPublicBaseUrlUnreachable() {
  if (process.env.NEXT_PUBLIC_PUBLIC_BASE_URL) return false
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  return (
    host === 'localhost'
    || host === '[::1]'
    || /^127\./.test(host)
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || host.endsWith('.local')
    || (host.endsWith('.vercel.app') && host.includes('-git-'))
  )
}

export function buildGreetingUrl(uuid) {
  return `${getPublicBaseUrl()}/q/${uuid}`
}

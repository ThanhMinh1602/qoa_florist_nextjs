export function getPublicBaseUrl() {
  if (process.env.NEXT_PUBLIC_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_PUBLIC_BASE_URL.replace(/\/$/, '')
  }

  if (typeof window !== 'undefined') {
    return window.location.origin
  }

  return 'http://192.168.1.6:5173'
}

export function buildGreetingUrl(uuid) {
  return `${getPublicBaseUrl()}/q/${uuid}`
}


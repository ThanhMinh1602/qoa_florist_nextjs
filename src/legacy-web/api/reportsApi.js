import { apiRequest } from './client'

/** from/to: 'YYYY-MM' (bỏ trống = 6 tháng gần nhất). */
export function fetchReportApi({ from, to } = {}) {
  const search = new URLSearchParams()
  if (from) search.set('from', from)
  if (to) search.set('to', to)
  const suffix = search.toString() ? `?${search}` : ''
  return apiRequest(`/reports${suffix}`)
}

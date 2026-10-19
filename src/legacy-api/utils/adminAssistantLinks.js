export function orderHref(intent) {
  const params = new URLSearchParams()
  if (intent.productionStatus) params.set('status', intent.productionStatus)
  if (intent.status) params.set('shippingStatus', intent.status)
  if (intent.payment) params.set('paymentStatus', intent.payment)
  if (intent.period) {
    params.set('from', intent.period.from)
    params.set('to', intent.period.to)
    if (intent.dateField === 'orderDate') params.set('dateField', 'orderDate')
  }
  return `/admin/manage${params.size ? `?${params}` : ''}`
}

export function cashHref(intent, period) {
  const params = new URLSearchParams()
  const from = period.from
  params.set('month', String(Number(from.slice(5, 7))))
  params.set('year', from.slice(0, 4))
  if (intent.debt) params.set('type', 'expense')
  else if (intent.type !== 'all') params.set('type', intent.type)
  if (intent.debt) params.set('debt', 'true')
  if (period.from !== `${from.slice(0, 7)}-01` || period.to !== new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0)).toISOString().slice(0, 10)) {
    params.set('from', period.from)
    params.set('to', period.to)
  }
  return `/admin/cashbook?${params}`
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').trim())
}

export function buildDateRangeFilter(dateField, from, to) {
  const field = ['shipDate', 'orderDate', 'createdAt', 'date'].includes(dateField) ? dateField : 'shipDate'
  const fromIso = isIsoDate(from) ? from : ''
  const toIso = isIsoDate(to) ? to : ''
  if (!fromIso && !toIso) return null

  const range = {}
  if (fromIso) range.$gte = new Date(`${fromIso}T00:00:00+07:00`)
  if (toIso) range.$lte = new Date(`${toIso}T23:59:59.999+07:00`)
  if (field !== 'shipDate') return { [field]: range }

  const deliveryRange = {}
  if (fromIso) deliveryRange.$gte = fromIso
  if (toIso) deliveryRange.$lte = toIso
  return {
    $or: [
      { shipDate: range },
      {
        $and: [
          { $or: [{ shipDate: null }, { shipDate: { $exists: false } }] },
          { deliveryDate: deliveryRange },
        ],
      },
    ],
  }
}

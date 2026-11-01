export function trackingDuplicateMessage(duplicates = [], code = '') {
  const label = String(code || '').trim()
  const lines = (duplicates || []).slice(0, 5).map((item) => {
    const invoice = item.invoiceCode || item.id || '—'
    const name = item.customerName || 'Không tên'
    return `• ${invoice} — ${name}`
  })
  const more =
    duplicates.length > 5 ? `\n… và ${duplicates.length - 5} đơn khác` : ''
  return [
    label
      ? `Mã vận đơn “${label}” đã dùng ở đơn khác:`
      : 'Mã vận đơn này đã dùng ở đơn khác:',
    ...lines,
    more,
    '',
    'Bạn vẫn muốn tiếp tục lên đơn với mã này?',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
}

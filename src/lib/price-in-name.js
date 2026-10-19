import { nameKey } from './name-key.js'

/** Chỉ suy ra giá khi tên có đơn vị tiền rõ ràng; số mẫu hoặc ngày không phải giá. */
export function priceFromName(value) {
  const source = nameKey(value)
  const matches = [...source.matchAll(/(?:^|[^a-z0-9])(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|d|vnd|dong)(?=$|[^a-z0-9])/gu)]
  if (matches.length !== 1) return null
  const [, rawAmount, unit] = matches[0]
  let amount
  if (unit === 'k' || unit === 'nghin' || unit === 'ngan' || unit === 'tr' || unit === 'trieu') {
    const number = /^\d{1,3}(?:[.,]\d{3})+$/u.test(rawAmount)
      ? Number(rawAmount.replace(/[.,]/gu, ''))
      : Number(rawAmount.replace(',', '.'))
    amount = number * (unit === 'tr' || unit === 'trieu' ? 1000000 : 1000)
  } else {
    amount = Number(rawAmount.replace(/[.,]/gu, ''))
  }
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
}

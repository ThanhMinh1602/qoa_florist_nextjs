export function normalizeDisplayName(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ')
}

export function nameKey(value) {
  return normalizeDisplayName(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'D')
    .toLocaleLowerCase('vi-VN')
}

export function findDuplicateName(items, value, excludeId) {
  const key = nameKey(value)
  if (!key) return null
  return items.find((item) => item.id !== excludeId && nameKey(item.name) === key) || null
}

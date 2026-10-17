export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi-VN')
    .trim()
}

export function matchesSearch(query, ...values) {
  const keyword = normalizeSearchText(query)
  return !keyword || values.some((value) => normalizeSearchText(value).includes(keyword))
}

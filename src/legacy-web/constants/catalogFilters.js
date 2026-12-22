/** Lọc giá nửa mở [minPrice, maxPrice) — không chồng nhau tại 100k/150k/200k. Đồng bộ PRICE_TIERS. */
export const CATALOG_PRICE_FILTERS = [
  { id: 'under-100', label: 'Dưới 100k', maxPrice: 100000 },
  { id: '100-150', label: 'Từ 100k đến dưới 150k', minPrice: 100000, maxPrice: 150000 },
  { id: '150-200', label: 'Từ 150k đến dưới 200k', minPrice: 150000, maxPrice: 200000 },
  { id: 'over-200', label: 'Từ 200k trở lên', minPrice: 200000 },
]

export const CATALOG_PAGE_SIZE = 12

export function buildQuickFilters(categories = []) {
  const categoryFilters = categories.map((category) => ({
    id: `cat-${category.id}`,
    label: category.name,
    categoryId: category.id,
  }))
  return [...categoryFilters, ...CATALOG_PRICE_FILTERS]
}

export function resolveQuickFilter(filterId, filters = []) {
  return filters.find((item) => item.id === filterId) || null
}

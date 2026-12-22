export const SORT_OPTIONS = [
  { id: 'popular', label: 'Bán chạy' },
  { id: 'newest', label: 'Mới nhất' },
  { id: 'price_asc', label: 'Giá thấp đến cao' },
  { id: 'price_desc', label: 'Giá cao đến thấp' },
]

export const DEFAULT_SORT = 'newest'

/** Nhãn ngắn cho chip (nhãn đầy đủ nằm ở CATALOG_PRICE_FILTERS). */
export const PRICE_CHIP_LABELS = {
  'under-100': 'Dưới 100k',
  '100-150': '100 – 150k',
  '150-200': '150 – 200k',
  'over-200': 'Từ 200k',
}

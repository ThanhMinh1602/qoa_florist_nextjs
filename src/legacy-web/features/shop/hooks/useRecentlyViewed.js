import { useCallback } from 'react'
import { pushRecent, slimProduct } from '../shopUtils'
import { createLocalListStore } from './localListStore'

const store = createLocalListStore('qoa:recent:v1')

/** Sản phẩm đã xem gần đây (tối đa 12, mới nhất trước). */
export function useRecentlyViewed() {
  const items = store.useList()
  const record = useCallback((product) => {
    if (!product?.id) return
    const current = store.read()
    // Đã đứng đầu rồi → khỏi ghi lại (tránh vòng render).
    if (current[0]?.id === product.id) return
    store.write(pushRecent(current, slimProduct(product)))
  }, [])
  return { items, record }
}

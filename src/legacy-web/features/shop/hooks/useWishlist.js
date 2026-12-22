import { useCallback, useSyncExternalStore } from 'react'
import { slimProduct } from '../shopUtils'
import { createLocalListStore } from './localListStore'

const store = createLocalListStore('qoa:wishlist:v1')
const MAX_ITEMS = 60

// Trạng thái mở/đóng ngăn "Đã thích" — dùng chung để icon trên header (hoặc nút trong trang shop) mở được.
let drawerOpen = false
const drawerListeners = new Set()
function setDrawerOpen(value) {
  if (drawerOpen === value) return
  drawerOpen = value
  drawerListeners.forEach((listener) => listener())
}
function subscribeDrawer(listener) {
  drawerListeners.add(listener)
  return () => drawerListeners.delete(listener)
}

export function openWishlistDrawer() {
  setDrawerOpen(true)
}

export function closeWishlistDrawer() {
  setDrawerOpen(false)
}

export function useWishlistDrawerOpen() {
  return useSyncExternalStore(subscribeDrawer, () => drawerOpen, () => false)
}

/**
 * Yêu thích (localStorage, không cần đăng nhập).
 * @returns {{ items: object[], count: number, has: (id: string) => boolean, toggle: (product: object) => void,
 *   remove: (id: string) => void, clear: () => void, open: () => void }}
 * Header: `const { count, open } = useWishlist()` → hiện số + onClick={open} (drawer đã mount trong ShopLayout;
 * trang ngoài /shop cần render <WishlistDrawer /> từ features/shop/components/WishlistDrawer).
 */
export function useWishlist() {
  const items = store.useList()

  const has = useCallback((id) => items.some((item) => item.id === id), [items])

  const toggle = useCallback((product) => {
    if (!product?.id) return
    const current = store.read()
    if (current.some((item) => item.id === product.id)) {
      store.write(current.filter((item) => item.id !== product.id))
    } else {
      store.write([slimProduct(product), ...current].slice(0, MAX_ITEMS))
    }
  }, [])

  const remove = useCallback((id) => {
    store.write(store.read().filter((item) => item.id !== id))
  }, [])

  const clear = useCallback(() => store.write([]), [])

  return { items, count: items.length, has, toggle, remove, clear, open: openWishlistDrawer }
}

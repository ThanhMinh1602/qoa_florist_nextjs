import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { PrimaryCTA } from '../../../components/public'
import ShopImage from '../../../components/common/ShopImage'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { drawerEnter, overlayFade } from '../../../lib/motion'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { formatMoney } from '../../../utils/money'
import { closeWishlistDrawer, useWishlist, useWishlistDrawerOpen } from '../hooks/useWishlist'
import { SHOP_DISPLAY, isProductInStock } from '../shopUtils'

/** Ngăn "Đã thích" trượt từ phải. Mở bằng `openWishlistDrawer()` hoặc `useWishlist().open`. */
function WishlistDrawer() {
  const open = useWishlistDrawerOpen()
  const { items, remove, clear } = useWishlist()
  useScrollLock(open)

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-[90]" {...overlayFade}>
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Đóng danh sách yêu thích" onClick={closeWishlistDrawer} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="wishlist-title"
            {...drawerEnter}
            className="absolute inset-y-0 right-0 public-ui flex w-[min(92vw,26rem)] flex-col shadow-2xl"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5">
              <div>
                <h2 id="wishlist-title" className={[SHOP_DISPLAY, 'text-xl text-ink'].join(' ')}>Đã thích</h2>
                <p className="text-xs text-ink-muted">{items.length ? `${items.length} mẫu hoa` : 'Chưa có mẫu nào'}</p>
              </div>
              <div className="flex items-center gap-1">
                {items.length ? (
                  <button type="button" onClick={clear} className="min-h-11 rounded-full px-3 text-xs font-semibold text-ink-muted hover:text-petal">
                    Xóa hết
                  </button>
                ) : null}
                <button type="button" onClick={closeWishlistDrawer} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-linen" aria-label="Đóng">
                  <MaterialIcon name="close" className="text-[22px]" />
                </button>
              </div>
            </header>

            <div data-scroll-lock-scrollable className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <MaterialIcon name="favorite" className="text-5xl text-ink/25" />
                  <p className="mt-4 text-sm text-ink-muted">
                    Bấm biểu tượng trái tim trên mẫu hoa để lưu lại, tiện so sánh và đặt sau.
                  </p>
                  <PrimaryCTA to="/shop" size="sm" onClick={closeWishlistDrawer} className="mt-5">
                    Xem sản phẩm
                  </PrimaryCTA>
                </div>
              ) : (
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {items.map((item) => (
                      <motion.li
                        key={item.id}
                        layout
                        initial={{ opacity: 0, x: 24 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
                        className="flex gap-3 rounded-xl border border-hairline bg-paper p-2.5"
                      >
                        <Link to={`/shop/product/${item.id}`} onClick={closeWishlistDrawer} className="relative block h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-linen">
                          {item.mainImage ? (
                            <ShopImage src={cloudinaryUrl(item.mainImage, { width: 240 })} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                          ) : null}
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                          <Link to={`/shop/product/${item.id}`} onClick={closeWishlistDrawer} className="min-w-0">
                            <p className={[SHOP_DISPLAY, 'line-clamp-2 text-[15px] leading-snug text-ink'].join(' ')}>{item.name}</p>
                            <p className="mt-1 text-sm font-semibold text-ink tabular-nums">{Number(item.price) > 0 ? formatMoney(item.price) : 'Liên hệ'}</p>
                            {isProductInStock(item) ? null : <p className="mt-0.5 text-xs text-error">Hết hàng</p>}
                          </Link>
                        </div>
                        <button type="button" onClick={() => remove(item.id)} className="flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-full text-ink-muted hover:bg-linen hover:text-error" aria-label={`Bỏ ${item.name} khỏi yêu thích`}>
                          <MaterialIcon name="delete" className="text-[20px]" />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

export default WishlistDrawer

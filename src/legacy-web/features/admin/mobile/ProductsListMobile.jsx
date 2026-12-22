import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { DropdownMenu, IconButton, MoneyText, Skeleton, cx } from '../../../components/ui'
import { easings, springs } from '../../../lib/motion'
import {
  AnimatedNumber,
  ColorStockChips,
  ProductThumb,
  StockBadges,
  productMenuItems,
  productTotalStock,
} from '../components/productStock'

/** Danh sách thẻ ngang cho mobile (chế độ "Bảng" trên điện thoại). */
function ProductsListMobile({ products = [], selectedIds = [], onToggleSelect, onRestock, onToggleActive, onDelete, onOpen, busy = false }) {
  return (
    <ul className="space-y-2">
      <AnimatePresence mode="popLayout" initial>
        {products.map((product, index) => {
          const checked = selectedIds.includes(product.id)
          return (
            <motion.li
              key={product.id}
              layout="position"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ layout: springs.layout, default: { duration: 0.24, ease: easings.emphasized, delay: Math.min(index, 8) * 0.025 } }}
              className={cx(
                'flex items-center gap-2 rounded-panel border bg-surface-container-lowest p-2 shadow-e1',
                checked ? 'border-primary/40 bg-clay-50' : 'border-line',
                product.active === false && 'opacity-70',
              )}
            >
              <label className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={checked}
                  disabled={busy}
                  onChange={() => onToggleSelect?.(product.id)}
                  aria-label={`Chọn ${product.name}`}
                />
              </label>
              <Link to={`/admin/products/${product.id}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                <ProductThumb product={product} size={56} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-medium text-on-surface">{product.name}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-caption text-warm-600">
                    <MoneyText value={product.sellPrice} className="font-medium text-on-surface" />
                    <span aria-hidden>·</span>
                    <span>
                      Tồn <AnimatedNumber value={productTotalStock(product)} className={productTotalStock(product) < 0 ? 'text-danger' : ''} />
                    </span>
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <StockBadges product={product} />
                    <ColorStockChips product={product} max={3} />
                  </div>
                </div>
              </Link>
              <div className="flex shrink-0 flex-col items-center">
                <IconButton icon="add_box" label={`Nhập kho ${product.name}`} disabled={busy} onClick={() => onRestock?.(product)} className="text-primary" />
                <DropdownMenu
                  label={`Thao tác ${product.name}`}
                  align="end"
                  items={productMenuItems(product, { onOpen, onRestock, onToggleActive, onDelete })}
                  trigger={(props) => <IconButton icon="more_vert" label="Thêm thao tác" disabled={busy} {...props} />}
                />
              </div>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}

export function ProductsListMobileSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-2.5 rounded-panel border border-line bg-surface-container-lowest p-2">
          <Skeleton className="h-5 w-5 shrink-0" />
          <Skeleton className="h-14 w-14 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default ProductsListMobile

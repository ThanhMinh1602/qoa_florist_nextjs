import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { formatMoney } from '../../../utils/money'
import { formatProductStockLabel } from '../../../utils/productColors'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import ProductColorSwatches from '../components/ProductColorSwatches'

function ProductThumb({ product }) {
  const src =
    product.mainImage || product.images?.find((image) => image.isMain)?.url || product.images?.[0]?.url
  if (!src) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-container text-outline">
        <MaterialIcon name="image" className="text-base" />
      </div>
    )
  }
  return (
    <img
      src={cloudinaryUrl(src, { width: 80 })}
      alt=""
      className="h-11 w-11 shrink-0 rounded-lg bg-surface-container object-cover"
      loading="lazy"
      decoding="async"
    />
  )
}

const MENU_WIDTH = 152
const MENU_EST_HEIGHT = 132

function ProductMoreMenu({ product, disabled, onRestock, onHide, onShow, onDelete }) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0, openUp: false })
  const buttonRef = useRef(null)
  const menuRef = useRef(null)

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return
    const rect = buttonRef.current.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const openUp = spaceBelow < MENU_EST_HEIGHT + 12
    const left = Math.min(
      Math.max(8, rect.right - MENU_WIDTH),
      window.innerWidth - MENU_WIDTH - 8,
    )
    const top = openUp ? rect.top - 4 : rect.bottom + 4
    setCoords({ top, left, openUp })
  }, [open])

  useEffect(() => {
    if (!open) return undefined

    function close() {
      setOpen(false)
    }

    function onPointerDown(event) {
      const target = event.target
      if (buttonRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      close()
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') close()
    }

    function onScroll() {
      close()
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', close)
    // Close when list scrolls (capture on any scrollable ancestor)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  function runAction(action) {
    setOpen(false)
    action?.(product)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
        aria-label="Thêm thao tác"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MaterialIcon name="more_vert" className="text-base" />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{
                position: 'fixed',
                top: coords.openUp ? undefined : coords.top,
                bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
                left: coords.left,
                width: MENU_WIDTH,
                zIndex: 100,
              }}
              className="glass-popover overflow-hidden rounded-xl py-1"
            >
              <button
                type="button"
                role="menuitem"
                disabled={disabled}
                onClick={() => runAction(onRestock)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left min-h-11 text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
              >
                <MaterialIcon name="add_box" className="text-base text-primary" />
                Nhập kho
              </button>
              {product.active ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={() => runAction(onHide)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left min-h-11 text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
                >
                  <MaterialIcon name="visibility_off" className="text-base" />
                  Ẩn
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={() => runAction(onShow)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left min-h-11 text-sm text-on-surface hover:bg-surface-container-low disabled:opacity-50"
                >
                  <MaterialIcon name="visibility" className="text-base text-success" />
                  Hiện
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                disabled={disabled}
                onClick={() => runAction(onDelete)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left min-h-11 text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
              >
                <MaterialIcon name="delete" className="text-base" />
                Xóa
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

function ProductsListMobile({
  products = [],
  selectedIds = [],
  onToggleSelect,
  onSelect,
  onRestock,
  onHide,
  onShow,
  onDelete,
  busy = false,
}) {
  if (products.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong px-3 py-8 text-center text-sm text-on-surface-variant">
        Chưa có sản phẩm
      </div>
    )
  }

  return (
    <div className="divide-y divide-line overflow-visible rounded-2xl border border-line bg-surface-container-lowest shadow-card">
      {products.map((product) => {
        const checked = selectedIds.includes(product.id)
        return (
          <div
            key={product.id}
            className={['px-3 py-2.5', !product.active ? 'opacity-60' : ''].join(' ')}
          >
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={checked}
                disabled={busy}
                onChange={() => onToggleSelect?.(product.id)}
                className="h-5 w-5 shrink-0 accent-primary"
                aria-label={`Chọn ${product.name}`}
              />
              <button
                type="button"
                onClick={() => onSelect?.(product)}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <ProductThumb product={product} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-on-surface">{product.name}</p>
                  <ProductColorSwatches colors={product.colors} />
                  <p className="mt-0.5 truncate text-xs text-on-surface-variant">
                    <span className="font-mono">{product.code || '—'}</span>
                    {' · '}
                    <span className="font-semibold text-primary">{formatMoney(product.sellPrice)}</span>
                    {' · '}
                    <span className={Number(product.stock) < 0 ? 'rounded bg-danger-soft px-1 font-semibold text-danger' : ''}>Tồn: {formatProductStockLabel(product)}</span>
                    {!product.active ? ' · Đã ẩn' : ''}
                  </p>
                </div>
              </button>
              <ProductMoreMenu
                product={product}
                disabled={busy}
                onRestock={onRestock}
                onHide={onHide}
                onShow={onShow}
                onDelete={onDelete}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function ProductsListMobileSkeleton({ rows = 8 }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-container-lowest">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-2 px-2.5 py-2.5">
          <div className="img-shimmer h-3.5 w-3.5 shrink-0 rounded" />
          <div className="img-shimmer h-11 w-11 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="img-shimmer h-4 w-36 max-w-[70%] rounded" />
            <div className="img-shimmer h-3 w-28 max-w-[55%] rounded" />
          </div>
          <div className="img-shimmer h-11 w-11 shrink-0 rounded-xl" />
        </div>
      ))}
    </div>
  )
}

export default ProductsListMobile

import { useLayoutEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, cx } from '../../../components/ui'
import { cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { easings } from '../../../lib/motion'

const nf = new Intl.NumberFormat('vi-VN')
const toInt = (value) => (Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : 0)

/** Tổng tồn: cộng theo màu nếu có màu, không thì field stock. */
export function productTotalStock(product) {
  const colors = Array.isArray(product?.colors) ? product.colors : []
  if (colors.length) return colors.reduce((sum, color) => sum + toInt(color?.stock), 0)
  return toInt(product?.stock)
}

/** 'negative' (âm kho) | 'low' (≤ ngưỡng báo) | 'ok' — cùng luật với /products/low-stock. */
export function stockState(product) {
  const total = productTotalStock(product)
  if (total < 0) return 'negative'
  if (total <= (Number(product?.minStock) || 0)) return 'low'
  return 'ok'
}

export function productImage(product) {
  return product?.mainImage || product?.images?.find((image) => image.isMain)?.url || product?.images?.[0]?.url || ''
}

/** Số đếm lên/xuống khi đổi (tắt khi người dùng giảm chuyển động). */
export function AnimatedNumber({ value, className, from }) {
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const prev = useRef(from ?? null)

  useLayoutEffect(() => {
    const el = ref.current
    const to = toInt(value)
    if (!el) return undefined
    const start = prev.current ?? to
    prev.current = to
    if (reduce || start === to) {
      el.textContent = nf.format(to)
      return undefined
    }
    el.textContent = nf.format(start)
    const controls = animate(start, to, {
      duration: 0.6,
      ease: easings.emphasized,
      onUpdate: (latest) => {
        el.textContent = nf.format(Math.round(latest))
      },
      onComplete: () => {
        el.textContent = nf.format(to)
      },
    })
    return () => controls.stop()
  }, [value, reduce])

  return (
    <span ref={ref} className={cx('font-num tabular-nums', className)}>
      {nf.format(toInt(value))}
    </span>
  )
}

export function ProductThumb({ product, size = 44, className }) {
  const src = productImage(product)
  const dim = { width: size, height: size }
  if (!src) {
    return (
      <div style={dim} className={cx('flex shrink-0 items-center justify-center rounded-lg bg-warm-100 text-outline', className)}>
        <MaterialIcon name="local_florist" className="text-lg" />
      </div>
    )
  }
  return (
    <img
      src={cloudinaryUrl(src, { width: size * 2 })}
      alt=""
      style={dim}
      className={cx('shrink-0 rounded-lg bg-warm-100 object-cover', className)}
      loading="lazy"
      decoding="async"
    />
  )
}

/** Âm kho / Sắp hết / Ẩn — chỉ hiện cái nào đúng. */
export function StockBadges({ product, className }) {
  const state = stockState(product)
  const hidden = product?.active === false
  if (state === 'ok' && !hidden) return null
  return (
    <span className={cx('inline-flex flex-wrap items-center gap-1', className)}>
      {state === 'negative' ? <Badge tone="danger" dot>Âm kho</Badge> : null}
      {state === 'low' ? <Badge tone="warning" dot>Sắp hết</Badge> : null}
      {hidden ? <Badge>Ẩn</Badge> : null}
    </span>
  )
}

/**
 * Chip tồn theo màu: chấm màu + số. Âm = đỏ. Dưới ngưỡng (khi có minStock) = vàng.
 * SP không có màu: một chip "Tồn".
 */
export function ColorStockChips({ product, max = 4, className }) {
  const colors = (Array.isArray(product?.colors) ? product.colors : []).filter((color) => color && (color.hex || color.name))
  const minStock = Number(product?.minStock) || 0
  if (!colors.length) return null
  const shown = colors.slice(0, max)
  const extra = colors.length - shown.length
  return (
    <ul className={cx('flex flex-wrap items-center gap-1', className)} aria-label="Tồn theo màu">
      {shown.map((color) => {
        const qty = toInt(color.stock)
        const tone = qty < 0 ? 'border-danger-line bg-danger-soft text-danger' : minStock > 0 && qty <= minStock ? 'border-warning-line bg-warning-soft text-warning' : 'border-line bg-surface-container-lowest text-on-surface-variant'
        return (
          <li
            key={color.id || color.hex || color.name}
            title={`${color.name || color.hex}: ${qty}`}
            className={cx('inline-flex h-6 items-center gap-1 rounded-full border pl-1 pr-2 text-xs font-medium', tone)}
          >
            <span className="h-3.5 w-3.5 rounded-full ring-1 ring-line-strong" style={{ backgroundColor: color.hex || '#C4A484' }} aria-hidden />
            <span className="font-num tabular-nums">{qty}</span>
          </li>
        )
      })}
      {extra > 0 ? <li className="text-xs font-medium text-on-surface-variant">+{extra}</li> : null}
    </ul>
  )
}

/** Khoá SWR cho /products/low-stock (trang Tồn kho + sau khi nhập kho/ẩn/xoá thì refresh). */
export const LOW_STOCK_SWR_KEY = ['products', 'low-stock']

/** Mục menu "…" của một sản phẩm (dùng cho thẻ lưới, bảng, danh sách mobile). */
export function productMenuItems(product, { onOpen, onRestock, onToggleActive, onDelete }) {
  return [
    { label: 'Mở chi tiết', icon: 'open_in_new', onSelect: () => onOpen?.(product) },
    { label: 'Nhập kho', icon: 'add_box', onSelect: () => onRestock?.(product) },
    product.active === false
      ? { label: 'Hiện sản phẩm', icon: 'visibility', onSelect: () => onToggleActive?.(product, true) }
      : { label: 'Ẩn sản phẩm', icon: 'visibility_off', onSelect: () => onToggleActive?.(product, false) },
    { type: 'separator' },
    { label: 'Xoá sản phẩm', icon: 'delete', danger: true, onSelect: () => onDelete?.(product) },
  ]
}

import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { formatMoney } from '../../../utils/money'
import { rememberCardImage } from '../sharedImage'
import { SHOP_DISPLAY, isProductInStock } from '../shopUtils'
import WishlistButton from './WishlistButton'

const prefetchProductPage = () => import('../pages/ShopProductPage')

/**
 * Thẻ sản phẩm dùng chung (shop, trang chủ, gợi ý). Ảnh lớn, chữ nằm dưới ảnh.
 * `shared`: gắn layoutId để ảnh bay sang trang sản phẩm — chỉ bật ở nơi mỗi sản phẩm xuất hiện đúng một lần (lưới catalog).
 */
function ProductCard({
  product,
  sizes = '(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw',
  className = '',
  shared = false,
  showWishlist = true,
  priority = false,
  ...linkProps
}) {
  const hasDiscount = Number(product.listPrice) > Number(product.price) && Number(product.price) > 0
  const discountPercent = hasDiscount ? Math.round((1 - Number(product.price) / Number(product.listPrice)) * 100) : 0
  const inStock = isProductInStock(product)
  const hoverImage = product.images?.find((image) => image.url && image.url !== product.mainImage)?.url

  return (
    <div className={['group relative min-w-0', className].join(' ')}>
      <Link
        to={`/shop/product/${product.id}`}
        className="block min-w-0 rounded-md focus-visible:outline-offset-4"
        draggable={false}
        onPointerEnter={prefetchProductPage}
        onTouchStart={prefetchProductPage}
        onFocus={prefetchProductPage}
        onClick={() => rememberCardImage(product)}
        {...linkProps}
      >
        <motion.div
          layoutId={shared ? `shop-img-${product.id}` : undefined}
          transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          className="relative aspect-[4/5] overflow-hidden rounded-md bg-linen"
        >
          {product.mainImage ? (
            <>
              <ShopImage
                src={cloudinaryUrl(product.mainImage, { width: 800 })}
                srcSet={cloudinarySrcSet(product.mainImage, [400, 640, 800, 1024, 1280])}
                sizes={sizes}
                alt={product.name}
                className={[
                  'absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none',
                  inStock ? '' : 'opacity-70 saturate-50',
                ].join(' ')}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                draggable={false}
              />
              {hoverImage ? (
                // Ảnh thứ hai chỉ hiện khi rê chuột (thiết bị cảm ứng không có hover → không tải thừa).
                <img
                  src={cloudinaryUrl(hoverImage, { width: 800 })}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 hidden h-full w-full scale-[1.04] object-cover opacity-0 transition duration-700 ease-out group-hover:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:block"
                />
              ) : null}
            </>
          ) : (
            <div className="flex h-full items-center justify-center">
              <MaterialIcon name="local_florist" className="text-4xl text-ink/25" />
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 sm:p-3">
            {inStock ? (
              discountPercent >= 5 ? (
                <span className="rounded-full bg-petal px-2.5 py-1 text-[11px] font-semibold text-white">
                  Giảm {discountPercent}%
                </span>
              ) : <span />
            ) : (
              <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-paper">
                Hết hàng
              </span>
            )}
          </div>
        </motion.div>

        <div className="pt-3.5 pr-1">
          <h3 className={[SHOP_DISPLAY, 'line-clamp-2 text-[16px] leading-snug text-ink sm:text-[17px]'].join(' ')}>
            {product.name}
          </h3>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
            <span className="font-semibold text-ink">
              {Number(product.price) > 0 ? formatMoney(product.price) : 'Liên hệ'}
            </span>
            {hasDiscount ? (
              <span className="text-xs text-ink-muted line-through">{formatMoney(product.listPrice)}</span>
            ) : null}
          </p>
        </div>
      </Link>

      {showWishlist ? <WishlistButton product={product} className="absolute top-1 right-1" /> : null}
    </div>
  )
}

export default ProductCard

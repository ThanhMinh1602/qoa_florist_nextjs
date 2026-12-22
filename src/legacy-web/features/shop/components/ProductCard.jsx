import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { formatMoney } from '../../../utils/money'

/** Thẻ sản phẩm dùng chung (shop, trang chủ, gợi ý): ảnh trước, chữ nằm dưới ảnh. */
function ProductCard({ product, sizes = '(min-width: 1280px) 28vw, (min-width: 768px) 40vw, 50vw', className = '', ...linkProps }) {
  const hasDiscount = Number(product.listPrice) > Number(product.price) && Number(product.price) > 0
  return (
    <Link
      to={`/shop/product/${product.id}`}
      className={['group block min-w-0', className].join(' ')}
      draggable={false}
      {...linkProps}
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-surface-container-low">
        {product.mainImage ? (
          <ShopImage
            src={cloudinaryUrl(product.mainImage, { width: 800 })}
            srcSet={cloudinarySrcSet(product.mainImage, [400, 640, 800, 1024, 1280])}
            sizes={sizes}
            alt={product.name}
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <MaterialIcon name="local_florist" className="text-4xl text-primary-fixed-dim" />
          </div>
        )}
      </div>
      <div className="px-0.5 pt-3">
        <h3 className="font-display line-clamp-2 text-[15px] leading-snug text-on-surface sm:text-base">
          {product.name}
        </h3>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
          <span className="font-semibold text-primary">{Number(product.price) > 0 ? formatMoney(product.price) : 'Liên hệ'}</span>
          {hasDiscount ? (
            <span className="text-xs text-outline line-through">{formatMoney(product.listPrice)}</span>
          ) : null}
        </p>
      </div>
    </Link>
  )
}

export default ProductCard

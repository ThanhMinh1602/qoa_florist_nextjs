import { Link } from 'react-router-dom'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import ShopImage from '../../../../components/common/ShopImage'
import { shopPathForPriceTier } from '../../../../constants/priceTiers'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../../utils/cloudinaryUrl'

/**
 * Thẻ mức giá: ảnh bìa dọc (Cài đặt > Mức giá), nhãn serif + mô tả bên dưới ảnh.
 * `preview` (admin): không phải link. `size` giữ cho tương thích (admin truyền "tablet"), không còn tác dụng.
 */
// eslint-disable-next-line no-unused-vars
function PriceTierCard({ tier, size, preview = false }) {
  const body = (
    <>
      <div className="relative isolate aspect-[3/4] overflow-hidden rounded-md bg-linen-deep">
        {tier.coverImage?.url ? (
          <ShopImage
            src={cloudinaryUrl(tier.coverImage.url, { width: 900 })}
            srcSet={cloudinarySrcSet(tier.coverImage.url, [480, 720, 900, 1200])}
            sizes="(min-width: 1024px) 22vw, 46vw"
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1100ms] ease-atelier group-hover:scale-[1.06] motion-reduce:transition-none"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <MaterialIcon name={tier.icon || 'local_florist'} className="text-5xl text-ink/20" />
          </div>
        )}
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
        <h3 className="font-editorial text-[clamp(1.25rem,1.05rem+0.9vw,1.75rem)] leading-tight text-ink">{tier.label}</h3>
        <MaterialIcon
          name="north_east"
          className="shrink-0 text-lg text-ink-muted transition-transform duration-500 ease-atelier group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </div>
      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-muted">{tier.description}</p>
    </>
  )

  if (preview) {
    return (
      <div className="group block max-w-xs" aria-hidden="true">
        {body}
      </div>
    )
  }
  return (
    <Link to={shopPathForPriceTier(tier.id)} className="group block rounded-md" aria-label={`Hoa ${tier.label}`}>
      {body}
    </Link>
  )
}

export default PriceTierCard

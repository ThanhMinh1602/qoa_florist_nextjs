import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { Container, Section } from '../../../components/public/layout'
import { RevealGroup, RevealItem } from '../../../components/public/Reveal'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { linkKind } from '../banners'

function PromoCard({ promo, preview = false, sizes }) {
  const kind = linkKind(promo.ctaLink)
  const body = (
    <>
      <ShopImage
        src={cloudinaryUrl(promo.image.url, { width: 1100 })}
        srcSet={preview ? undefined : cloudinarySrcSet(promo.image.url, [560, 800, 1100, 1500])}
        sizes={sizes}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] ease-atelier group-hover:scale-[1.06] motion-reduce:transition-none"
      />
      <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(100deg,rgb(30_17_11/0.78)_0%,rgb(30_17_11/0.45)_45%,rgb(30_17_11/0)_80%)]" />
      <span className="relative flex h-full max-w-[24rem] flex-col justify-end p-6 text-paper sm:p-8 lg:p-10">
        {promo.title ? <span className="font-editorial text-[clamp(1.625rem,1.2rem+1.6vw,2.5rem)] leading-[1.1] text-balance">{promo.title}</span> : null}
        {promo.subtitle ? <span className="mt-3 text-[0.9375rem] leading-relaxed text-paper/85">{promo.subtitle}</span> : null}
        {promo.ctaText && kind !== 'none' ? (
          <span className="mt-6 inline-flex h-11 w-fit items-center gap-2 rounded-full bg-paper px-5 text-sm font-medium text-ink transition-colors duration-300 group-hover:bg-petal-soft">
            {promo.ctaText}
            <MaterialIcon name="east" className="text-base transition-transform duration-500 ease-atelier group-hover:translate-x-1" />
          </span>
        ) : null}
      </span>
    </>
  )
  const cls = 'group relative isolate block h-full overflow-hidden rounded-[1.5rem] bg-ink focus-visible:outline-offset-4'

  if (preview || kind === 'none') return <div className={cls}>{body}</div>
  if (kind === 'route') return <Link to={promo.ctaLink} className={cls}>{body}</Link>
  if (kind === 'external') return <a href={promo.ctaLink} target="_blank" rel="noreferrer" className={cls}>{body}</a>
  return <a href={promo.ctaLink} className={cls}>{body}</a>
}

/** Hàng banner khuyến mãi (Cài đặt > Banner / Hero): 2 ô cạnh nhau từ md, xếp chồng trên điện thoại. */
function PromoBannersSection({ promos = [] }) {
  if (!promos.length) return null
  const single = promos.length === 1

  return (
    <Section spacing="sm" className="!pt-0" aria-label="Ưu đãi và gợi ý">
      <Container>
        <RevealGroup as="ul" stagger={0.12} className={['grid gap-4 sm:gap-5', single ? '' : 'md:grid-cols-2'].join(' ')}>
          {promos.map((promo) => (
            <RevealItem as="li" key={promo.id} className="h-[min(26rem,92vw)] min-w-0 md:h-[22rem] lg:h-[26rem]">
              <PromoCard promo={promo} sizes={single ? '92vw' : '(min-width: 768px) 46vw, 92vw'} />
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  )
}

export { PromoCard }
export default PromoBannersSection

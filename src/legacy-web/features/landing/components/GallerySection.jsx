import { Link } from 'react-router-dom'
import ShopImage from '../../../components/common/ShopImage'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { RevealGroup, RevealItem } from '../../../components/public/Reveal'
import { Botanical } from '../../../components/public/Botanical'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { formatMoney } from '../../../utils/money'

// Ô bento (lưới 4 cột từ sm, 2 cột điện thoại). Thứ tự khớp grid-flow-dense để không hở ô.
const TILES = [
  { cls: 'col-span-2 row-span-2', sizes: '(min-width: 640px) 46vw, 92vw', width: 1200 },
  { cls: 'col-span-1 row-span-1', sizes: '(min-width: 640px) 23vw, 46vw', width: 640 },
  { cls: 'col-span-1 row-span-2', sizes: '(min-width: 640px) 23vw, 46vw', width: 720 },
  { cls: 'col-span-1 row-span-1', sizes: '(min-width: 640px) 23vw, 46vw', width: 640 },
  { cls: 'col-span-2 row-span-1', sizes: '(min-width: 640px) 46vw, 92vw', width: 1000 },
  { cls: 'col-span-2 row-span-1 max-sm:hidden', sizes: '42vw', width: 1000 },
]

/** Ảnh "góc khác" của sản phẩm (ảnh thứ 2) để không lặp đúng ảnh ở rail Bán chạy; không có thì ảnh chính. */
export function galleryPhotos(products = []) {
  return products
    .filter((product) => product?.mainImage)
    .map((product) => ({
      product,
      url: product.images?.find((image) => image?.url && image.url !== product.mainImage)?.url || product.mainImage,
    }))
    .slice(0, TILES.length)
}

/** Bento ảnh thật các mẫu đã làm: hover phóng nhẹ + tên, giá; mỗi ô dẫn tới trang sản phẩm. */
function GallerySection({ products = [] }) {
  const photos = galleryPhotos(products)
  if (photos.length < 4) return null

  return (
    <Section tone="blush" spacing="sm" className="overflow-hidden">
      <Botanical shape="bloom" className="absolute -top-6 left-[8%] hidden h-40 text-petal/30 md:block" />
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <Eyebrow>Ảnh thật</Eyebrow>
            <DisplayHeading className="mt-4" text={'Từ bàn làm hoa\ncủa QOA'} />
          </div>
          <p className="max-w-sm text-[0.9375rem] leading-relaxed text-ink-muted">
            Ảnh chụp các mẫu shop đã làm cho khách. Bấm vào ảnh để xem chi tiết và giá.
          </p>
        </div>

        <RevealGroup
          as="ul"
          stagger={0.07}
          className="mt-10 grid grid-flow-dense auto-rows-[10.5rem] grid-cols-2 gap-3 sm:auto-rows-[11rem] sm:grid-cols-4 sm:gap-4 lg:mt-12 lg:auto-rows-[14.5rem] lg:gap-5"
        >
          {photos.map(({ product, url }, i) => (
            <RevealItem as="li" key={product.id} y={18} className={['min-w-0', TILES[i].cls].join(' ')}>
              <Link
                to={`/shop/product/${product.id}`}
                className="group relative block h-full overflow-hidden rounded-[1.25rem] bg-linen-deep focus-visible:outline-offset-4"
              >
                <ShopImage
                  src={cloudinaryUrl(url, { width: TILES[i].width })}
                  srcSet={cloudinarySrcSet(url, [480, 720, 960, 1280].filter((w) => w <= TILES[i].width * 1.4))}
                  sizes={TILES[i].sizes}
                  alt={product.name}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] ease-atelier group-hover:scale-[1.08] motion-reduce:transition-none"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent opacity-80 transition-opacity duration-500 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                />
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3.5 text-paper transition-[opacity,translate] duration-500 ease-atelier sm:p-5 [@media(hover:hover)]:translate-y-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100">
                  <span className="font-editorial line-clamp-1 text-[1.0625rem] leading-tight sm:text-[1.25rem]">{product.name}</span>
                  {product.price ? <span className="font-num shrink-0 text-sm text-paper/85">{formatMoney(product.price)}</span> : null}
                </span>
              </Link>
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  )
}

export default GallerySection

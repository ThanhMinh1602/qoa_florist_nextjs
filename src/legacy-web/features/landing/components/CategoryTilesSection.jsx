import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { RevealGroup, RevealItem } from '../../../components/public/Reveal'
import { Botanical } from '../../../components/public/Botanical'
import { getOccasionById } from '../../../constants/occasions'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'

// Danh mục theo giá ("Dưới 100k", "Từ 100-150k"…) đã có section Mức giá riêng
const PRICE_CATEGORY = /\d+\s*k/i
const MAX_TILES = 3

/** Danh mục có ảnh thật: lấy từ sản phẩm đã tải, mỗi danh mục một ảnh sản phẩm khác nhau. */
export function categoryTilesFromProducts(products = []) {
  const tiles = new Map()
  const used = new Set()
  for (const product of products) {
    if (!product?.mainImage) continue
    for (const category of product.categories || []) {
      if (tiles.has(category.id) || PRICE_CATEGORY.test(category.name) || used.has(product.id)) continue
      tiles.set(category.id, { id: category.id, name: category.name, image: product.mainImage })
      used.add(product.id)
    }
  }
  return [...tiles.values()].slice(0, MAX_TILES)
}

function ArchTile({ to, name, image, art }) {
  return (
    <Link to={to} className="group block rounded-t-full focus-visible:outline-offset-4">
      <div className="relative isolate aspect-[3/4] overflow-hidden rounded-t-full bg-linen-deep ring-1 ring-ink/5">
        {image ? (
          <ShopImage
            src={cloudinaryUrl(image, { width: 720 })}
            srcSet={cloudinarySrcSet(image, [360, 540, 720, 960])}
            sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 62vw"
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] ease-atelier group-hover:scale-[1.07] motion-reduce:transition-none"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center" style={{ background: art }}>
            <Botanical shape="bloom" draw={false} strokeWidth={1.4} className="w-1/2 text-paper/55" />
            <MaterialIcon name="qr_code_2" className="absolute bottom-[14%] text-4xl text-paper/90" />
          </div>
        )}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/35 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-3">
        <h3 className="font-editorial text-[clamp(1.25rem,1.1rem+0.7vw,1.625rem)] leading-tight text-ink">{name}</h3>
        <MaterialIcon
          name="north_east"
          className="shrink-0 text-lg text-ink-muted transition-transform duration-500 ease-atelier group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </div>
    </Link>
  )
}

/**
 * "Chọn theo kiểu hoa": ô vòm (như khung cửa tiệm hoa) — ảnh thật theo danh mục + một ô Thiệp QR vẽ bằng gradient.
 * Điện thoại: vuốt ngang có snap; từ sm: lưới.
 */
const COLS = ['sm:grid-cols-2', 'sm:grid-cols-2', 'sm:grid-cols-3', 'sm:grid-cols-4']
const ITEM = 'w-[58vw] max-w-[16rem] shrink-0 snap-start sm:w-auto sm:max-w-none'

function CategoryTilesSection({ products = [], isLoading = false }) {
  const tiles = categoryTilesFromProducts(products)
  const qrArt = getOccasionById('tinh_yeu')?.thumb

  return (
    <Section spacing="sm" className="overflow-hidden">
      <Botanical className="absolute top-10 -right-6 hidden h-64 text-moss/40 lg:block" />
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <Eyebrow>Kiểu hoa</Eyebrow>
            <DisplayHeading className="mt-4" text="Chọn theo kiểu hoa" />
          </div>
          <p className="max-w-sm text-[0.9375rem] leading-relaxed text-ink-muted">
            Bấm vào một kiểu để xem tất cả mẫu cùng loại, hoặc ghé thiệp QR để xem trước lời chúc.
          </p>
        </div>
      </Container>

      <RevealGroup
        as="ul"
        stagger={0.1}
        className={[
          'rail-gutter mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] sm:grid sm:gap-5 sm:overflow-visible lg:mt-12 lg:gap-8 [&::-webkit-scrollbar]:hidden',
          COLS[isLoading ? 3 : tiles.length],
        ].join(' ')}
      >
        {isLoading
          ? Array.from({ length: 3 }, (_, i) => (
              <li key={i} className={ITEM} aria-hidden="true">
                <div className="aspect-[3/4] animate-pulse rounded-t-full bg-linen-deep/70" />
                <div className="mt-4 h-5 w-1/2 rounded-full bg-linen-deep/70" />
              </li>
            ))
          : null}
        {tiles.map((tile) => (
          <RevealItem as="li" key={tile.id} className={ITEM}>
            <ArchTile to={`/shop?cat=${encodeURIComponent(tile.id)}`} name={tile.name} image={tile.image} />
          </RevealItem>
        ))}
        <RevealItem as="li" className={ITEM}>
          <ArchTile to="/shop/card" name="Thiệp QR 3D" art={qrArt} />
        </RevealItem>
      </RevealGroup>
    </Section>
  )
}

export default CategoryTilesSection

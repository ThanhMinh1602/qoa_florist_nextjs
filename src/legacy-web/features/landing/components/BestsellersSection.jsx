import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import ProductCard from '../../shop/components/ProductCard'

const ITEM_CLASS = 'w-[min(68vw,17rem)] shrink-0 snap-start sm:w-[16rem] lg:w-[18.5rem]'
const RAIL_CLASS =
  'rail-gutter flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-4 sm:gap-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'

/** Rail bán chạy: vuốt ngang có snap (điện thoại/iPad), thêm nút trước/sau từ lg. Dữ liệu: useCatalog sort=popular. */
function BestsellersSection({ index = '02', title, products = [], isLoading = false, error = '' }) {
  const railRef = useRef(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const measure = useCallback(() => {
    const rail = railRef.current
    if (!rail) return
    setEdges({
      start: rail.scrollLeft <= 4,
      end: rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4,
    })
  }, [])

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure, products.length])

  function scrollBy(direction) {
    const rail = railRef.current
    if (!rail) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    rail.scrollBy({ left: direction * rail.clientWidth * 0.75, behavior: reduce ? 'auto' : 'smooth' })
  }

  const showRail = !isLoading && !error && products.length > 0

  return (
    <Section id="featured" className="pt-6 sm:pt-8 lg:pt-10">
      <Container className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <Eyebrow index={index}>Bộ sưu tập</Eyebrow>
          <DisplayHeading className="mt-5" text={title} />
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/shop?sort=popular"
            className="inline-flex min-h-11 items-center px-1 text-[0.9375rem] font-medium text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors hover:decoration-ink"
          >
            Xem tất cả
          </Link>
          {showRail ? (
            <div className="ml-3 hidden gap-2 lg:flex">
              {[
                { dir: -1, icon: 'west', label: 'Sản phẩm trước', disabled: edges.start },
                { dir: 1, icon: 'east', label: 'Sản phẩm sau', disabled: edges.end },
              ].map((btn) => (
                <button
                  key={btn.dir}
                  type="button"
                  onClick={() => scrollBy(btn.dir)}
                  disabled={btn.disabled}
                  aria-label={btn.label}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/20 text-ink transition-colors duration-300 enabled:hover:border-ink enabled:hover:bg-ink enabled:hover:text-paper disabled:opacity-35"
                >
                  <MaterialIcon name={btn.icon} className="text-lg" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Container>

      <div className="mt-10 lg:mt-14">
        {error ? (
          <Container>
            <p className="rounded-md border border-hairline bg-linen px-4 py-3 text-sm text-ink" role="alert">
              Chưa tải được sản phẩm bán chạy. {error}
            </p>
          </Container>
        ) : null}

        {isLoading ? (
          <ul className={RAIL_CLASS} aria-label="Đang tải sản phẩm">
            {Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className={`${ITEM_CLASS} animate-pulse`}>
                <div className="aspect-[4/5] rounded-md bg-linen-deep/60" />
                <div className="mt-4 h-4 w-3/4 rounded-full bg-linen-deep/60" />
                <div className="mt-2 h-3.5 w-1/3 rounded-full bg-linen-deep/60" />
              </li>
            ))}
          </ul>
        ) : null}

        {!isLoading && !error && products.length === 0 ? (
          <Container>
            <div className="rounded-md border border-hairline px-6 py-14 text-center">
              <MaterialIcon name="local_florist" className="text-4xl text-ink/25" />
              <p className="mt-3 text-[0.9375rem] text-ink">Shop đang cập nhật mẫu hoa mới.</p>
              <Link to="/shop" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-petal underline underline-offset-4">
                Xem toàn bộ cửa hàng
              </Link>
            </div>
          </Container>
        ) : null}

        {showRail ? (
          <ul ref={railRef} onScroll={measure} aria-label={title} className={RAIL_CLASS}>
            {products.map((product) => (
              <li key={product.id} className={ITEM_CLASS}>
                <ProductCard
                  product={product}
                  sizes="(min-width: 1024px) 296px, (min-width: 640px) 256px, 68vw"
                />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Section>
  )
}

export default BestsellersSection

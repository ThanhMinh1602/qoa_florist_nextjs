import { useMemo, useState } from 'react'
import SiteFooter from '../../../components/common/SiteFooter'
import SiteHeader from '../../../components/common/SiteHeader'
import { useCatalog, useLandingSettings } from '../../../hooks/swr'
import { resolveHeroBanners, resolvePromoBanners } from '../banners'
import BestsellersSection from '../components/BestsellersSection'
import CategoryTilesSection from '../components/CategoryTilesSection'
import FinalCtaSection from '../components/FinalCtaSection'
import GallerySection from '../components/GallerySection'
import HeroBannerSlider from '../components/HeroBannerSlider'
import HowToOrderSection from '../components/HowToOrderSection'
import OccasionMarquee from '../components/OccasionMarquee'
import OccasionsSection from '../components/OccasionsSection'
import PromoBannersSection from '../components/PromoBannersSection'
import QrShowcaseSection from '../components/QrShowcaseSection'
import PriceTiersSection from '../components/priceTiers/PriceTiersSection'

const HERO_HEIGHT = 'h-[max(32rem,72svh)] md:h-[max(36rem,78svh)] lg:h-[max(40rem,90svh)]'

/** Trang chủ "Atelier hoa". Banner, thông báo, mức giá, chữ các section lấy từ Cài đặt; ảnh gallery/danh mục từ sản phẩm thật. */
function LandingPage() {
  const { settings, banners, promoBanners, announcement, heroImages, heroAutoPlayMs, priceTiers, copy } = useLandingSettings()
  const {
    products: catalogProducts,
    isLoading: productsLoading,
    error: catalogError,
  } = useCatalog({ sort: 'popular', page: 1, limit: 24 })
  const [heroTone, setHeroTone] = useState('dark')

  const products = useMemo(
    () => [...(catalogProducts || [])].sort((a, b) => Number(b.soldCount || 0) - Number(a.soldCount || 0)),
    [catalogProducts],
  )
  const withPhotos = useMemo(() => products.filter((product) => product.mainImage), [products])
  // Slide mặc định: ảnh hero đứng đầu nên hiện ngay; ảnh sản phẩm về sau chỉ thêm slide phía sau (không nhảy ảnh đầu)
  const slides = useMemo(
    () => (settings ? resolveHeroBanners({ banners, heroImages, products: withPhotos, copy }) : []),
    [settings, banners, heroImages, withPhotos, copy],
  )
  const promos = useMemo(
    () => resolvePromoBanners({ promoBanners, heroImages, products: withPhotos }),
    [promoBanners, heroImages, withPhotos],
  )

  return (
    <div className="public-ui relative min-h-dvh overflow-x-clip">
      <SiteHeader variant="hero" heroTone={heroTone} announcement={announcement} />

      <main>
        {slides.length ? (
          <HeroBannerSlider slides={slides} autoPlayMs={heroAutoPlayMs} onThemeChange={setHeroTone} className={HERO_HEIGHT} />
        ) : (
          <div aria-hidden="true" className={['grain bg-ink', HERO_HEIGHT].join(' ')} />
        )}
        <OccasionMarquee />
        <CategoryTilesSection products={withPhotos} isLoading={productsLoading} />
        <BestsellersSection
          index={null}
          title={copy.featuredTitle}
          products={products.slice(0, 10)}
          isLoading={productsLoading}
          error={catalogError?.message || ''}
        />
        <GallerySection products={withPhotos} />
        <OccasionsSection />
        <PromoBannersSection promos={promos} />
        <QrShowcaseSection copy={copy} />
        <PriceTiersSection index={null} priceTiers={priceTiers} title={copy.priceTiersTitle} />
        <HowToOrderSection index={null} />
        <FinalCtaSection />
      </main>

      <SiteFooter />
    </div>
  )
}

export default LandingPage

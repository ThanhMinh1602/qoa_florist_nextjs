import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import SiteFooter from '../../../components/common/SiteFooter'
import SiteHeader from '../../../components/common/SiteHeader'
import { useCatalog, useLandingSettings } from '../../../hooks/swr'
import BestsellersSection from '../components/BestsellersSection'
import FinalCtaSection from '../components/FinalCtaSection'
import HowToOrderSection from '../components/HowToOrderSection'
import LandingHeroCarousel from '../components/LandingHeroCarousel'
import OccasionMarquee from '../components/OccasionMarquee'
import OccasionsSection from '../components/OccasionsSection'
import QrShowcaseSection from '../components/QrShowcaseSection'
import PriceTiersSection from '../components/priceTiers/PriceTiersSection'

/** Trang chủ "Atelier hoa". Nội dung chữ/ảnh lấy từ Cài đặt (banner, section, mức giá, footer). */
function LandingPage() {
  const navigate = useNavigate()
  const { heroImages, heroAutoPlayMs, priceTiers, copy } = useLandingSettings()
  const {
    products: catalogProducts,
    isLoading: productsLoading,
    error: catalogError,
  } = useCatalog({ sort: 'popular', page: 1, limit: 10 })
  const products = useMemo(
    () => [...(catalogProducts || [])].sort((a, b) => Number(b.soldCount || 0) - Number(a.soldCount || 0)),
    [catalogProducts],
  )

  return (
    <div className="public-ui relative min-h-dvh overflow-x-clip">
      <SiteHeader variant="hero" />

      <main>
        <LandingHeroCarousel
          images={heroImages}
          autoPlayMs={heroAutoPlayMs}
          title={copy.heroTitle}
          subtitle={copy.heroSubtitle}
          ctaPrimary={copy.heroCtaPrimary}
          ctaSecondary={copy.heroCtaSecondary}
          onExplore={() => navigate('/shop')}
          onCustom={() => navigate('/shop/card')}
        />
        <OccasionMarquee />
        <OccasionsSection />
        <BestsellersSection
          index="02"
          title={copy.featuredTitle}
          products={products}
          isLoading={productsLoading}
          error={catalogError?.message || ''}
        />
        <QrShowcaseSection index="03" copy={copy} />
        <PriceTiersSection index="04" priceTiers={priceTiers} title={copy.priceTiersTitle} />
        <HowToOrderSection index="05" />
        <FinalCtaSection />
      </main>

      <SiteFooter />
    </div>
  )
}

export default LandingPage

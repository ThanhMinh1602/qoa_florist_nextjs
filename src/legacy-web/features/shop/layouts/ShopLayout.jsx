import { useEffect, useLayoutEffect } from 'react'
import { MotionConfig } from 'framer-motion'
import { useLocation, useNavigationType } from 'react-router-dom'
import SiteFooter from '../../../components/common/SiteFooter'
import SiteHeader from '../../../components/common/SiteHeader'
import AnimatedOutlet from '../../../components/motion/AnimatedOutlet'

// scrollY theo từng mục lịch sử: Back/Forward trả về đúng chỗ đang xem, điều hướng mới luôn lên đầu trang.
const scrollByKey = new Map()

function ShopLayout() {
  const location = useLocation()
  const navType = useNavigationType()

  useEffect(() => {
    const key = location.key
    const onScroll = () => scrollByKey.set(key, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.key])

  useLayoutEffect(() => {
    const saved = navType === 'POP' ? scrollByKey.get(location.key) : undefined
    window.scrollTo({ top: saved ?? 0, left: 0, behavior: 'auto' })
    if (!saved) return undefined
    // Nội dung (nhiều trang sản phẩm) dựng xong muộn hơn một nhịp → thử lại vài lần.
    const timers = [60, 200, 500].map((ms) =>
      window.setTimeout(() => window.scrollTo({ top: saved, left: 0, behavior: 'auto' }), ms),
    )
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [location.pathname, location.key, navType])

  return (
    // reducedMotion="user": người bật "giảm chuyển động" không còn thấy layout/transform animation.
    <MotionConfig reducedMotion="user">
      {/* overflow-x-clip (không phải hidden) để position: sticky bên trong vẫn bám theo cửa sổ. */}
      <div className="public-ui relative min-h-dvh overflow-x-clip">
        <SiteHeader
          variant="page"
          activeId={location.pathname.startsWith('/shop/card') ? 'custom-card' : 'products'}
        />

        <main className="pt-[calc(var(--site-header-h)+env(safe-area-inset-top))]">
          <AnimatedOutlet variant="shop" />
        </main>

        <SiteFooter />
      </div>
    </MotionConfig>
  )
}

export default ShopLayout

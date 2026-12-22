import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useLocation } from 'react-router-dom'
import { logoSrc } from './BrandLogo'
import MaterialIcon from './MaterialIcon'
import { useScrollLock } from '../../hooks/useScrollLock'
import { useFocusTrap } from '../ui/useFocusTrap'
import { Container } from '../public/layout'
import { PrimaryCTA, SecondaryCTA } from '../public/CTA'
import { useShopContact } from '../public/contact'
import { atelierEase } from '../public/motion'
import AnnouncementBar from '../public/AnnouncementBar'
import WishlistDrawer from '../../features/shop/components/WishlistDrawer'
import { useWishlist } from '../../features/shop/hooks/useWishlist'

/** Chiều cao header từ lg (px) — mobile 56px. Khớp --site-header-h trong globals.css. */
export const NAV_OFFSET = 72

/** hash: id phần tử để cuộn tới (Dịp tặng ở trang chủ, Liên hệ ở footer mọi trang) */
export const SITE_NAV_ITEMS = [
  { id: 'collection', label: 'Bộ sưu tập', to: '/shop' },
  { id: 'qr', label: 'Thiệp QR 3D', to: '/shop/card' },
  { id: 'occasions', label: 'Dịp tặng', to: '/#dip-tang', hash: 'dip-tang' },
  { id: 'contact', label: 'Liên hệ', to: '#lien-he', hash: 'lien-he', local: true },
]

// activeId cũ từ ShopLayout
const LEGACY_ACTIVE = { products: 'collection', 'custom-card': 'qr', featured: 'collection', home: null }

function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return false
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  return true
}

function useScrolled(threshold = 12) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    let frame = 0
    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setScrolled(window.scrollY > threshold))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
    }
  }, [threshold])
  return scrolled
}

/** Trên trang chủ: link "Dịp tặng" sáng khi section #dip-tang đang chiếm giữa màn hình */
function useOccasionsInView(enabled) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    if (!enabled) return undefined
    let observer
    // section có thể render sau (lazy) — thử lại ngắn
    const timer = window.setTimeout(() => {
      const el = document.getElementById('dip-tang')
      if (!el) return
      observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
        rootMargin: '-45% 0px -45% 0px',
      })
      observer.observe(el)
    }, 300)
    return () => {
      window.clearTimeout(timer)
      observer?.disconnect()
      setInView(false)
    }
  }, [enabled])
  return inView
}

function MenuGlyph({ open }) {
  return (
    <span aria-hidden="true" className="relative block h-3 w-5">
      <span
        className={[
          'absolute left-0 h-px w-5 bg-current transition-transform duration-300 ease-atelier',
          open ? 'top-1.5 rotate-45' : 'top-0',
        ].join(' ')}
      />
      <span
        className={[
          'absolute left-0 h-px bg-current transition-[transform,width] duration-300 ease-atelier',
          open ? 'top-1.5 w-5 -rotate-45' : 'top-3 w-3.5',
        ].join(' ')}
      />
    </span>
  )
}

/**
 * Header public "Atelier hoa": trong suốt ở đỉnh trang → kính mờ + gạch mảnh khi cuộn.
 * Mobile/iPad dọc (< lg): menu toàn màn hình, link xếp lần lượt.
 * variant="hero" (trang chủ): nằm đè lên banner tràn viền — chữ sáng khi banner tối (`heroTone="dark"`), thành kính mờ khi cuộn.
 * `announcement` ({ text, link, active }): dải thông báo phía trên, thu gọn khi cuộn / khi khách đóng.
 * @param {{ variant?: 'hero' | 'page', heroTone?: 'dark' | 'light', announcement?: object, activeId?: string }} props
 */
function SiteHeader({ activeId, variant = 'page', heroTone = 'dark', announcement }) {
  const location = useLocation()
  const contact = useShopContact()
  const scrolled = useScrolled()
  const [menuOpen, setMenuOpen] = useState(false)
  const sheetRef = useRef(null)
  const isHome = location.pathname === '/'
  const occasionsInView = useOccasionsInView(isHome)
  const wishlist = useWishlist()

  // Đè lên banner tối, chưa cuộn → chữ màu giấy
  const onDark = variant === 'hero' && heroTone !== 'light' && !scrolled
  const ink = onDark ? 'text-paper' : 'text-ink'

  useScrollLock(menuOpen)
  useFocusTrap(sheetRef, menuOpen)

  const mappedActive = activeId in LEGACY_ACTIVE ? LEGACY_ACTIVE[activeId] : activeId
  const active =
    mappedActive ||
    (location.pathname.startsWith('/shop/card')
      ? 'qr'
      : location.pathname.startsWith('/shop')
        ? 'collection'
        : isHome && occasionsInView
          ? 'occasions'
          : null)

  // Đổi trang → đóng menu
  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  // Vào trang chủ kèm #hash (từ trang khác) → cuộn tới section sau khi nội dung render; thử lại 1 lần vì ảnh/data làm lệch vị trí
  useEffect(() => {
    if (!isHome || !location.hash) return undefined
    const id = decodeURIComponent(location.hash.slice(1))
    const first = window.setTimeout(() => scrollToId(id), 80)
    const second = window.setTimeout(() => scrollToId(id), 700)
    return () => {
      window.clearTimeout(first)
      window.clearTimeout(second)
    }
  }, [isHome, location.hash, location.key])

  const handleNavClick = useCallback(
    (event, item) => {
      const wasOpen = menuOpen
      setMenuOpen(false)
      if (!item.hash) return
      // Liên hệ: footer có trên mọi trang. Dịp tặng: chỉ cuộn tại chỗ khi đang ở trang chủ, còn lại để Link điều hướng.
      if (item.local || isHome) {
        event.preventDefault()
        // menu vừa đóng: đợi khoá cuộn nhả (body hết position:fixed) rồi mới cuộn
        window.setTimeout(() => scrollToId(item.hash), wasOpen ? 60 : 0)
      }
    },
    [isHome, menuOpen],
  )

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)]">
        {announcement?.active && announcement.text ? <AnnouncementBar announcement={announcement} collapsed={scrolled} /> : null}
        <div
          aria-hidden="true"
          className={[
            'site-header-bg pointer-events-none absolute inset-0 transition-opacity duration-500',
            scrolled ? 'opacity-100' : 'opacity-0',
          ].join(' ')}
        />
        <Container size="wide" className={['relative flex h-(--site-header-h) items-center gap-2 transition-colors duration-500 sm:gap-3', ink].join(' ')}>
          <Link to="/" className="-ml-1 flex min-h-11 shrink-0 items-center gap-2.5 rounded-full px-1" aria-label={`${contact.brand} — trang chủ`}>
            <img
              src={logoSrc}
              alt=""
              className={[
                'h-8 w-8 rounded-full object-cover ring-1 ring-ink/10 transition-transform duration-500 ease-atelier lg:h-9 lg:w-9',
                scrolled ? 'scale-90' : 'scale-100',
              ].join(' ')}
            />
            <span className="font-editorial hidden text-[1.125rem] leading-none tracking-[-0.01em] min-[385px]:inline sm:text-[1.25rem] lg:text-[1.375rem]">
              {contact.brand}
            </span>
          </Link>

          <nav aria-label="Điều hướng chính" className="mx-auto hidden lg:block">
            <ul className="flex items-center gap-1">
              {SITE_NAV_ITEMS.map((item) => {
                const isActive = active === item.id
                return (
                  <li key={item.id}>
                    <Link
                      to={item.to}
                      onClick={(event) => handleNavClick(event, item)}
                      aria-current={isActive ? 'page' : undefined}
                      className={[
                        'group relative inline-flex h-11 items-center px-3.5 text-[0.9375rem] transition-colors duration-300',
                        isActive ? '' : 'opacity-75 hover:opacity-100',
                      ].join(' ')}
                    >
                      {item.label}
                      <span
                        aria-hidden="true"
                        className={[
                          'absolute inset-x-3.5 bottom-2 h-px origin-left bg-current transition-transform duration-500 ease-atelier',
                          isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100',
                        ].join(' ')}
                      />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <button
              type="button"
              onClick={wishlist.open}
              aria-label={wishlist.count ? `Đã thích, ${wishlist.count} mẫu` : 'Đã thích'}
              className={['relative flex h-11 w-11 items-center justify-center rounded-full transition-colors', onDark ? 'hover:bg-paper/10' : 'hover:bg-ink/[0.05]'].join(' ')}
            >
              <MaterialIcon name="favorite" filled={wishlist.count > 0} className={['text-[1.375rem]', wishlist.count ? (onDark ? 'text-petal-soft' : 'text-petal') : ''].join(' ')} />
              {wishlist.count ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-ink px-1 font-num text-[0.6875rem] leading-none font-medium text-paper"
                >
                  {wishlist.count > 99 ? '99+' : wishlist.count}
                </span>
              ) : null}
            </button>
            <PrimaryCTA size="sm" tone={onDark ? 'paper' : 'ink'} href={contact.messengerHref} onClick={contact.onMessengerClick} className="ml-1 px-4 sm:px-5">
              Đặt hoa
            </PrimaryCTA>
            <button
              type="button"
              className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full lg:hidden"
              aria-label="Mở menu"
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              onClick={() => setMenuOpen(true)}
            >
              <MenuGlyph open={false} />
            </button>
          </div>
        </Container>
      </header>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            key="site-menu"
            id="site-menu"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            tabIndex={-1}
            className="public-ui fixed inset-0 z-[60] flex flex-col overflow-y-auto pt-[env(safe-area-inset-top)] pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none lg:hidden"
            data-scroll-lock-scrollable
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.3 } }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            <Container size="wide" className="flex h-(--site-header-h) shrink-0 items-center justify-between">
              <span className="font-editorial pl-1 text-[1.25rem] leading-none text-ink">{contact.brand}</span>
              <button
                type="button"
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ink"
                aria-label="Đóng menu"
                onClick={() => setMenuOpen(false)}
              >
                <MenuGlyph open />
              </button>
            </Container>

            <Container as="nav" size="wide" aria-label="Điều hướng" className="flex flex-1 flex-col justify-center py-8">
              <motion.ul
                className="border-t border-hairline"
                initial="hidden"
                animate="show"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.08 } } }}
              >
                {SITE_NAV_ITEMS.map((item) => (
                  <motion.li
                    key={item.id}
                    className="border-b border-hairline"
                    variants={{
                      hidden: { opacity: 0, y: 28 },
                      show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: atelierEase } },
                    }}
                  >
                    <Link
                      to={item.to}
                      onClick={(event) => handleNavClick(event, item)}
                      aria-current={active === item.id ? 'page' : undefined}
                      className="font-editorial flex min-h-16 items-center justify-between gap-4 py-3 text-[clamp(2rem,1.4rem+3vw,3rem)] leading-tight text-ink"
                    >
                      {item.label}
                      <span
                        aria-hidden="true"
                        className={['h-2 w-2 shrink-0 rounded-full bg-petal transition-opacity', active === item.id ? 'opacity-100' : 'opacity-0'].join(' ')}
                      />
                    </Link>
                  </motion.li>
                ))}
              </motion.ul>
            </Container>

            <Container size="wide" className="shrink-0">
              <motion.div
                className="grid gap-3 sm:grid-cols-2"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: atelierEase, delay: 0.32 } }}
              >
                <PrimaryCTA block size="lg" icon="chat" href={contact.messengerHref} onClick={contact.onMessengerClick} magnetic={false}>
                  Đặt hoa qua Messenger
                </PrimaryCTA>
                {contact.zaloHref ? (
                  <SecondaryCTA block size="lg" href={contact.zaloHref} external magnetic={false}>
                    Chat Zalo {contact.zaloLabel}
                  </SecondaryCTA>
                ) : null}
              </motion.div>
            </Container>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Một ngăn "Đã thích" cho mọi trang public (portal ra body) — ShopLayout không mount thêm */}
      <WishlistDrawer />
    </>
  )
}

export default SiteHeader

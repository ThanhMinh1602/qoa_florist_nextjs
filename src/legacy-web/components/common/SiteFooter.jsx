import { Link } from 'react-router-dom'
import { logoSrc } from './BrandLogo'
import { Container } from '../public/layout'
import { Reveal } from '../public/Reveal'
import { useShopContact } from '../public/contact'
import { version as appVersion } from '../../../../package.json'

const EXPLORE_LINKS = [
  { label: 'Bộ sưu tập', to: '/shop' },
  { label: 'Bán chạy', to: '/shop?sort=popular' },
  { label: 'Thiệp QR 3D', to: '/shop/card' },
  { label: 'Dịp tặng', to: '/#dip-tang' },
]

const linkClass =
  'inline-flex min-h-11 items-center text-[0.9375rem] text-paper/80 underline-offset-4 transition-colors hover:text-paper hover:underline'

/** Footer public: nền mực, liên hệ lấy từ Cài đặt > Footer (brand, tagline, email, Zalo). id="lien-he" cho link "Liên hệ". */
function SiteFooter() {
  const contact = useShopContact()
  const year = new Date().getFullYear()

  return (
    <footer id="lien-he" className="grain relative scroll-mt-(--site-header-h) overflow-hidden bg-ink text-paper">
      <Container className="pt-16 pb-12 sm:pt-20 lg:pt-28 lg:pb-16">
        <div className="grid gap-12 md:grid-cols-12 md:gap-8">
          <Reveal className="md:col-span-12 lg:col-span-6">
            <div className="flex items-center gap-3">
              <img src={logoSrc} alt="" className="h-11 w-11 rounded-full object-cover ring-1 ring-paper/20" />
              <p className="font-editorial text-[1.375rem] leading-none">{contact.brand}</p>
            </div>
            <p className="font-editorial mt-7 max-w-xl text-[clamp(1.625rem,1.3rem+1.3vw,2.375rem)] leading-[1.2] text-balance text-paper">
              {contact.tagline}
            </p>
          </Reveal>

          <nav aria-label="Khám phá" className="md:col-span-5 lg:col-span-2 lg:col-start-8">
            <h2 className="text-sm text-paper/60">Khám phá</h2>
            <ul className="mt-3">
              {EXPLORE_LINKS.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:col-span-7 lg:col-span-3">
            <h2 className="text-sm text-paper/60">Liên hệ</h2>
            <ul className="mt-3">
              {contact.zaloHref ? (
                <li>
                  <a href={contact.zaloHref} target="_blank" rel="noreferrer" className={linkClass}>
                    Zalo <span className="ml-2 font-num">{contact.zaloLabel}</span>
                  </a>
                </li>
              ) : null}
              {contact.email ? (
                <li>
                  <a href={`mailto:${contact.email}`} className={`${linkClass} break-all`}>
                    {contact.email}
                  </a>
                </li>
              ) : null}
              {contact.messengerHref ? (
                <li>
                  <a href={contact.messengerHref} onClick={contact.onMessengerClick} className={linkClass}>
                    Messenger
                  </a>
                </li>
              ) : null}
              {contact.facebookUrl ? (
                <li>
                  <a href={contact.facebookUrl} target="_blank" rel="noreferrer" className={linkClass}>
                    Trang Facebook
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      </Container>

      {/* Chữ thương hiệu cỡ lớn, cắt mép dưới — thuần trang trí */}
      <div aria-hidden="true" className="pointer-events-none overflow-hidden select-none">
        <p className="font-editorial translate-y-[0.18em] text-center text-[clamp(4.5rem,16.5vw,17rem)] leading-[0.9] whitespace-nowrap text-paper/[0.07]">
          {contact.brand}
        </p>
      </div>

      <div className="relative border-t border-paper/12">
        <Container className="flex flex-col gap-1 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs text-paper/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {contact.brand}. {contact.copyright}
          </p>
          <p className="font-num">v{appVersion}</p>
        </Container>
      </div>
    </footer>
  )
}

export default SiteFooter

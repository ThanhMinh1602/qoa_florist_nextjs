/**
 * Trang 404 public. Không dùng hook/framer → dùng được cả ở server component (src/app/not-found.jsx)
 * lẫn route '*' của SPA (App.jsx). Link do nơi gọi truyền vào: linkAs + linkProp ('href' | 'to').
 */
export function NotFoundView({ linkAs: LinkTag = 'a', linkProp = 'href' }) {
  const link = (target) => ({ [linkProp]: target })
  return (
    <main className="public-ui relative flex min-h-dvh flex-col overflow-hidden">
      <div className="mx-auto flex h-(--site-header-h) w-full max-w-[84rem] items-center px-(--public-gutter) pt-[env(safe-area-inset-top)] box-content">
        <LinkTag {...link('/')} className="flex min-h-11 items-center gap-2.5 rounded-full">
          <img src="/logo.jpg" alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover ring-1 ring-ink/10" />
          <span className="font-editorial text-[1.25rem] leading-none text-ink">QOA Florist</span>
        </LinkTag>
      </div>
      <div className="mx-auto grid w-full max-w-[84rem] flex-1 items-center gap-10 px-(--public-gutter) pt-6 pb-[max(3rem,env(safe-area-inset-bottom))] md:grid-cols-12">
        <div className="fade-rise md:order-2 md:col-span-5 md:col-start-8">
          <div className="relative mx-auto aspect-[4/5] w-[min(62vw,20rem)] rounded-t-full border border-hairline bg-linen md:w-full md:max-w-sm">
            <svg viewBox="0 0 200 250" className="absolute inset-0 h-full w-full text-ink" fill="none" aria-hidden="true">
              <path
                pathLength="1"
                className="stem-draw"
                d="M100 236 C 98 200, 104 170, 98 140 C 92 112, 70 98, 74 74 C 77 56, 96 52, 102 64"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                pathLength="1"
                className="stem-draw"
                d="M99 176 C 112 166, 130 166, 136 152 C 124 150, 108 158, 99 176 Z"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <circle cx="104" cy="66" r="9" className="fill-petal fade-rise" style={{ animationDelay: '1.6s' }} />
              <circle cx="118" cy="214" r="3.5" className="fill-petal/60 fade-rise" style={{ animationDelay: '2s' }} />
            </svg>
          </div>
        </div>

        <div className="md:order-1 md:col-span-7">
          <p className="fade-rise flex items-center gap-3 text-sm font-medium text-ink-muted">
            <span className="font-editorial text-base text-petal tabular-nums">404</span>
            <span aria-hidden="true" className="h-px w-8 bg-current opacity-40" />
            <span>Không tìm thấy trang</span>
          </p>
          <h1 className="fade-rise font-editorial mt-6 text-hero text-balance text-ink" style={{ animationDelay: '0.1s' }}>
            Trang này không còn ở đây.
          </h1>
          <p className="fade-rise mt-5 max-w-md text-lede text-ink-muted" style={{ animationDelay: '0.2s' }}>
            Đường dẫn có thể đã đổi hoặc bị gõ nhầm. Hoa và thiệp vẫn ở chỗ cũ.
          </p>
          <div className="fade-rise mt-9 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: '0.3s' }}>
            <LinkTag
              {...link('/')}
              className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 text-[0.9375rem] font-medium text-paper transition-colors duration-300 hover:bg-petal-deep"
            >
              Về trang chủ
            </LinkTag>
            <LinkTag
              {...link('/shop')}
              className="inline-flex h-12 items-center justify-center rounded-full border border-ink/25 px-6 text-[0.9375rem] font-medium text-ink transition-colors duration-300 hover:border-ink"
            >
              Xem bộ sưu tập
            </LinkTag>
          </div>
        </div>
      </div>
    </main>
  )
}

export default NotFoundView

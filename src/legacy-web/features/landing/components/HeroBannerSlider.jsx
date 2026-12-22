import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Container } from '../../../components/public/layout'
import { PrimaryCTA, SecondaryCTA } from '../../../components/public/CTA'
import { atelierEase } from '../../../components/public/motion'
import { splitLines } from '../../../constants/landingCopy'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'
import { linkKind } from '../banners'

const pad = (n) => String(n).padStart(2, '0')
const WIDTHS = [640, 960, 1280, 1600, 2000, 2400]
// Mỗi slide zoom về một góc khác nhau — nhịp Ken Burns không lặp
const ORIGINS = ['50% 45%', '30% 60%', '70% 40%', '45% 70%']

const ALIGN = {
  left: 'items-start text-left',
  center: 'items-center text-center',
  right: 'items-end text-right',
}

// Thêm lớp tối/sáng phía có chữ để chữ luôn đọc được trên ảnh sáng
const SIDE_SCRIM = {
  left: { dark: 'bg-[linear-gradient(to_right,rgb(30_17_11/0.55),rgb(30_17_11/0)_60%)]', light: 'bg-[linear-gradient(to_right,rgb(250_247_242/0.75),rgb(250_247_242/0)_60%)]' },
  right: { dark: 'bg-[linear-gradient(to_left,rgb(30_17_11/0.55),rgb(30_17_11/0)_60%)]', light: 'bg-[linear-gradient(to_left,rgb(250_247_242/0.75),rgb(250_247_242/0)_60%)]' },
  center: { dark: 'bg-[radial-gradient(ellipse_at_50%_70%,rgb(30_17_11/0.45),rgb(30_17_11/0)_65%)]', light: 'bg-[radial-gradient(ellipse_at_50%_70%,rgb(250_247_242/0.6),rgb(250_247_242/0)_65%)]' },
}

const SCRIM = {
  dark: 'bg-[linear-gradient(to_top,rgb(30_17_11/0.82)_0%,rgb(30_17_11/0.42)_38%,rgb(30_17_11/0)_68%),linear-gradient(to_bottom,rgb(30_17_11/0.5)_0%,rgb(30_17_11/0)_26%)]',
  light: 'bg-[linear-gradient(to_top,rgb(250_247_242/0.92)_0%,rgb(250_247_242/0.55)_40%,rgb(250_247_242/0)_70%),linear-gradient(to_bottom,rgb(250_247_242/0.7)_0%,rgb(250_247_242/0)_24%)]',
}

function scrollToHash(link) {
  const el = document.getElementById(link.slice(1))
  if (!el) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

/** Nút banner theo kiểu link: /route → Link, #id → cuộn, http → tab mới. Link rỗng/không hợp lệ → không hiện nút. */
function BannerCta({ primary, text, link, tone, preview }) {
  const kind = linkKind(link)
  if (!text || kind === 'none') return null
  const Cta = primary ? PrimaryCTA : SecondaryCTA
  // Điện thoại: nút cỡ vừa, tự xuống dòng (không kéo full-width chiếm hết banner); khung rộng: nút lớn
  const common = { tone, size: 'md', className: '@3xl:h-14 @3xl:px-8 @3xl:text-base', magnetic: !preview }
  if (preview) return <Cta {...common} tabIndex={-1} aria-hidden>{text}</Cta>
  if (kind === 'route') return <Cta {...common} to={link}>{text}</Cta>
  if (kind === 'external') return <Cta {...common} href={link} external>{text}</Cta>
  return (
    <Cta
      {...common}
      href={link}
      onClick={(event) => {
        event.preventDefault()
        scrollToHash(link)
      }}
    >
      {text}
    </Cta>
  )
}

const rise = (delay, animate) =>
  animate
    ? {
        initial: { opacity: 0, y: 22 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.9, ease: atelierEase, delay },
      }
    : {}

function SlideText({ slide, isFirst, animate, preview, arch }) {
  const dark = slide.theme !== 'light'
  const tone = dark ? 'paper' : 'ink'
  const lines = splitLines(slide.title)
  const TitleTag = isFirst && !preview ? 'h1' : 'h2'
  const MotionTitle = motion[TitleTag]

  return (
    <div className={['flex max-w-[44rem] flex-col', arch ? '@5xl:max-w-[50cqi]' : '', ALIGN[slide.align] ?? ALIGN.left, slide.align === 'center' ? 'mx-auto' : slide.align === 'right' ? 'ml-auto' : ''].join(' ')}>
      {slide.eyebrow ? (
        <motion.p
          className={['flex items-center gap-2.5 text-[0.9375rem] font-medium', dark ? 'text-paper/85' : 'text-ink-muted'].join(' ')}
          {...rise(0.1, animate)}
        >
          <span aria-hidden="true" className={['h-px w-8', dark ? 'bg-paper/60' : 'bg-ink/40'].join(' ')} />
          {slide.eyebrow}
        </motion.p>
      ) : null}
      {lines.length ? (
        <MotionTitle
          className={[
            'font-editorial mt-4 text-[clamp(2.375rem,1.1rem+6.2cqi,6rem)] leading-[1.06] tracking-[-0.025em] text-balance',
            dark ? 'text-paper' : 'text-ink',
          ].join(' ')}
          initial={animate ? 'hidden' : false}
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: 0.18 } } }}
        >
          {lines.map((line, i) => (
            // mặt nạ cao hơn dòng chữ để dấu tiếng Việt và chân chữ không bị cắt
            <span key={`${line}-${i}`} className="-mt-[0.14em] -mb-[0.18em] block overflow-hidden pt-[0.14em] pb-[0.18em]">
              <motion.span
                className="block"
                variants={{ hidden: { y: '110%' }, show: { y: '0%', transition: { duration: 1.1, ease: atelierEase } } }}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </MotionTitle>
      ) : null}
      {slide.subtitle ? (
        <motion.p
          className={[
            'mt-4 line-clamp-3 max-w-[34rem] text-[clamp(0.9375rem,0.85rem+0.45cqi,1.1875rem)] leading-relaxed @3xl:mt-5',
            dark ? 'text-paper/85' : 'text-ink-muted',
          ].join(' ')}
          {...rise(0.55, animate)}
        >
          {slide.subtitle}
        </motion.p>
      ) : null}
      <motion.div
        className={['mt-6 flex flex-wrap gap-2.5 @3xl:mt-8 @3xl:gap-3', slide.align === 'center' ? 'justify-center' : slide.align === 'right' ? 'justify-end' : ''].join(' ')}
        {...rise(0.72, animate)}
      >
        <BannerCta primary text={slide.ctaText} link={slide.ctaLink} tone={tone} preview={preview} />
        <BannerCta text={slide.ctaText2} link={slide.ctaLink2} tone={tone} preview={preview} />
      </motion.div>
    </div>
  )
}

/**
 * Slider banner đầu trang chủ — tràn viền, Ken Burns, chữ trồi lên theo từng slide, thanh tiến trình là bộ đếm giờ
 * (animation CSS: dừng khi hover / tab ẩn / bấm tạm dừng). Vuốt ngang trên cảm ứng. Giảm chuyển động: không tự chạy, không zoom.
 * `preview` (admin): khung do cha quyết định cỡ, `device="phone"` dùng ảnh mobile. Bố cục theo container query nên preview khớp thật.
 */
function HeroBannerSlider({
  slides = [],
  autoPlayMs = 6000,
  preview = false,
  device = 'desktop',
  focusIndex,
  onThemeChange,
  className = '',
}) {
  const count = slides.length
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [tabHidden, setTabHidden] = useState(false)
  const reduceMotion = useReducedMotion()
  const pointerRef = useRef(null)
  const safeIndex = count ? Math.min(index, count - 1) : 0
  const current = slides[safeIndex]
  const animate = !reduceMotion
  const autoPlay = count > 1 && !reduceMotion
  const paused = !autoPlay || hovered || userPaused || tabHidden

  const go = useCallback((next) => setIndex(() => (count ? (next + count) % count : 0)), [count])

  useEffect(() => {
    if (Number.isInteger(focusIndex) && focusIndex >= 0) setIndex(focusIndex)
  }, [focusIndex])

  useEffect(() => {
    onThemeChange?.(current?.theme === 'light' ? 'light' : 'dark')
  }, [current?.theme, onThemeChange])

  useEffect(() => {
    const update = () => setTabHidden(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  function onPointerDown(event) {
    if (event.pointerType === 'mouse') return
    pointerRef.current = { x: event.clientX, y: event.clientY }
  }

  function onPointerUp(event) {
    const start = pointerRef.current
    pointerRef.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) go(safeIndex + (dx < 0 ? 1 : -1))
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowRight') go(safeIndex + 1)
    else if (event.key === 'ArrowLeft') go(safeIndex - 1)
  }

  if (!count) {
    // Chưa có ảnh nào: nền mực + hoa vẽ, vẫn giữ chiều cao để header nổi đúng chỗ
    return (
      <section aria-label="Banner" className={['@container relative isolate grain bg-ink', className].join(' ')}>
        <div className="flex h-full items-center justify-center">
          <MaterialIcon name="local_florist" className="text-7xl text-paper/20" />
        </div>
      </section>
    )
  }

  const darkControls = current?.theme !== 'light'
  const phone = preview && device === 'phone'

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Banner nổi bật"
      className={['@container relative isolate touch-pan-y overflow-hidden bg-ink select-none', className].join(' ')}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (pointerRef.current = null)}
      onKeyDown={onKeyDown}
    >
      {slides.map((slide, i) => {
        const isActive = i === safeIndex
        const src = (phone && slide.mobileImage?.url) || slide.image.url
        const arch = slide.frame === 'arch' && !(phone && slide.mobileImage?.url)
        return (
          <div
            key={slide.id || i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${count}`}
            aria-hidden={!isActive}
            inert={!isActive || undefined}
            className={[
              'hero-slide absolute inset-0',
              isActive ? 'z-[1] opacity-100' : 'z-0 opacity-0',
            ].join(' ')}
          >
            {arch ? (
              // Nền: chính ảnh đó phủ mờ + tối, để khung vòm nổi lên (chỉ từ khung ≥ 64rem; điện thoại/iPad dọc vẫn tràn viền)
              <img
                src={cloudinaryUrl(src, { width: 480 })}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 hidden h-full w-full scale-125 object-cover blur-2xl brightness-[0.55] saturate-[1.2] @5xl:block"
              />
            ) : null}
            <div
              className={[
                arch
                  ? 'h-full w-full overflow-hidden @5xl:absolute @5xl:top-[14%] @5xl:right-[7cqi] @5xl:h-[74%] @5xl:w-auto @5xl:aspect-[4/5] @5xl:rounded-t-full @5xl:shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)] @5xl:ring-1 @5xl:ring-paper/20'
                  : 'h-full w-full',
              ].join(' ')}
            >
            <div
              className={['h-full w-full', isActive && animate ? 'hero-kenburns' : ''].join(' ')}
              style={{ transformOrigin: ORIGINS[i % ORIGINS.length], animationDuration: `${autoPlayMs + 2500}ms` }}
            >
              <picture>
                {!preview && slide.mobileImage?.url ? (
                  <source media="(max-width: 767px)" srcSet={cloudinarySrcSet(slide.mobileImage.url, [480, 720, 960, 1280])} sizes="100vw" />
                ) : null}
                <img
                  src={cloudinaryUrl(src, { width: preview ? 1200 : 1600 })}
                  srcSet={preview ? undefined : cloudinarySrcSet(src, WIDTHS)}
                  sizes="100vw"
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                  // Slide đầu là LCP: tải ngay, ưu tiên cao. Các slide sau lazy.
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : 'low'}
                  decoding="async"
                />
              </picture>
            </div>
            </div>
            <div aria-hidden="true" className={['absolute inset-0', SCRIM[slide.theme === 'light' ? 'light' : 'dark']].join(' ')} />
            <div
              aria-hidden="true"
              className={['absolute inset-0', (SIDE_SCRIM[slide.align] ?? SIDE_SCRIM.left)[slide.theme === 'light' ? 'light' : 'dark']].join(' ')}
            />
            <div className="absolute inset-0 flex flex-col justify-end pb-[5.5rem] @3xl:pb-28">
              <Container size="wide">
                {isActive ? <SlideText key={`${slide.id}-${i}`} slide={slide} isFirst={i === 0} animate={animate} preview={preview} arch={arch} /> : null}
              </Container>
            </div>
          </div>
        )
      })}

      {count > 1 ? (
        <div className="absolute inset-x-0 bottom-0 z-[2] pb-[max(1.25rem,env(safe-area-inset-bottom))] @3xl:pb-9">
          <Container size="wide" className="flex items-center gap-4">
            <p className={['font-num text-sm tabular-nums', darkControls ? 'text-paper/80' : 'text-ink-muted'].join(' ')} aria-live="polite">
              <span className={darkControls ? 'text-paper' : 'text-ink'}>{pad(safeIndex + 1)}</span>
              <span className="mx-1.5 opacity-60">/</span>
              {pad(count)}
            </p>
            <div className="flex flex-1 gap-1.5 @3xl:max-w-sm">
              {slides.map((slide, i) => (
                <button
                  key={slide.id || i}
                  type="button"
                  tabIndex={preview ? -1 : undefined}
                  onClick={() => go(i)}
                  aria-label={`Banner ${i + 1}`}
                  aria-current={i === safeIndex ? 'true' : undefined}
                  className="group relative flex h-8 flex-1 items-center"
                >
                  <span className={['block h-[2px] w-full overflow-hidden rounded-full', darkControls ? 'bg-paper/30' : 'bg-ink/20'].join(' ')}>
                    <span
                      key={i === safeIndex ? `run-${safeIndex}` : 'idle'}
                      onAnimationEnd={i === safeIndex ? () => go(safeIndex + 1) : undefined}
                      className={[
                        'block h-full w-full origin-left rounded-full',
                        darkControls ? 'bg-paper' : 'bg-ink',
                        i < safeIndex ? 'scale-x-100' : i > safeIndex ? 'scale-x-0' : autoPlay ? 'hero-progress' : 'scale-x-100',
                      ].join(' ')}
                      style={i === safeIndex && autoPlay ? { animationDuration: `${autoPlayMs}ms`, animationPlayState: paused ? 'paused' : 'running' } : undefined}
                    />
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {autoPlay ? (
                <button
                  type="button"
                  tabIndex={preview ? -1 : undefined}
                  onClick={() => setUserPaused((value) => !value)}
                  aria-label={userPaused ? 'Chạy tiếp banner' : 'Tạm dừng banner'}
                  className={[
                    'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-300',
                    darkControls ? 'text-paper hover:bg-paper/15' : 'text-ink hover:bg-ink/10',
                  ].join(' ')}
                >
                  <MaterialIcon name={userPaused ? 'play_arrow' : 'pause'} className="text-xl" />
                </button>
              ) : null}
              {[
                { dir: -1, icon: 'west', label: 'Banner trước' },
                { dir: 1, icon: 'east', label: 'Banner sau' },
              ].map((btn) => (
                <button
                  key={btn.dir}
                  type="button"
                  tabIndex={preview ? -1 : undefined}
                  onClick={() => go(safeIndex + btn.dir)}
                  aria-label={btn.label}
                  className={[
                    'hidden h-12 w-12 items-center justify-center rounded-full border backdrop-blur-sm transition-colors duration-300 @3xl:flex',
                    darkControls
                      ? 'border-paper/35 text-paper hover:border-paper hover:bg-paper hover:text-ink'
                      : 'border-ink/25 text-ink hover:border-ink hover:bg-ink hover:text-paper',
                  ].join(' ')}
                >
                  <MaterialIcon name={btn.icon} className="text-lg" />
                </button>
              ))}
            </div>
          </Container>
        </div>
      ) : null}
    </section>
  )
}

export default HeroBannerSlider

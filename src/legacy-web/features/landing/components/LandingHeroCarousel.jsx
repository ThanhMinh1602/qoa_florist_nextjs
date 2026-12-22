import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { Container } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { PrimaryCTA, SecondaryCTA } from '../../../components/public/CTA'
import { Parallax } from '../../../components/public/Parallax'
import { atelierEase } from '../../../components/public/motion'
import { LANDING_COPY_DEFAULTS } from '../../../constants/landingCopy'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'

const pad = (n) => String(n).padStart(2, '0')

/**
 * Hero trang chủ — ảnh (Cài đặt > Banner) trong khung vòm, parallax + Ken Burns, chữ trồi lên khi vào trang.
 * Dùng chung Landing + preview admin (`preview`: không parallax/animation, nút không bấm được, cỡ chữ theo khung).
 * Bố cục theo container query: < 42rem xếp dọc (điện thoại), ≥ 42rem chữ trái + vòm phải.
 */
function LandingHeroCarousel({
  images = [],
  autoPlayMs = 5000,
  preview = false,
  onExplore,
  onCustom,
  title = LANDING_COPY_DEFAULTS.heroTitle,
  subtitle = LANDING_COPY_DEFAULTS.heroSubtitle,
  ctaPrimary = LANDING_COPY_DEFAULTS.heroCtaPrimary,
  ctaSecondary = LANDING_COPY_DEFAULTS.heroCtaSecondary,
}) {
  const slides = images.filter((item) => item?.url)
  const count = slides.length
  const [index, setIndex] = useState(0)
  const pauseUntilRef = useRef(0)
  const reduceMotion = useReducedMotion()
  const animate = !preview

  const go = useCallback(
    (direction) => {
      if (count < 2) return
      pauseUntilRef.current = Date.now() + Math.max(autoPlayMs, 4000)
      setIndex((current) => (current + direction + count) % count)
    },
    [autoPlayMs, count],
  )

  useEffect(() => {
    setIndex(0)
  }, [count])

  useEffect(() => {
    if (count < 2) return undefined
    const timer = window.setInterval(() => {
      if (Date.now() < pauseUntilRef.current || document.hidden) return
      setIndex((current) => (current + 1) % count)
    }, autoPlayMs)
    return () => window.clearInterval(timer)
  }, [autoPlayMs, count])

  const fadeIn = (delay) =>
    animate
      ? {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.9, ease: atelierEase, delay },
        }
      : {}

  const ctaProps = preview ? { tabIndex: -1, 'aria-hidden': true, magnetic: false } : {}

  return (
    <section
      aria-label="Giới thiệu"
      className={
        preview
          ? 'public-ui @container rounded-2xl p-5 sm:p-7'
          : 'relative pt-[calc(var(--site-header-h)+env(safe-area-inset-top)+1.75rem)] pb-16 sm:pb-20 lg:pt-[calc(var(--site-header-h)+3.5rem)] lg:pb-28'
      }
    >
      <Container size={preview ? 'default' : 'wide'} className={preview ? '!px-0' : ''}>
        <div className="@container">
          <div className="grid items-center gap-10 @2xl:grid-cols-12 @2xl:gap-8 @5xl:gap-12">
            <div className="@2xl:col-span-7 @5xl:col-span-6">
              <DisplayHeading
                as={preview ? 'p' : 'h1'}
                size={preview ? 'none' : 'hero'}
                text={title}
                reveal={animate}
                onMount
                delay={0.15}
                className={preview ? 'text-[clamp(1.75rem,7cqi,2.75rem)] leading-[1.1]' : ''}
              />
              <motion.p className="mt-6 max-w-[36rem] text-lede text-ink-muted" {...fadeIn(0.55)}>
                {subtitle}
              </motion.p>
              <motion.div
                className={['mt-9 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap', preview ? 'pointer-events-none' : ''].join(' ')}
                {...fadeIn(0.7)}
              >
                <PrimaryCTA size="lg" onClick={onExplore} className="w-full min-[420px]:w-auto" {...ctaProps}>
                  {ctaPrimary}
                </PrimaryCTA>
                <SecondaryCTA size="lg" onClick={onCustom} className="w-full min-[420px]:w-auto" {...ctaProps}>
                  {ctaSecondary}
                </SecondaryCTA>
              </motion.div>
            </div>

            <div className="@2xl:col-span-5 @5xl:col-span-6 @5xl:pl-6">
              <motion.div
                className="relative isolate mx-auto w-full max-w-[30rem] @2xl:max-w-none"
                initial={animate ? { opacity: 0, y: 32 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 1.3, ease: atelierEase, delay: 0.25 }}
              >
                {/* Vòm thứ hai lệch nhẹ, chỉ là đường mảnh — như khung cửa sổ tiệm hoa */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 translate-x-3 translate-y-3 rounded-t-full border border-hairline sm:translate-x-4 sm:translate-y-4"
                />
                <Parallax
                  strength={animate ? 36 : 0}
                  className="aspect-[4/5] max-h-[78svh] w-full rounded-t-full bg-linen-deep [transform:translateZ(0)] @2xl:max-h-none"
                >
                  {count > 0 ? (
                    slides.map((slide, slideIndex) => {
                      const isActive = slideIndex === index
                      return (
                        <div
                          key={slide.id || slide.url}
                          aria-hidden={!isActive}
                          className={[
                            'absolute inset-0 transition-opacity duration-[1200ms] ease-atelier',
                            isActive ? 'opacity-100' : 'opacity-0',
                          ].join(' ')}
                        >
                          <div className={['h-full w-full', isActive && animate && !reduceMotion ? 'ken-burns' : ''].join(' ')}>
                            <ShopImage
                              src={cloudinaryUrl(slide.url, { width: slideIndex === 0 ? 1400 : 1200 })}
                              srcSet={cloudinarySrcSet(slide.url, [640, 960, 1200, 1600, 2000])}
                              sizes="(min-width: 1280px) 46vw, (min-width: 672px) 42vw, 92vw"
                              alt=""
                              className="h-full w-full object-cover"
                              // Chỉ slide đầu tải ngay + ưu tiên cao (LCP); các slide sau lazy.
                              loading={slideIndex === 0 ? 'eager' : 'lazy'}
                              decoding="async"
                              fetchPriority={slideIndex === 0 ? 'high' : 'low'}
                            />
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <MaterialIcon name="local_florist" className="text-7xl text-ink/15" />
                    </div>
                  )}
                </Parallax>
              </motion.div>

              {count > 1 ? (
                <motion.div
                  className={['mt-5 flex items-center justify-between gap-4 sm:mt-7', preview ? 'pointer-events-none' : ''].join(' ')}
                  {...fadeIn(0.9)}
                >
                  <p className="font-num text-sm text-ink-muted" aria-live="polite">
                    <span className="text-ink">{pad(index + 1)}</span>
                    <span className="mx-2 inline-block h-px w-8 align-middle bg-ink/25" aria-hidden="true" />
                    {pad(count)}
                  </p>
                  <div className="flex gap-2">
                    {[
                      { dir: -1, icon: 'west', label: 'Ảnh trước' },
                      { dir: 1, icon: 'east', label: 'Ảnh sau' },
                    ].map((btn) => (
                      <button
                        key={btn.dir}
                        type="button"
                        tabIndex={preview ? -1 : undefined}
                        onClick={() => go(btn.dir)}
                        aria-label={btn.label}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/20 text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-paper"
                      >
                        <MaterialIcon name={btn.icon} className="text-lg" />
                      </button>
                    ))}
                  </div>
                </motion.div>
              ) : null}
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}

export default LandingHeroCarousel

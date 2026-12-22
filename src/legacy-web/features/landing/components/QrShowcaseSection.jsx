import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Container, Eyebrow, Section } from '../../../components/public/layout'
import { DisplayHeading } from '../../../components/public/DisplayHeading'
import { PrimaryCTA } from '../../../components/public/CTA'
import { Reveal } from '../../../components/public/Reveal'
import { LANDING_COPY_DEFAULTS } from '../../../constants/landingCopy'
import { EFFECTS, getEffectById } from '../../../constants/effects'
import { OCCASIONS, defaultHeadline, getOccasionById } from '../../../constants/occasions'

// three/r3f chỉ tải khi khung xem thử vào màn hình
const GreetingStage = lazy(() => import('../../greeting/stage/GreetingStage'))

/** Hiệu ứng chạy thử — tên người nhận là ví dụ minh hoạ, lời chúc là lời mặc định của dịp. */
const SHOWCASE = [
  { effectId: 'rose_bloom', occasionId: 'tinh_yeu', recipient: 'Minh Thư' },
  { effectId: 'tet_blossoms', occasionId: 'tet', recipient: 'Cả nhà' },
  { effectId: 'cake', occasionId: 'sinh_nhat', recipient: 'Bảo Anh' },
]
const CYCLE_MS = 12000

function StagePreview({ item }) {
  const effect = getEffectById(item.effectId)
  const occasion = getOccasionById(item.occasionId)
  const data = useMemo(
    () => ({
      recipientName: item.recipient,
      senderName: 'QOA Florist',
      message: occasion?.defaultMessage || '',
      messages: [],
      keywords: [],
      music: '',
      accent: effect?.accent,
      occasion: occasion
        ? { id: occasion.id, name: occasion.name, headline: defaultHeadline(occasion.id, item.effectId) }
        : null,
    }),
    [effect, occasion, item],
  )

  return (
    <Suspense fallback={<div className="h-full w-full" style={{ background: effect?.thumb }} />}>
      <GreetingStage sceneId={item.effectId} preview intro={effect?.intro} cardStyle={effect?.cardStyle} data={data} />
    </Suspense>
  )
}

/**
 * "Thiệp QR 3D": khung điện thoại chạy thật 3 hiệu ứng (GreetingStage preview — im lặng, không intro), luân phiên.
 * Chỉ mount WebGL khi khung ở gần màn hình; ra khỏi màn hình thì gỡ để nhả GPU. Reduced-motion: không tự chuyển.
 */
function QrShowcaseSection({ index = '03', copy = LANDING_COPY_DEFAULTS }) {
  const frameRef = useRef(null)
  const [inView, setInView] = useState(false)
  const [active, setActive] = useState(0)
  const reduceMotion = useReducedMotion()
  const current = SHOWCASE[active]
  const currentEffect = getEffectById(current.effectId)
  // Chủ shop chưa đổi chữ nút → dùng "Xem thử thiệp" (đúng việc nút làm); đã đổi → giữ chữ của chủ shop
  const ctaLabel = copy.customCardCta === LANDING_COPY_DEFAULTS.customCardCta ? 'Xem thử thiệp' : copy.customCardCta

  useEffect(() => {
    const el = frameRef.current
    if (!el) return undefined
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      rootMargin: '160px 0px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const autoCycle = inView && !reduceMotion
  useEffect(() => {
    if (!autoCycle) return undefined
    const timer = window.setTimeout(() => setActive((i) => (i + 1) % SHOWCASE.length), CYCLE_MS)
    return () => window.clearTimeout(timer)
  }, [autoCycle, active])

  return (
    <Section id="custom-card" tone="ink" className="overflow-hidden">
      <Container>
        <div className="grid items-center gap-14 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-6 xl:col-span-5">
            <Eyebrow index={index} tone="paper">
              {copy.customCardTitle}
            </Eyebrow>
            <DisplayHeading tone="paper" className="mt-5" text={copy.customCardHeading} />
            <Reveal>
              <p className="mt-6 max-w-md text-lede text-paper/75">{copy.customCardBody}</p>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-paper/60">
                Có {EFFECTS.length} hiệu ứng cho {OCCASIONS.length} dịp tặng, từ sinh nhật tới Tết. Người nhận quét mã trên thiệp là
                thấy lời chúc của bạn, không cần cài ứng dụng.
              </p>
              <div className="mt-9">
                <PrimaryCTA tone="paper" size="lg" to="/shop/card" icon="qr_code_2">
                  {ctaLabel}
                </PrimaryCTA>
              </div>
            </Reveal>
          </div>

          <div className="flex flex-col items-center lg:col-span-6 xl:col-span-6 xl:col-start-7">
            <div
              ref={frameRef}
              role="img"
              aria-label={`Xem trước thiệp QR: hiệu ứng ${currentEffect?.name ?? ''}`}
              className="relative isolate aspect-[9/16] w-[min(76vw,19rem)] overflow-hidden rounded-[2.25rem] bg-black shadow-[0_40px_90px_-30px_rgb(0_0_0/0.8)] ring-1 ring-paper/15 sm:w-[20rem] lg:w-[21rem]"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                >
                  {inView ? (
                    <StagePreview item={current} />
                  ) : (
                    <div className="h-full w-full" style={{ background: currentEffect?.thumb }} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <p className="mt-6 text-xs text-paper/55">{copy.customCardEyebrow}</p>
            <div className="mt-3 flex max-w-full gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SHOWCASE.map((item, i) => {
                const effect = getEffectById(item.effectId)
                const isActive = i === active
                return (
                  <button
                    key={item.effectId}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActive(i)}
                    className={[
                      'relative min-h-11 shrink-0 overflow-hidden rounded-full border px-4 text-sm font-medium transition-colors duration-300',
                      isActive ? 'border-paper bg-paper text-ink' : 'border-paper/25 text-paper/80 hover:border-paper/60 hover:text-paper',
                    ].join(' ')}
                  >
                    {effect?.name}
                    {isActive && autoCycle ? (
                      <motion.span
                        key={`progress-${active}`}
                        aria-hidden="true"
                        className="absolute inset-x-4 bottom-1.5 h-px origin-left bg-ink/40"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: CYCLE_MS / 1000, ease: 'linear' }}
                      />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </Container>
    </Section>
  )
}

export default QrShowcaseSection

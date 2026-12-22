import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { PrimaryCTA, SecondaryCTA } from '../../../components/public'
import { getOccasionById } from '../../../constants/occasions'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { buildPreviewProps, resolveGalleryTheme, stepEffect } from '../cardGallery'
import CardHero from '../components/CardHero'
import FullscreenPreview from '../components/FullscreenPreview'
import { EffectGrid, OccasionChips } from '../components/GalleryPickers'
import { OrderCta, PersonalizeFields } from '../components/PersonalizePanel'
import PreviewPhone from '../components/PreviewPhone'
import '../cardGallery.css'

const EMPTY_TYPED = { recipientName: '', senderName: '', message: '' }

function readThemeFromUrl() {
  const params = new URLSearchParams(window.location.search)
  return resolveGalleryTheme(params.get('occasion'), params.get('effect'))
}

function useDebounced(value, ms) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

/**
 * /shop/card — "Thiệp QR 3D": khách CHỈ XEM THỬ hiệu ứng (không tạo thiệp/QR, không gọi API).
 * Đặt hoa = nhắn shop qua Messenger/Zalo; QR thật do admin tạo ở /admin/qr/new.
 * Bố cục: < 768 xem trước lấp màn + bottom sheet | 768–1279 hai cột | ≥ 1280 ba cột.
 */
function CreateCardPage() {
  const [theme, setTheme] = useState(readThemeFromUrl)
  const [typed, setTyped] = useState(EMPTY_TYPED)
  const [fullscreen, setFullscreen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [replayKey, setReplayKey] = useState(0)
  const studioRef = useRef(null)
  const isWide = useMediaQuery('(min-width: 1280px)')
  const isMdUp = useMediaQuery('(min-width: 768px)')
  const mode = isWide ? 'wide' : isMdUp ? 'split' : 'phone'

  const occasion = getOccasionById(theme.occasionId)
  const debouncedTyped = useDebounced(typed, 350)
  const previewProps = useMemo(() => buildPreviewProps(theme, debouncedTyped), [theme, debouncedTyped])
  const fullProps = useMemo(() => buildPreviewProps(theme, typed), [theme, typed])

  useEffect(() => {
    const previous = document.title
    document.title = 'Thiệp QR 3D | QOA Florist'
    return () => {
      document.title = previous
    }
  }, [])

  // Đồng bộ ?occasion=&effect= bằng replaceState: không qua router → ShopLayout không cuộn lên đầu mỗi lần chọn.
  // Bỏ lần chạy đầu: chưa chọn gì thì giữ URL sạch (tải lại trang không bị nhảy xuống phần xem thử).
  const syncedOnce = useRef(false)
  useEffect(() => {
    if (!syncedOnce.current) {
      syncedOnce.current = true
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.set('occasion', theme.occasionId)
    url.searchParams.set('effect', theme.effectId)
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
  }, [theme])

  const scrollToStudio = useCallback(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    studioRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [])

  // Mở từ link có sẵn hiệu ứng (vd landing / chia sẻ) → đưa thẳng tới phần xem thử.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.has('occasion') && !params.has('effect')) return undefined
    const id = requestAnimationFrame(() => studioRef.current?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [])

  const selectOccasion = useCallback((occasionId) => {
    setTheme((current) => resolveGalleryTheme(occasionId, current.effectId))
  }, [])

  const selectEffect = useCallback((effectId) => {
    setTheme((current) => ({ ...current, effectId }))
  }, [])

  const handleStep = useCallback((dir) => {
    setTheme((current) => ({ ...current, effectId: stepEffect(current.occasionId, current.effectId, dir) }))
  }, [])

  const handleTyped = useCallback((field, value) => {
    setTyped((current) => ({ ...current, [field]: value }))
  }, [])

  const openFullscreen = useCallback(() => setFullscreen(true), [])
  const closeFullscreen = useCallback(() => setFullscreen(false), [])

  const preview = (
    <PreviewPhone
      previewProps={previewProps}
      paused={fullscreen}
      bezel={mode !== 'phone'}
      replayKey={replayKey}
      onOpenFullscreen={mode === 'phone' ? openFullscreen : undefined}
    />
  )

  const stageActions = (
    <div className="qc-stage-actions">
      <PrimaryCTA tone="paper" size="sm" icon="fullscreen" onClick={openFullscreen}>
        Xem toàn màn hình
      </PrimaryCTA>
      <SecondaryCTA tone="paper" size="sm" icon="replay" magnetic={false} onClick={() => setReplayKey((k) => k + 1)}>
        Chạy lại
      </SecondaryCTA>
    </div>
  )

  const pickers = (
    <>
      <h2 className="qc-heading">Dịp tặng</h2>
      <OccasionChips value={theme.occasionId} onChange={selectOccasion} layout="wrap" />
      <h2 className="qc-heading qc-heading--gap">Hiệu ứng cho {occasion?.name.toLocaleLowerCase('vi')}</h2>
      <EffectGrid occasionId={theme.occasionId} value={theme.effectId} onChange={selectEffect} layout="grid" />
    </>
  )

  const personalize = (
    <>
      <h2 className="qc-heading">Thử tên của bạn</h2>
      <PersonalizeFields typed={typed} onChange={handleTyped} occasionId={theme.occasionId} />
      <OrderCta theme={theme} typed={typed} />
    </>
  )

  let studio
  if (mode === 'phone') {
    studio = (
      <section ref={studioRef} className="qc-studio qc-studio--phone" aria-label="Xem thử thiệp">
        <div className="qc-studio__stage">{preview}</div>
        {sheetOpen ? <button type="button" className="qc-scrim" aria-label="Thu gọn" onClick={() => setSheetOpen(false)} /> : null}
        <div className={`qc-sheet ${sheetOpen ? 'is-open' : ''}`}>
          <button
            type="button"
            className="qc-sheet__handle"
            aria-expanded={sheetOpen}
            aria-controls="qc-sheet-more"
            onClick={() => setSheetOpen((open) => !open)}
          >
            <span className="qc-sheet__grip" aria-hidden />
            <span className="qc-sheet__handle-label">
              {sheetOpen ? 'Thu gọn' : 'Thử tên của bạn và đặt hoa'}
              <MaterialIcon name={sheetOpen ? 'expand_more' : 'expand_less'} className="text-xl" />
            </span>
          </button>
          <div className="qc-sheet__body">
            <OccasionChips value={theme.occasionId} onChange={selectOccasion} layout="scroll" />
            <EffectGrid occasionId={theme.occasionId} value={theme.effectId} onChange={selectEffect} layout="rail" />
            <div id="qc-sheet-more" className="qc-sheet__more" inert={!sheetOpen}>
              {personalize}
            </div>
          </div>
        </div>
      </section>
    )
  } else if (mode === 'split') {
    studio = (
      <section ref={studioRef} className="qc-studio qc-studio--split" aria-label="Xem thử thiệp">
        <div className="qc-studio__stage qc-panel">
          {preview}
          {stageActions}
        </div>
        <div className="qc-studio__controls">
          {pickers}
          <div className="qc-divider" />
          {personalize}
        </div>
      </section>
    )
  } else {
    studio = (
      <section ref={studioRef} className="qc-studio qc-studio--wide" aria-label="Xem thử thiệp">
        <div className="qc-studio__pickers">{pickers}</div>
        <div className="qc-studio__stage qc-panel">
          {preview}
          {stageActions}
        </div>
        <div className="qc-studio__controls">{personalize}</div>
      </section>
    )
  }

  return (
    <>
      <div className="qc-page public-ui" style={{ '--occ': occasion?.accent }}>
        <CardHero effectId={theme.effectId} onStart={scrollToStudio} />
        {studio}
      </div>
      {fullscreen ? <FullscreenPreview previewProps={fullProps} onClose={closeFullscreen} onStep={handleStep} /> : null}
    </>
  )
}

export default CreateCardPage

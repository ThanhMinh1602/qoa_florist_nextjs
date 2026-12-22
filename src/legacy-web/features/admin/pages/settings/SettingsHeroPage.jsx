import { ImeInput, ImeTextarea } from '../../../../components/common/ImeTextField'
import NumericInput from '../../../../components/common/NumericInput'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { updateLandingSettingsApi } from '../../../../api/settingsApi'
import { deleteUploadedImageApi } from '../../../../api/uploadsApi'
import LoadingOverlay from '../../../../components/common/LoadingOverlay'
import AnnouncementBar from '../../../../components/public/AnnouncementBar'
import { LANDING_COPY_DEFAULTS, mergeLandingCopy } from '../../../../constants/landingCopy'
import { useCatalog, useLandingSettings } from '../../../../hooks/swr'
import { buildDefaultBanners, resolvePromoBanners } from '../../../landing/banners'
import HeroBannerSlider from '../../../landing/components/HeroBannerSlider'
import { PromoCard } from '../../../landing/components/PromoBannersSection'
import ImageListEditor from '../../components/settings/ImageListEditor'
import SettingsSubpageShell, { SettingsLoading } from '../../components/settings/SettingsSubpageShell'
import {
  AnnouncementEditor,
  BannerListEditor,
  PromoListEditor,
  ScaledFrame,
  linkError,
  toBannerState,
  toPromoState,
} from '../../components/settings/BannerEditors'
import { Button, Card, CardHeader, Segmented, useToast } from '../../../../components/ui'
import { IME_CONTROL } from '../../components/ImeField'
import {
  buildLandingPayload,
  mergeSavedSettings,
  mapFilesToImages,
  moveInList,
  reorderList,
  resolveBannerUploads,
  resolveUploadedImages,
  revokePreviewUrl,
} from '../../components/settings/settingsHelpers'

const EMPTY_ANNOUNCEMENT = { text: '', link: '', active: false }

const toHeroImageState = (image) => ({ id: image.id, url: image.url, publicId: image.publicId || '', file: null, previewUrl: null })

/** Lỗi chặn lưu (link sai dạng, lịch ngược, bật thông báo mà rỗng). Server vẫn tự làm sạch — đây để báo sớm cho chủ shop. */
function validateForm(banners, promos, announcement) {
  for (const [i, banner] of banners.entries()) {
    if (linkError(banner.ctaLink) || linkError(banner.ctaLink2)) return `Banner ${i + 1}: link nút chưa đúng dạng.`
    if (banner.startAt && banner.endAt && banner.endAt <= banner.startAt) return `Banner ${i + 1}: giờ kết thúc phải sau giờ bắt đầu.`
  }
  for (const [i, promo] of promos.entries()) {
    if (linkError(promo.ctaLink)) return `Banner khuyến mãi ${i + 1}: link chưa đúng dạng.`
  }
  if (linkError(announcement.link)) return 'Thanh thông báo: link chưa đúng dạng.'
  if (announcement.active && !announcement.text.trim()) return 'Thanh thông báo: nhập nội dung hoặc tắt đi.'
  return ''
}

function SettingsHeroPage() {
  const toast = useToast()
  const {
    settings,
    isLoading,
    isValidating,
    error: settingsError,
    mutate: mutateSettings,
  } = useLandingSettings()
  // Cùng khoá SWR với trang chủ → slide mặc định ở preview giống hệt trang chủ
  const { products: catalogProducts } = useCatalog({ sort: 'popular', page: 1, limit: 24 })

  const [images, setImages] = useState([])
  const [autoPlayMs, setAutoPlayMs] = useState(5000)
  const [copy, setCopy] = useState(() => ({ ...LANDING_COPY_DEFAULTS }))
  const [banners, setBanners] = useState([])
  const [promos, setPromos] = useState([])
  const [announcement, setAnnouncement] = useState(EMPTY_ANNOUNCEMENT)
  const [device, setDevice] = useState('desktop')
  const [focusIndex, setFocusIndex] = useState(undefined)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [dragId, setDragId] = useState('')
  const removedPublicIdsRef = useRef([])
  const imagesRef = useRef(images)
  const hydratedRef = useRef(false)
  imagesRef.current = images

  function hydrate(source) {
    setImages((source.heroImages || []).map(toHeroImageState))
    setAutoPlayMs(source.heroAutoPlayMs || 5000)
    setCopy(mergeLandingCopy(source))
    setBanners((source.banners || []).map(toBannerState))
    setPromos((source.promoBanners || []).map(toPromoState))
    setAnnouncement({ ...EMPTY_ANNOUNCEMENT, ...(source.announcement || {}) })
  }

  useEffect(() => {
    // chỉ nạp form khi dữ liệu đã được revalidate, tránh nạp bản cache cũ
    if (!settings || isValidating || hydratedRef.current) return
    hydratedRef.current = true
    hydrate(settings)
    removedPublicIdsRef.current = []
  }, [settings, isValidating])

  useEffect(() => {
    if (settingsError) setError(settingsError.message || 'Không tải được cài đặt.')
  }, [settingsError])

  useEffect(() => {
    return () => {
      imagesRef.current.forEach(revokePreviewUrl)
    }
  }, [])

  const productsWithPhotos = useMemo(() => (catalogProducts || []).filter((product) => product.mainImage), [catalogProducts])
  const defaultSlides = useMemo(
    () => buildDefaultBanners({ heroImages: images, products: productsWithPhotos, copy }),
    [images, productsWithPhotos, copy],
  )
  // Preview: mọi banner có ảnh (kể cả đang tắt/hẹn giờ) để chủ shop xem được banner đang sửa
  const previewSlides = useMemo(() => {
    const own = banners.filter((banner) => banner.image?.url)
    return own.length ? own : defaultSlides
  }, [banners, defaultSlides])
  const previewPromos = useMemo(
    () => resolvePromoBanners({ promoBanners: promos.filter((promo) => promo.image?.url), heroImages: images, products: productsWithPhotos }),
    [promos, images, productsWithPhotos],
  )
  const onFocusBanner = useCallback((index) => setFocusIndex(index), [])

  function updateCopyField(key, value) {
    setCopy((previous) => ({ ...previous, [key]: value }))
  }

  function handlePickFiles(event) {
    const files = Array.from(event.target.files || []).filter((file) =>
      file.type.startsWith('image/'),
    )
    event.target.value = ''
    if (!files.length) return
    setImages((previous) => [...previous, ...mapFilesToImages(files)])
    setError('')
  }

  function handleRemove(image) {
    setImages((previous) => previous.filter((item) => item.id !== image.id))
    revokePreviewUrl(image)
    if (image.publicId) removedPublicIdsRef.current.push(image)
  }

  async function handleSave() {
    const invalid = validateForm(banners, promos, announcement)
    if (invalid) {
      setError(invalid)
      toast.error('Chưa lưu được', { description: invalid })
      return
    }
    setIsSaving(true)
    setError('')
    try {
      const heroImages = await resolveUploadedImages(images)
      const uploaded = await resolveBannerUploads(banners, promos)
      const payload = buildLandingPayload({
        heroImages,
        heroAutoPlayMs: autoPlayMs,
        heroTitle: copy.heroTitle,
        heroSubtitle: copy.heroSubtitle,
        heroCtaPrimary: copy.heroCtaPrimary,
        heroCtaSecondary: copy.heroCtaSecondary,
        banners: uploaded.banners,
        promoBanners: uploaded.promoBanners,
        announcement: { text: announcement.text.trim(), link: announcement.link.trim(), active: announcement.active },
      })
      const result = await updateLandingSettingsApi(payload)

      // Ảnh hero đã gỡ nhưng vẫn đang dùng cho banner (chép từ slide mặc định — publicId rỗng nên so cả url) thì giữ lại
      const stillUsed = new Set(
        [...payload.banners.flatMap((banner) => [banner.image, banner.mobileImage]), ...payload.promoBanners.map((promo) => promo.image)]
          .flatMap((image) => [image?.publicId, image?.url])
          .filter(Boolean),
      )
      const publicIdsToDelete = removedPublicIdsRef.current
        .filter((image) => !stillUsed.has(image.publicId) && !stillUsed.has(image.url))
        .map((image) => image.publicId)
      removedPublicIdsRef.current = []
      await Promise.allSettled(
        publicIdsToDelete.map((publicId) => deleteUploadedImageApi(publicId)),
      )

      images.forEach(revokePreviewUrl)
      banners.forEach((banner) => [banner.image, banner.mobileImage].forEach(revokePreviewUrl))
      promos.forEach((promo) => revokePreviewUrl(promo.image))
      const nextSettings = mergeSavedSettings(settings, result, payload)
      hydrate(nextSettings)
      await mutateSettings(nextSettings, { revalidate: false })
      setIsSaving(false)
      toast.success('Đã lưu', { description: 'Banner trang chủ đã được cập nhật.' })
    } catch (err) {
      const message = err.message || 'Không lưu được cài đặt.'
      setError(message)
      setIsSaving(false)
      toast.error('Lưu thất bại', { description: message })
    }
  }

  const saveButton = (
    <Button onClick={handleSave} loading={isSaving} disabled={isLoading}>
      {isSaving ? 'Đang lưu...' : 'Lưu banner'}
    </Button>
  )

  const phone = device === 'phone'

  return (
    <SettingsSubpageShell
      title="Banner / Hero"
      description="Slider đầu trang chủ, thanh thông báo và banner khuyến mãi."
      actions={saveButton}
      bare
    >
      {error ? (
        <p className="rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {isLoading || (!hydratedRef.current && !settingsError) ? (
        <Card padding="lg">
          <SettingsLoading />
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="min-w-0 space-y-5">
            <Card padding="lg">
              <CardHeader
                title="Slider đầu trang"
                subtitle={`Tối đa 8 banner. Kéo hoặc dùng mũi tên để đổi thứ tự; tắt hoặc hẹn giờ từng banner.`}
              />
              <BannerListEditor banners={banners} setBanners={setBanners} defaultSlides={defaultSlides} onFocus={onFocusBanner} />
              <label className="mt-5 block max-w-xs">
                <span className="text-[13px] font-medium text-on-surface-variant">Tự chuyển banner sau (giây)</span>
                <NumericInput
                  min={2}
                  max={30}
                  value={Math.round(autoPlayMs / 1000)}
                  onChange={(next) => {
                    const seconds = Number(next) || 5
                    setAutoPlayMs(Math.min(30, Math.max(2, seconds)) * 1000)
                  }}
                  className={`${IME_CONTROL} mt-1.5 h-10 px-3`}
                />
              </label>
            </Card>

            <Card padding="lg">
              <CardHeader title="Thanh thông báo" subtitle="Dải chữ nhỏ trên cùng trang chủ, thu gọn khi khách cuộn." />
              <AnnouncementEditor announcement={announcement} setAnnouncement={setAnnouncement} />
            </Card>

            <Card padding="lg">
              <CardHeader title="Banner khuyến mãi" subtitle="Tối đa 4 ô ảnh giữa trang chủ: 2 ô một hàng trên máy tính, xếp chồng trên điện thoại." />
              <PromoListEditor promos={promos} setPromos={setPromos} />
            </Card>

            <Card padding="lg">
              <CardHeader
                title="Slide mặc định"
                subtitle="Chỉ dùng khi chưa có banner riêng: ảnh hero đứng đầu, chữ dưới đây cho slide đầu tiên."
              />
              <div className="space-y-5">
                <label className="block">
                  <span className="text-[13px] font-medium text-on-surface-variant">Tiêu đề</span>
                  <ImeTextarea
                    rows={2}
                    value={copy.heroTitle}
                    onChange={(event) => updateCopyField('heroTitle', event.target.value)}
                    placeholder={LANDING_COPY_DEFAULTS.heroTitle}
                    className={`${IME_CONTROL} mt-1.5 min-h-20 resize-y px-3 py-2.5 leading-relaxed`}
                  />
                </label>
                <label className="block">
                  <span className="text-[13px] font-medium text-on-surface-variant">Phụ đề</span>
                  <ImeTextarea
                    rows={3}
                    value={copy.heroSubtitle}
                    onChange={(event) => updateCopyField('heroSubtitle', event.target.value)}
                    placeholder={LANDING_COPY_DEFAULTS.heroSubtitle}
                    className={`${IME_CONTROL} mt-1.5 min-h-20 resize-y px-3 py-2.5 leading-relaxed`}
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="block">
                    <span className="text-[13px] font-medium text-on-surface-variant">Nút chính</span>
                    <ImeInput
                      type="text"
                      value={copy.heroCtaPrimary}
                      onChange={(event) => updateCopyField('heroCtaPrimary', event.target.value)}
                      placeholder={LANDING_COPY_DEFAULTS.heroCtaPrimary}
                      className={`${IME_CONTROL} mt-1.5 h-10 px-3`}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[13px] font-medium text-on-surface-variant">Nút phụ</span>
                    <ImeInput
                      type="text"
                      value={copy.heroCtaSecondary}
                      onChange={(event) => updateCopyField('heroCtaSecondary', event.target.value)}
                      placeholder={LANDING_COPY_DEFAULTS.heroCtaSecondary}
                      className={`${IME_CONTROL} mt-1.5 h-10 px-3`}
                    />
                  </label>
                </div>
                <div>
                  <p className="mb-3 text-[15px] font-semibold text-on-surface">Ảnh hero</p>
                  <ImageListEditor
                    images={images}
                    emptyLabel="Chưa có ảnh — slide mặc định dùng ảnh sản phẩm."
                    dragId={dragId}
                    onPickFiles={handlePickFiles}
                    onRemove={handleRemove}
                    onMove={(id, direction) => setImages((previous) => moveInList(previous, id, direction))}
                    onDragStart={(event, id) => {
                      event.dataTransfer.setData('text/plain', id)
                      event.dataTransfer.effectAllowed = 'move'
                      setDragId(id)
                    }}
                    onDragOver={(event) => {
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'move'
                    }}
                    onDrop={(event, targetId) => {
                      event.preventDefault()
                      const fromId = event.dataTransfer.getData('text/plain') || dragId
                      setImages((previous) => reorderList(previous, fromId, targetId))
                      setDragId('')
                    }}
                    onDragEnd={() => setDragId('')}
                  />
                </div>
              </div>
            </Card>
          </div>

          <div className="min-w-0 xl:sticky xl:top-4 xl:self-start">
            <Card padding="lg">
              <CardHeader
                title="Xem trước"
                subtitle={banners.length ? 'Gồm cả banner đang tắt / hẹn giờ.' : 'Đang là slide mặc định.'}
                actions={
                  <Segmented
                    label="Cỡ màn hình"
                    size="sm"
                    value={device}
                    onChange={setDevice}
                    options={[
                      { value: 'desktop', label: 'Máy tính', icon: 'desktop_windows' },
                      { value: 'phone', label: 'Điện thoại', icon: 'smartphone' },
                    ]}
                  />
                }
              />
              <ScaledFrame
                key={device}
                width={phone ? 390 : 1280}
                height={phone ? 760 : 720}
                maxWidth={phone ? 300 : undefined}
                className={phone ? 'overflow-hidden rounded-[1.75rem] ring-[6px] ring-ink' : 'overflow-hidden rounded-xl ring-1 ring-line'}
                style={{ '--public-gutter': phone ? '1.25rem' : '3rem' }}
              >
                {announcement.text.trim() ? (
                  <div className={['absolute inset-x-0 top-0 z-10', announcement.active ? '' : 'opacity-40'].join(' ')}>
                    <AnnouncementBar announcement={{ ...announcement, text: announcement.text.trim(), link: '' }} preview />
                  </div>
                ) : null}
                <HeroBannerSlider
                  slides={previewSlides}
                  autoPlayMs={autoPlayMs}
                  preview
                  device={device}
                  focusIndex={focusIndex}
                  className="h-full"
                />
              </ScaledFrame>
              {previewPromos.length ? (
                <>
                  <p className="mt-5 mb-2 text-[13px] font-medium text-on-surface-variant">Banner khuyến mãi</p>
                  <div className={['public-ui grid gap-2', phone ? 'mx-auto max-w-[300px]' : 'grid-cols-2'].join(' ')}>
                    {previewPromos.map((promo) => (
                      <div key={promo.id} className={['h-44', promo.active === false ? 'opacity-40' : ''].join(' ')}>
                        <PromoCard promo={promo} preview sizes="300px" />
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </Card>
          </div>
        </div>
      )}

      <LoadingOverlay open={isSaving} message="Đang upload & lưu banner..." />
    </SettingsSubpageShell>
  )
}

export default SettingsHeroPage

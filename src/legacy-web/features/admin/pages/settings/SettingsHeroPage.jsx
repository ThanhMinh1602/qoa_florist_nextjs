import { ImeInput, ImeTextarea } from '../../../../components/common/ImeTextField'
import NumericInput from '../../../../components/common/NumericInput'
import { useEffect, useRef, useState } from 'react'
import { updateLandingSettingsApi } from '../../../../api/settingsApi'
import { deleteUploadedImageApi } from '../../../../api/uploadsApi'
import LoadingOverlay from '../../../../components/common/LoadingOverlay'
import { LANDING_COPY_DEFAULTS, mergeLandingCopy } from '../../../../constants/landingCopy'
import { useLandingSettings } from '../../../../hooks/swr'
import LandingHeroCarousel from '../../../landing/components/LandingHeroCarousel'
import ImageListEditor from '../../components/settings/ImageListEditor'
import SettingsSubpageShell, { SettingsLoading } from '../../components/settings/SettingsSubpageShell'
import { Button, useToast } from '../../../../components/ui'
import { IME_CONTROL } from '../../components/ImeField'
import {
  buildLandingPayload,
  mergeSavedSettings,
  mapFilesToImages,
  moveInList,
  reorderList,
  resolveUploadedImages,
  revokePreviewUrl,
} from '../../components/settings/settingsHelpers'

function SettingsHeroPage() {
  const toast = useToast()
  const {
    settings,
    isLoading,
    isValidating,
    error: settingsError,
    mutate: mutateSettings,
  } = useLandingSettings()

  const [images, setImages] = useState([])
  const [autoPlayMs, setAutoPlayMs] = useState(5000)
  const [copy, setCopy] = useState(() => ({ ...LANDING_COPY_DEFAULTS }))
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [dragId, setDragId] = useState('')
  const removedPublicIdsRef = useRef([])
  const imagesRef = useRef(images)
  const hydratedRef = useRef(false)
  imagesRef.current = images

  useEffect(() => {
    // chỉ nạp form khi dữ liệu đã được revalidate, tránh nạp bản cache cũ
    if (!settings || isValidating || hydratedRef.current) return
    hydratedRef.current = true
    setImages(
      (settings.heroImages || []).map((image) => ({
        id: image.id,
        url: image.url,
        publicId: image.publicId || '',
        file: null,
        previewUrl: null,
      })),
    )
    setAutoPlayMs(settings.heroAutoPlayMs || 5000)
    setCopy(mergeLandingCopy(settings))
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
    if (image.publicId) removedPublicIdsRef.current.push(image.publicId)
  }

  async function handleSave() {
    setIsSaving(true)
    setError('')
    try {
      const heroImages = await resolveUploadedImages(images)
      const payload = buildLandingPayload({
        heroImages,
        heroAutoPlayMs: autoPlayMs,
        heroTitle: copy.heroTitle,
        heroSubtitle: copy.heroSubtitle,
        heroCtaPrimary: copy.heroCtaPrimary,
        heroCtaSecondary: copy.heroCtaSecondary,
      })
      const result = await updateLandingSettingsApi(payload)

      const publicIdsToDelete = [...removedPublicIdsRef.current]
      removedPublicIdsRef.current = []
      await Promise.allSettled(
        publicIdsToDelete.map((publicId) => deleteUploadedImageApi(publicId)),
      )

      images.forEach(revokePreviewUrl)
      const nextSettings = mergeSavedSettings(settings, result, payload)
      setImages(
        (nextSettings.heroImages || []).map((image) => ({
          id: image.id,
          url: image.url,
          publicId: image.publicId || '',
          file: null,
          previewUrl: null,
        })),
      )
      setAutoPlayMs(nextSettings.heroAutoPlayMs || autoPlayMs)
      setCopy(mergeLandingCopy(nextSettings))
      await mutateSettings(nextSettings, { revalidate: false })
      setIsSaving(false)
      toast.success('Đã lưu', { description: 'Banner / Hero đã được cập nhật.' })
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

  return (
    <SettingsSubpageShell
      title="Banner / Hero"
      description="Ảnh slideshow, tiêu đề, phụ đề và nút CTA."
      actions={saveButton}
    >
      {error ? (
        <p className="mb-4 rounded-field bg-danger-soft px-4 py-3 text-body text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {isLoading || (!hydratedRef.current && !settingsError) ? (
        <SettingsLoading />
      ) : (
        <div className="grid h-full gap-6 xl:grid-cols-2">
          <div className="space-y-5">
            <label className="block">
              <span className="text-[13px] font-medium text-on-surface-variant">Tự chuyển ảnh (giây)</span>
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

            <label className="block">
              <span className="text-[13px] font-medium text-on-surface-variant">Tiêu đề banner</span>
              <ImeTextarea
                rows={2}
                value={copy.heroTitle}
                onChange={(event) => updateCopyField('heroTitle', event.target.value)}
                placeholder={LANDING_COPY_DEFAULTS.heroTitle}
                className={`${IME_CONTROL} mt-1.5 min-h-20 resize-y px-3 py-2.5 leading-relaxed`}
              />
              <span className="mt-1 block text-xs text-outline">
                Xuống dòng = xuống dòng trên banner.
              </span>
            </label>

            <label className="block">
              <span className="text-[13px] font-medium text-on-surface-variant">Phụ đề banner</span>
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
              <p className="mb-3 text-[15px] font-semibold text-on-surface">Danh sách ảnh</p>
              <ImageListEditor
                images={images}
                emptyLabel="Chưa có ảnh — hero dùng nền kem."
                dragId={dragId}
                onPickFiles={handlePickFiles}
                onRemove={handleRemove}
                onMove={(id, direction) =>
                  setImages((previous) => moveInList(previous, id, direction))
                }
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

          <div className="space-y-3 xl:sticky xl:top-0 xl:self-start">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-[15px] font-semibold text-on-surface">Xem trước</h4>
              <span className="text-xs font-medium text-outline">Cập nhật trực tiếp</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line shadow-card">
              <LandingHeroCarousel
                images={images}
                autoPlayMs={autoPlayMs}
                preview
                title={copy.heroTitle}
                subtitle={copy.heroSubtitle}
                ctaPrimary={copy.heroCtaPrimary}
                ctaSecondary={copy.heroCtaSecondary}
              />
            </div>
          </div>
        </div>
      )}

      <LoadingOverlay open={isSaving} message="Đang upload & lưu banner..." />
    </SettingsSubpageShell>
  )
}

export default SettingsHeroPage
